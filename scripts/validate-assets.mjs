import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ERROR_CODES,
  WorkspaceError,
  createIssue,
  formatIssue,
  issueFromError,
} from './lib/errors.mjs';
import { ManifestError, readManifest, validateManifest } from './lib/manifest.mjs';
import { MANIFEST_FILE, WORKSPACE_ROOT, resolveWorkspacePath } from './lib/paths.mjs';
import { parseReadmeReferences } from './lib/validate-readme.mjs';
import { summarizeThemePairs } from './lib/validate-manifest.mjs';
import { resolveSvgPolicy, validateSvgFile } from './lib/validate-svg.mjs';

export const CLI_USAGE = `Usage: node scripts/validate-assets.mjs [options]

Validates profile.manifest.json structure, referenced SVG file existence,
SVG XML well-formedness, required root attributes, metadata consistency,
README img/source references, and dark/light card theme pairing.
Errors pointing at README content include file:line:column locations.

Options:
  --root <dir>        Workspace root containing the manifest and SVG assets
  --manifest <file>   Explicit manifest file path (defaults to <root>/${MANIFEST_FILE})
  --no-readme         Skip README reference and theme-pair checks
  --help, -h          Show this help text`;

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function expectedMetadataFor(asset, variant, policy) {
  const expected = { role: policy.role };

  if (isPositiveInteger(variant.width)) {
    expected.width = variant.width;
  }

  if (isPositiveInteger(variant.height)) {
    expected.height = variant.height;
  }

  if (expected.width !== undefined && expected.height !== undefined) {
    expected.viewBox = `0 0 ${variant.width} ${variant.height}`;
  }

  if (isNonEmptyString(asset.ariaLabel)) {
    expected.ariaLabel = asset.ariaLabel;
  }

  return expected;
}

/**
 * Validates the manifest, every referenced SVG file, and README bindings.
 * Returns a structured report; it never throws for invalid workspace content.
 */
export function validateAssets(options = {}) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new WorkspaceError('Validator options must be an object', {
      code: ERROR_CODES.INVALID_OPTIONS,
    });
  }

  const { root = WORKSPACE_ROOT, manifestPath, checkReadme = true } = options;

  if (typeof root !== 'string' || root.trim().length === 0) {
    throw new WorkspaceError('Workspace root must be a non-empty string', {
      code: ERROR_CODES.INVALID_ROOT,
    });
  }

  if (typeof checkReadme !== 'boolean') {
    throw new WorkspaceError('checkReadme option must be a boolean', {
      code: ERROR_CODES.INVALID_OPTIONS,
    });
  }

  if (
    manifestPath !== undefined &&
    (typeof manifestPath !== 'string' || manifestPath.trim().length === 0)
  ) {
    throw new WorkspaceError('Manifest path must be a non-empty string', {
      code: ERROR_CODES.MANIFEST_READ,
    });
  }

  const rootDir = path.resolve(root);
  const resolvedManifestPath =
    manifestPath === undefined ? path.join(rootDir, MANIFEST_FILE) : path.resolve(manifestPath);

  let manifest;

  try {
    manifest = readManifest({ manifestPath: resolvedManifestPath });
  } catch (error) {
    if (error instanceof ManifestError) {
      const issues = [issueFromError(error, 'manifest', ERROR_CODES.MANIFEST_READ)];

      return {
        ok: false,
        manifest: null,
        root: rootDir,
        manifestPath: resolvedManifestPath,
        policy: null,
        themePairs: [],
        readme: null,
        issues,
        summary: {
          assetCount: 0,
          svgCount: 0,
          themePairCount: 0,
          completeThemePairCount: 0,
          readmeReferenceCount: 0,
          readmePictureCount: 0,
          issueCount: issues.length,
        },
      };
    }

    throw error;
  }

  const issues = validateManifest(manifest, {
    root: rootDir,
    checkFiles: false,
    checkReadme,
  });

  const policyResult = resolveSvgPolicy(manifest.svg, { field: 'svg' });
  const policy = policyResult.policy;
  issues.push(...policyResult.issues);

  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];
  let svgCount = 0;

  assets.forEach((asset, assetIndex) => {
    if (!isPlainObject(asset) || !isPlainObject(asset.variants)) {
      return;
    }

    const idSuffix = isNonEmptyString(asset.id) ? ` (${asset.id})` : '';
    const assetField = `assets[${assetIndex}]${idSuffix}`;

    for (const [variantName, variant] of Object.entries(asset.variants)) {
      if (!isPlainObject(variant) || !isNonEmptyString(variant.path)) {
        continue;
      }

      let absolutePath;

      try {
        absolutePath = resolveWorkspacePath(variant.path, { root: rootDir });
      } catch {
        // Invalid manifest paths are already reported by validateManifest().
        continue;
      }

      const pathField = `${assetField}.variants.${variantName}.path`;
      const result = validateSvgFile(absolutePath, {
        source: variant.path,
        relativePath: variant.path,
        field: pathField,
        expected: expectedMetadataFor(asset, variant, policy),
        policy,
      });

      svgCount += 1;
      issues.push(...result.issues);
    }
  });

  const themePairs = summarizeThemePairs(manifest);
  const readme = summarizeReadme(manifest, { root: rootDir, checkReadme });

  return {
    ok: issues.length === 0,
    manifest,
    root: rootDir,
    manifestPath: resolvedManifestPath,
    policy,
    themePairs,
    readme,
    issues,
    summary: {
      assetCount: assets.length,
      svgCount,
      themePairCount: themePairs.length,
      completeThemePairCount: themePairs.filter((pair) => pair.complete).length,
      readmeReferenceCount: readme?.referenceCount ?? 0,
      readmePictureCount: readme?.pictureCount ?? 0,
      issueCount: issues.length,
    },
  };
}

function summarizeReadme(manifest, { root, checkReadme }) {
  if (!checkReadme || typeof manifest?.readme !== 'string' || manifest.readme.trim().length === 0) {
    return null;
  }

  try {
    const readmePath = resolveWorkspacePath(manifest.readme, { root });

    if (!existsSync(readmePath)) {
      return null;
    }

    const parsed = parseReadmeReferences(readFileSync(readmePath, 'utf8'), {
      file: manifest.readme,
    });

    return {
      readmePath: manifest.readme,
      referenceCount: parsed.references.length,
      pictureCount: parsed.pictures.length,
      anchorCount: parsed.anchors.length,
    };
  } catch {
    // Unreadable or invalid README paths are reported by validateManifest().
    return null;
  }
}

function requireOptionValue(argv, index, flag) {
  const value = argv[index + 1];

  if (value === undefined || value.trim().length === 0 || value.startsWith('--')) {
    throw new WorkspaceError(`Missing value for ${flag}`, {
      code: ERROR_CODES.MISSING_ARGUMENT,
    });
  }

  return value;
}

/**
 * Parses CLI arguments for the asset validator. Throws WorkspaceError with a stable code.
 */
export function parseValidateArgs(argv = []) {
  const options = {
    root: WORKSPACE_ROOT,
    manifestPath: undefined,
    checkReadme: true,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--manifest') {
      options.manifestPath = requireOptionValue(argv, index, arg);
      index += 1;
    } else if (arg.startsWith('--manifest=')) {
      const value = arg.slice('--manifest='.length);

      if (value.trim().length === 0) {
        throw new WorkspaceError('Missing value for --manifest', {
          code: ERROR_CODES.MISSING_ARGUMENT,
        });
      }

      options.manifestPath = value;
    } else if (arg === '--root') {
      options.root = requireOptionValue(argv, index, arg);
      index += 1;
    } else if (arg.startsWith('--root=')) {
      const value = arg.slice('--root='.length);

      if (value.trim().length === 0) {
        throw new WorkspaceError('Missing value for --root', {
          code: ERROR_CODES.MISSING_ARGUMENT,
        });
      }

      options.root = value;
    } else if (arg === '--no-readme') {
      options.checkReadme = false;
    } else if (arg === '--readme') {
      options.checkReadme = true;
    } else {
      throw new WorkspaceError(`Unknown argument: ${arg}`, {
        code: ERROR_CODES.UNKNOWN_ARGUMENT,
      });
    }
  }

  return options;
}

/**
 * Runs the validator CLI and returns an explicit process exit code
 * (0 = valid, 1 = validation failed, 2 = invalid CLI arguments).
 */
export function runValidateCli(
  argv = process.argv.slice(2),
  { stdout = process.stdout, stderr = process.stderr } = {},
) {
  let options;

  try {
    options = parseValidateArgs(argv);
  } catch (error) {
    const code = typeof error?.code === 'string' ? error.code : ERROR_CODES.UNKNOWN_ARGUMENT;
    stderr.write(`Invalid arguments: [${code}] ${error.message}\n`);
    return 2;
  }

  if (options.help) {
    stdout.write(`${CLI_USAGE}\n`);
    return 0;
  }

  let result;

  try {
    result = validateAssets(options);
  } catch (error) {
    const code = typeof error?.code === 'string' ? error.code : 'ERR_UNEXPECTED';
    stderr.write(`Asset validation failed: [${code}] ${error.message}\n`);
    return 1;
  }

  if (!result.ok) {
    for (const issue of result.issues) {
      stderr.write(`  - ${formatIssue(issue)}\n`);
    }

    stderr.write(`Asset validation failed: ${result.issues.length} issue(s) found.\n`);
    return 1;
  }

  stdout.write(
    `Validated ${result.summary.assetCount} assets (${result.summary.svgCount} SVG files), ${result.summary.completeThemePairCount}/${result.summary.themePairCount} dark/light theme pairs, and ${result.summary.readmeReferenceCount} README references against ${result.manifestPath}.\n`,
  );
  return 0;
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  process.exitCode = runValidateCli();
}
