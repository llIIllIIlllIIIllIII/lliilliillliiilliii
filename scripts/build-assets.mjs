import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertSvgFilename, WORKSPACE_ROOT } from './lib/paths.mjs';
import { validateSvgDocument } from './lib/svg.mjs';
import { renderAllAssets } from '../src/svgs/index.mjs';

export class AssetBuildError extends Error {
  constructor(message, { code = 'ERR_ASSET_BUILD', cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'AssetBuildError';
    this.code = code;
  }
}

/**
 * Renders every SVG template, validates the output document and its metadata,
 * and resolves the target path inside the workspace root.
 */
export function prepareAssetOutputs(options = {}) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new AssetBuildError('Build options must be an object', {
      code: 'ERR_INVALID_BUILD_OUTPUT',
    });
  }

  const { root = WORKSPACE_ROOT } = options;

  if (typeof root !== 'string' || root.trim().length === 0) {
    throw new AssetBuildError('Workspace root must be a non-empty string', {
      code: 'ERR_INVALID_ROOT',
    });
  }

  const rootDir = path.resolve(root);
  const seenFilenames = new Set();

  const outputs = renderAllAssets().map((asset, index) => {
    if (typeof asset?.content !== 'string' || asset.content.trim().length === 0) {
      throw new AssetBuildError(`Rendered asset #${index} has empty SVG content`, {
        code: 'ERR_INVALID_BUILD_OUTPUT',
      });
    }

    const filename = assertSvgFilename(asset.filename);

    if (seenFilenames.has(filename)) {
      throw new AssetBuildError(`Duplicate asset output: ${filename}`, {
        code: 'ERR_DUPLICATE_ASSET',
      });
    }

    seenFilenames.add(filename);

    const targetPath = path.resolve(rootDir, filename);

    if (path.dirname(targetPath) !== rootDir) {
      throw new AssetBuildError(`Asset output must stay in the workspace root: ${filename}`, {
        code: 'ERR_OUTPUT_OUTSIDE_ROOT',
      });
    }

    const expectedViewBox = `0 0 ${asset.width} ${asset.height}`;

    validateSvgDocument(asset.content, {
      source: filename,
      width: asset.width,
      height: asset.height,
      viewBox: expectedViewBox,
      role: 'img',
      ariaLabel: asset.ariaLabel,
    });

    return Object.freeze({
      ...asset,
      filename,
      targetPath,
    });
  });

  // Sort by filename with code-unit comparison so output order is platform-independent.
  return outputs.sort((left, right) =>
    left.filename === right.filename ? 0 : left.filename < right.filename ? -1 : 1,
  );
}

function classifyOutput(output) {
  if (!existsSync(output.targetPath)) {
    return 'missing';
  }

  let existing;

  try {
    existing = readFileSync(output.targetPath, 'utf8');
  } catch (error) {
    throw new AssetBuildError(`Unable to read existing asset ${output.filename}: ${error.message}`, {
      code: 'ERR_ASSET_READ',
      cause: error,
    });
  }

  return existing === output.content ? 'unchanged' : 'outdated';
}

/**
 * Builds all root-level SVG assets from the templates in `src/svgs/`.
 * When `check` is true, no files are written and drift is reported instead.
 */
export function buildAssets(options = {}) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new AssetBuildError('Build options must be an object', {
      code: 'ERR_INVALID_BUILD_OUTPUT',
    });
  }

  const { root = WORKSPACE_ROOT, check = false } = options;

  if (typeof check !== 'boolean') {
    throw new AssetBuildError('Build check option must be a boolean', {
      code: 'ERR_INVALID_BUILD_OUTPUT',
    });
  }

  const outputs = prepareAssetOutputs({ root });
  const results = [];

  for (const output of outputs) {
    const status = classifyOutput(output);

    if (!check && status !== 'unchanged') {
      try {
        writeFileSync(output.targetPath, output.content, 'utf8');
      } catch (error) {
        throw new AssetBuildError(`Unable to write asset ${output.filename}: ${error.message}`, {
          code: 'ERR_ASSET_WRITE',
          cause: error,
        });
      }

      results.push({ filename: output.filename, status: 'written', targetPath: output.targetPath });
      continue;
    }

    results.push({ filename: output.filename, status, targetPath: output.targetPath });
  }

  return results;
}

function parseArgs(argv) {
  let check = false;

  for (const arg of argv) {
    if (arg === '--check') {
      check = true;
    } else if (arg === '--write') {
      check = false;
    } else {
      throw new AssetBuildError(`Unknown argument: ${arg}`, { code: 'ERR_UNKNOWN_ARGUMENT' });
    }
  }

  return { check };
}

function main() {
  let result;

  try {
    const { check } = parseArgs(process.argv.slice(2));
    result = buildAssets({ check });
  } catch (error) {
    const code = typeof error?.code === 'string' ? error.code : 'ERR_ASSET_BUILD';
    console.error(`Asset build failed: [${code}] ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const written = result.filter((entry) => entry.status === 'written');
  const unchanged = result.filter((entry) => entry.status === 'unchanged');
  const drifted = result.filter((entry) => entry.status === 'missing' || entry.status === 'outdated');

  if (drifted.length > 0) {
    for (const entry of drifted) {
      console.error(`  - ${entry.filename} is ${entry.status}`);
    }

    console.error(
      `Asset check failed: ${drifted.length} of ${result.length} SVG files are out of date. Run "npm run build".`,
    );
    process.exitCode = 1;
    return;
  }

  if (written.length > 0) {
    for (const entry of written) {
      console.log(`  wrote ${entry.filename}`);
    }
  }

  console.log(
    `Validated and built ${result.length} SVG assets (${written.length} written, ${unchanged.length} unchanged).`,
  );
}

const isDirectRun =
  typeof process.argv[1] === 'string' && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  main();
}
