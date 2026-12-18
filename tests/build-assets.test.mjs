import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ASSET_DEFINITIONS,
  CARD_PROJECTS,
  renderAllAssets,
  renderCard,
  renderContact,
  renderHero,
} from '../src/svgs/index.mjs';
import { getCardProject } from '../src/svgs/cards.mjs';
import { buildAssets, AssetBuildError, prepareAssetOutputs } from '../scripts/build-assets.mjs';
import { WORKSPACE_ROOT } from '../scripts/lib/paths.mjs';
import { SvgParseError, validateSvgDocument } from '../scripts/lib/svg.mjs';

const EXPECTED_FILENAMES = [
  'profile-hero.svg',
  'profile-card-1-dark.svg',
  'profile-card-1-light.svg',
  'profile-card-2-dark.svg',
  'profile-card-2-light.svg',
  'profile-card-3-dark.svg',
  'profile-card-3-light.svg',
  'profile-contact.svg',
];

function withTempRoot(callback) {
  const tempRoot = mkdtempSync(path.join(WORKSPACE_ROOT, 'tests', '.tmp-build-'));

  try {
    return callback(tempRoot);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

test('asset definitions cover all eight profile SVGs deterministically', () => {
  assert.deepEqual(
    ASSET_DEFINITIONS.map((definition) => definition.filename),
    EXPECTED_FILENAMES,
  );

  const rendered = renderAllAssets();
  assert.equal(rendered.length, 8);

  for (const asset of rendered) {
    assert.ok(asset.content.startsWith('<svg '), `${asset.filename} should start with <svg`);
    assert.ok(asset.content.trimEnd().endsWith('</svg>'), `${asset.filename} should be closed`);

    const metadata = validateSvgDocument(asset.content, {
      source: asset.filename,
      width: asset.width,
      height: asset.height,
      viewBox: `0 0 ${asset.width} ${asset.height}`,
      role: 'img',
      ariaLabel: asset.ariaLabel,
    });

    assert.equal(metadata.width, asset.width);
    assert.equal(metadata.height, asset.height);
  }
});

test('templates render the exact checked-in root SVG files', () => {
  const rendered = renderAllAssets();

  for (const asset of rendered) {
    const checkedIn = readFileSync(path.join(WORKSPACE_ROOT, asset.filename), 'utf8');
    assert.equal(
      asset.content,
      checkedIn,
      `${asset.filename} is stale; run "npm run build" to regenerate it`,
    );
  }
});

test('templates embed theme-specific styling and card metadata', () => {
  const cardOneDark = renderCard({ project: getCardProject(1), theme: 'dark' });
  const cardOneLight = renderCard({ project: getCardProject(1), theme: 'light' });

  assert.match(cardOneDark, /cardAccent_1_dark/);
  assert.match(cardOneDark, /fill="#f0f6fc"/);
  assert.match(cardOneLight, /cardAccent_1_light/);
  assert.match(cardOneLight, /fill="#1f2328"/);
  assert.match(cardOneLight, /aria-label="CANVASFLOW"/);
  assert.equal(CARD_PROJECTS.length, 3);

  const hero = renderHero();
  assert.match(hero, /aria-label="Yuka Wi GitHub Profile Hero"/);
  assert.match(hero, /viewBox="0 0 900 310"/);

  const contact = renderContact();
  assert.match(contact, /aria-label="Contact Yuka Wi"/);
  assert.match(contact, /viewBox="0 0 900 128"/);
});

test('template helpers reject invalid inputs', () => {
  assert.throws(() => getCardProject(99), RangeError);
  assert.throws(
    () => renderCard({ project: getCardProject(1), theme: 'sepia' }),
    /Unsupported card theme/,
  );
  assert.throws(() => renderCard({ theme: 'dark' }), TypeError);
});

test('validateSvgDocument rejects malformed markup and metadata mismatches', () => {
  const valid = renderContact();
  const validMetadata = validateSvgDocument(valid, { source: 'profile-contact.svg' });
  assert.equal(validMetadata.ariaLabel, 'Contact Yuka Wi');

  assert.throws(
    () => validateSvgDocument('<svg viewBox="0 0 10 10" width="10" height="10"><g></svg>'),
    (error) => error instanceof SvgParseError && error.code === 'ERR_INVALID_SVG',
  );
  assert.throws(
    () => validateSvgDocument('<svg viewBox="0 0 10 10" width="10" height="10"><rect></svg>'),
    (error) => error instanceof SvgParseError && error.code === 'ERR_INVALID_SVG',
  );
  assert.throws(
    () => validateSvgDocument('<svg viewBox="0 0 10 10" width="10" height="10"><rect/>'),
    (error) => error instanceof SvgParseError && error.code === 'ERR_INVALID_SVG',
  );
  assert.throws(
    () =>
      validateSvgDocument(
        '<svg viewBox="0 0 10 10" width="10" height="10" role="img" aria-label="A"></svg>',
        { width: 20 },
      ),
    (error) => error instanceof SvgParseError && error.code === 'ERR_SVG_VALIDATION',
  );
  assert.throws(
    () =>
      validateSvgDocument(
        '<svg viewBox="0 0 10 10" width="10" height="10" role="img" aria-label="A"></svg>',
        { role: 'presentation' },
      ),
    (error) => error instanceof SvgParseError && error.code === 'ERR_SVG_VALIDATION',
  );
});

test('prepareAssetOutputs validates generated metadata against the asset definitions', () => {
  const outputs = prepareAssetOutputs();

  assert.equal(outputs.length, 8);
  assert.ok(outputs.every((output) => output.targetPath.startsWith(WORKSPACE_ROOT)));

  assert.throws(() => prepareAssetOutputs({ root: '' }), /Workspace root/);
});

test('buildAssets writes files into the target root and is idempotent', () => {
  withTempRoot((tempRoot) => {
    const firstRun = buildAssets({ root: tempRoot });
    assert.equal(firstRun.length, 8);
    assert.ok(firstRun.every((entry) => entry.status === 'written'));

    for (const filename of EXPECTED_FILENAMES) {
      const target = path.join(tempRoot, filename);
      assert.ok(existsSync(target), `${filename} should exist after build`);
      assert.equal(readFileSync(target, 'utf8'), readFileSync(path.join(WORKSPACE_ROOT, filename), 'utf8'));
    }

    const secondRun = buildAssets({ root: tempRoot });
    assert.ok(secondRun.every((entry) => entry.status === 'unchanged'));
  });
});

test('buildAssets check mode reports drift without modifying files', () => {
  withTempRoot((tempRoot) => {
    buildAssets({ root: tempRoot });
    const heroPath = path.join(tempRoot, 'profile-hero.svg');
    const cardPath = path.join(tempRoot, 'profile-card-2-light.svg');

    writeFileSync(heroPath, '<svg>stale</svg>', 'utf8');
    rmSync(cardPath);

    const results = buildAssets({ root: tempRoot, check: true });
    const byFilename = new Map(results.map((entry) => [entry.filename, entry.status]));

    assert.equal(byFilename.get('profile-hero.svg'), 'outdated');
    assert.equal(byFilename.get('profile-card-2-light.svg'), 'missing');
    assert.equal(byFilename.get('profile-contact.svg'), 'unchanged');
    assert.equal(readFileSync(heroPath, 'utf8'), '<svg>stale</svg>');
    assert.equal(existsSync(cardPath), false);
  });
});

test('prepareAssetOutputs returns outputs sorted by filename deterministically', () => {
  const first = prepareAssetOutputs();
  const second = prepareAssetOutputs();

  assert.deepEqual(
    first.map((entry) => entry.filename),
    [...EXPECTED_FILENAMES].sort(),
  );
  assert.deepEqual(
    first.map((entry) => entry.filename),
    second.map((entry) => entry.filename),
  );
});

test('buildAssets rejects invalid options and wraps write failures', () => {
  assert.throws(
    () => prepareAssetOutputs(null),
    (error) => error instanceof AssetBuildError && error.code === 'ERR_INVALID_BUILD_OUTPUT',
  );
  assert.throws(
    () => buildAssets(null),
    (error) => error instanceof AssetBuildError && error.code === 'ERR_INVALID_BUILD_OUTPUT',
  );
  assert.throws(
    () => buildAssets({ check: 'yes' }),
    (error) => error instanceof AssetBuildError && error.code === 'ERR_INVALID_BUILD_OUTPUT',
  );
  assert.throws(
    () => prepareAssetOutputs({ root: '   ' }),
    (error) => error instanceof AssetBuildError && error.code === 'ERR_INVALID_ROOT',
  );

  withTempRoot((tempRoot) => {
    const missingRoot = path.join(tempRoot, 'missing-dir');
    assert.throws(
      () => buildAssets({ root: missingRoot }),
      (error) =>
        error instanceof AssetBuildError &&
        error.code === 'ERR_ASSET_WRITE' &&
        /Unable to write asset profile-card-1-dark\.svg/.test(error.message),
    );
  });
});

test('build-assets CLI exits non-zero with a stable code for unknown arguments', () => {
  const scriptPath = path.join(WORKSPACE_ROOT, 'scripts', 'build-assets.mjs');
  const result = spawnSync(process.execPath, [scriptPath, '--bogus'], {
    cwd: WORKSPACE_ROOT,
    encoding: 'utf8',
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /\[ERR_UNKNOWN_ARGUMENT\] Unknown argument: --bogus/);
});
