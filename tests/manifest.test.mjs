import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ManifestError,
  ManifestValidationError,
  assertValidManifest,
  loadManifest,
  readManifest,
  validateManifest,
} from '../scripts/lib/manifest.mjs';
import { WORKSPACE_ROOT } from '../scripts/lib/paths.mjs';

const manifest = readManifest();

function cloneManifest() {
  return structuredClone(manifest);
}

function issueSummary(issues) {
  return issues.map((issue) => `${issue.code} ${issue.field}: ${issue.message}`).join('\n');
}

test('profile manifest declares all profile assets, theme pairs, and README bindings', () => {
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.readme, 'README.md');
  assert.deepEqual(
    manifest.themes.map((theme) => theme.name),
    ['dark', 'light'],
  );
  assert.equal(manifest.defaultTheme, 'dark');
  assert.deepEqual(
    manifest.assets.map((asset) => asset.id),
    ['hero', 'card-1', 'card-2', 'card-3', 'contact'],
  );

  const cards = manifest.assets.filter((asset) => asset.kind === 'card');
  assert.deepEqual(
    cards.map((card) => card.order),
    [1, 2, 3],
  );

  for (const card of cards) {
    assert.deepEqual(Object.keys(card.variants).sort(), ['dark', 'light']);
  }

  const totalVariants = manifest.assets.reduce(
    (total, asset) => total + Object.keys(asset.variants).length,
    0,
  );
  assert.equal(totalVariants, 8);
});

test('checked-in manifest, SVG files, and README references agree', () => {
  const issues = validateManifest(manifest);
  assert.deepEqual(issues, [], issueSummary(issues));
});

test('loadManifest returns a validated manifest', () => {
  const loaded = loadManifest();
  assert.equal(loaded.name, 'yuka-wi-profile');
  assert.equal(loaded.assets.length, 5);
});

test('missing theme variants are reported without crashing', () => {
  const broken = cloneManifest();
  delete broken.assets.find((asset) => asset.id === 'card-1').variants.light;

  const issues = validateManifest(broken, { checkFiles: false, checkReadme: false });

  assert.ok(
    issues.some(
      (issue) =>
        issue.code === 'ERR_MISSING_VARIANT' &&
        issue.field.includes('(card-1).variants') &&
        issue.message.includes('light'),
    ),
    issueSummary(issues),
  );
});

test('manifest dimensions are checked against each SVG file', () => {
  const broken = cloneManifest();
  broken.assets.find((asset) => asset.id === 'hero').variants.default.width = 901;

  const issues = validateManifest(broken, { checkReadme: false });

  assert.ok(
    issues.some(
      (issue) =>
        issue.code === 'ERR_SVG_MISMATCH' &&
        issue.field.includes('(hero).variants.default.width') &&
        issue.message.includes('901'),
    ),
    issueSummary(issues),
  );
  assert.ok(
    issues.some(
      (issue) =>
        issue.code === 'ERR_SVG_MISMATCH' &&
        issue.field.includes('(hero).variants.default.viewBox'),
    ),
    issueSummary(issues),
  );
});

test('asset paths cannot escape the workspace', () => {
  const broken = cloneManifest();
  broken.assets[0].variants.default.path = '../profile-hero.svg';

  const issues = validateManifest(broken, { checkFiles: false, checkReadme: false });

  assert.ok(
    issues.some(
      (issue) =>
        issue.code === 'ERR_PATH_ESCAPE' && issue.field.includes('(hero).variants.default.path'),
    ),
    issueSummary(issues),
  );
});

test('theme filenames must match their variant and share a card stem', () => {
  const mismatchedTheme = cloneManifest();
  const mismatchCard = mismatchedTheme.assets.find((asset) => asset.id === 'card-1');
  mismatchCard.variants.dark.path = 'profile-card-1-light.svg';

  const mismatchIssues = validateManifest(mismatchedTheme, {
    checkFiles: false,
    checkReadme: false,
  });
  assert.ok(
    mismatchIssues.some(
      (issue) =>
        issue.code === 'ERR_THEME_MISMATCH' &&
        issue.field.includes('(card-1).variants.dark.path'),
    ),
    issueSummary(mismatchIssues),
  );

  const mismatchedPair = cloneManifest();
  const pairCard = mismatchedPair.assets.find((asset) => asset.id === 'card-1');
  pairCard.variants.dark.path = 'profile-card-2-dark.svg';

  const pairIssues = validateManifest(mismatchedPair, { checkFiles: false, checkReadme: false });
  assert.ok(
    pairIssues.some((issue) => issue.code === 'ERR_THEME_PAIR_MISMATCH'),
    issueSummary(pairIssues),
  );
});

test('stale README bindings and invalid anchors are detected', () => {
  const brokenAlt = cloneManifest();
  brokenAlt.assets.find((asset) => asset.id === 'contact').readme.alt = '不存在的文案';

  const altIssues = validateManifest(brokenAlt, { checkFiles: false });
  assert.ok(
    altIssues.some(
      (issue) =>
        issue.code === 'ERR_README_REFERENCE' &&
        issue.field.includes('(contact).readme.alt'),
    ),
    issueSummary(altIssues),
  );

  const brokenAnchor = cloneManifest();
  brokenAnchor.assets[0].readme.anchor = 'not-a-url';

  const anchorIssues = validateManifest(brokenAnchor, { checkFiles: false, checkReadme: false });
  assert.ok(
    anchorIssues.some(
      (issue) =>
        issue.code === 'ERR_INVALID_README_BINDING' &&
        issue.field.includes('(hero).readme.anchor'),
    ),
    issueSummary(anchorIssues),
  );
});

test('malformed manifest shapes return issues instead of throwing', () => {
  for (const value of [undefined, null, [], {}, { assets: 'nope' }]) {
    const issues = validateManifest(value, { checkFiles: false, checkReadme: false });
    assert.ok(issues.length > 0, `expected validation issues for ${JSON.stringify(value)}`);
  }

  assert.throws(
    () => assertValidManifest({}),
    (error) => {
      assert.ok(error instanceof ManifestValidationError);
      assert.equal(error.code, 'ERR_MANIFEST_VALIDATION');
      assert.ok(error.issues.length > 0);
      return true;
    },
  );
});

test('readManifest reports missing manifest files with a stable error code', () => {
  const missingPath = path.join(WORKSPACE_ROOT, 'tests', '__missing_manifest__.json');

  assert.throws(
    () => readManifest({ manifestPath: missingPath }),
    (error) => {
      assert.ok(error instanceof ManifestError);
      assert.equal(error.code, 'ERR_MANIFEST_READ');
      return true;
    },
  );
});
