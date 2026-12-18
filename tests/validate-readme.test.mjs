import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { formatIssue } from '../scripts/lib/errors.mjs';
import { readManifest, validateManifest } from '../scripts/lib/manifest.mjs';
import { WORKSPACE_ROOT } from '../scripts/lib/paths.mjs';
import {
  parseReadmeReferences,
  resolveSvgReference,
  validateReadmeReferences,
} from '../scripts/lib/validate-readme.mjs';
import {
  REQUIRED_THEME_PAIRS,
  summarizeThemePairs,
  validateThemePairing,
} from '../scripts/lib/validate-manifest.mjs';
import { validateAssets } from '../scripts/validate-assets.mjs';

const manifest = readManifest();
const readmeText = readFileSync(path.join(WORKSPACE_ROOT, 'README.md'), 'utf8');

function expectationsFrom(source) {
  return source.assets.map((asset, index) => ({
    field: `assets[${index}] (${asset.id})`,
    id: asset.id,
    kind: asset.kind,
    readme: asset.readme,
    variants: Object.entries(asset.variants).map(([variantName, variant]) => ({
      variantName,
      path: variant.path,
    })),
  }));
}

function validateAgainstReadme(text, source = manifest) {
  return validateReadmeReferences(text, {
    file: source.readme,
    expectations: expectationsFrom(source),
    themes: source.themes,
    defaultTheme: source.defaultTheme,
  });
}

test('resolveSvgReference normalizes README SVG references', () => {
  assert.deepEqual(resolveSvgReference('./profile-hero.svg'), {
    path: 'profile-hero.svg',
    canonical: true,
    raw: './profile-hero.svg',
  });
  assert.deepEqual(resolveSvgReference('profile-hero.svg'), {
    path: 'profile-hero.svg',
    canonical: false,
    raw: 'profile-hero.svg',
  });
  assert.deepEqual(resolveSvgReference('./profile-hero.svg?v=2'), {
    path: 'profile-hero.svg',
    canonical: true,
    raw: './profile-hero.svg?v=2',
  });
  assert.equal(resolveSvgReference('https://example.com/a.svg'), null);
  assert.equal(resolveSvgReference('./notes.txt'), null);
  assert.equal(resolveSvgReference('/profile-hero.svg').path, null);
  assert.equal(resolveSvgReference('./../profile-hero.svg').path, null);
});

test('parseReadmeReferences extracts img/source references with picture grouping and positions', () => {
  const parsed = parseReadmeReferences(readmeText, { file: 'README.md' });

  assert.equal(parsed.references.length, 11);
  assert.equal(parsed.pictures.length, 3);
  assert.ok(parsed.anchors.length > 0);

  const heroImg = parsed.references.find((reference) => reference.path === 'profile-hero.svg');
  assert.equal(heroImg.tag, 'img');
  assert.equal(heroImg.line, 3);
  assert.equal(heroImg.column, 5);
  assert.equal(heroImg.pictureId, null);
  assert.equal(heroImg.alt, 'Yuka Wi');
  assert.equal(heroImg.width, '100%');

  const darkSource = parsed.references.find(
    (reference) =>
      reference.path === 'profile-card-1-dark.svg' && reference.tag === 'source',
  );
  assert.equal(darkSource.line, 10);
  assert.equal(darkSource.media, '(prefers-color-scheme: dark)');
  assert.equal(darkSource.pictureId, 0);

  const lightSource = parsed.references.find(
    (reference) =>
      reference.path === 'profile-card-1-light.svg' && reference.tag === 'source',
  );
  assert.equal(lightSource.line, 11);
  assert.equal(lightSource.media, '(prefers-color-scheme: light)');

  const picture = parsed.pictures[0];
  assert.equal(picture.line, 9);
  assert.equal(picture.sources.length, 2);
  assert.equal(picture.img.path, 'profile-card-1-dark.svg');
  assert.equal(picture.img.line, 12);
});

test('parseReadmeReferences ignores tags inside markdown code spans and HTML comments', () => {
  const text = [
    'Use `<picture><source srcset="./fake.svg" /></picture>` for pairing.',
    '<!-- <img src="./commented.svg" alt="comment" /> -->',
    '<img src="./profile-hero.svg" alt="real" />',
    '```html',
    '<source srcset="./fenced.svg" />',
    '```',
  ].join('\n');
  const parsed = parseReadmeReferences(text);

  assert.equal(parsed.references.length, 1);
  assert.equal(parsed.pictures.length, 0);
  assert.equal(parsed.references[0].path, 'profile-hero.svg');
  assert.equal(parsed.references[0].line, 3);
  assert.equal(parsed.references[0].column, 1);
});

test('validateReadmeReferences accepts the checked-in README and manifest', () => {
  const result = validateAgainstReadme(readmeText);

  assert.deepEqual(result.issues, []);
  assert.equal(result.summary.referenceCount, 11);
  assert.equal(result.summary.pictureCount, 3);
});

test('validateReadmeReferences reports incomplete dark/light picture pairs with locations', () => {
  const withoutLightSource = readmeText.replace(
    '      <source media="(prefers-color-scheme: light)" srcset="./profile-card-1-light.svg" />\n',
    '',
  );
  const result = validateAgainstReadme(withoutLightSource);

  const missingReference = result.issues.find(
    (issue) =>
      issue.code === 'ERR_README_REFERENCE' &&
      issue.field.includes('(card-1).variants.light.path'),
  );
  assert.ok(missingReference, result.issues.map(formatIssue).join('\n'));
  assert.match(missingReference.message, /does not reference \.\/profile-card-1-light\.svg/);

  const incompletePair = result.issues.find(
    (issue) =>
      issue.code === 'ERR_THEME_PAIR_INCOMPLETE' &&
      issue.field.includes('(card-1).variants.light'),
  );
  assert.ok(incompletePair, result.issues.map(formatIssue).join('\n'));
  assert.equal(incompletePair.file, 'README.md');
  assert.equal(incompletePair.line, 9);
  assert.match(incompletePair.message, /missing <source media="\(prefers-color-scheme: light\)"/);
});

test('validateReadmeReferences reports source media mismatches and non-picture card references', () => {
  const wrongMedia = readmeText.replace(
    '<source media="(prefers-color-scheme: light)" srcset="./profile-card-2-light.svg" />',
    '<source media="(prefers-color-scheme: dark)" srcset="./profile-card-2-light.svg" />',
  );
  const wrongMediaResult = validateAgainstReadme(wrongMedia);
  const mediaIssue = wrongMediaResult.issues.find(
    (issue) =>
      issue.code === 'ERR_README_REFERENCE' &&
      issue.field.includes('(card-2).variants.light') &&
      issue.message.includes('must declare media'),
  );
  assert.ok(mediaIssue, wrongMediaResult.issues.map(formatIssue).join('\n'));
  assert.equal(mediaIssue.file, 'README.md');
  assert.equal(mediaIssue.line, 19);

  const bareImg = `<img src="./profile-card-3-dark.svg" alt="bare" />\n`;
  const bareResult = validateAgainstReadme(`${readmeText}\n${bareImg}`);
  assert.ok(
    bareResult.issues.some(
      (issue) =>
        issue.code === 'ERR_THEME_PAIR_INCOMPLETE' &&
        issue.message.includes('outside a <picture> theme pair'),
    ),
    bareResult.issues.map(formatIssue).join('\n'),
  );
});

test('validateReadmeReferences reports orphan references with file and line/column', () => {
  const orphan = '<img src="./profile-extra.svg" alt="extra" />';
  const text = `${readmeText}\n${orphan}\n`;
  const expectedLine = readmeText.split('\n').length + 1;
  const result = validateAgainstReadme(text);

  const issue = result.issues.find((entry) => entry.code === 'ERR_README_ORPHAN');
  assert.ok(issue, result.issues.map(formatIssue).join('\n'));
  assert.equal(issue.file, 'README.md');
  assert.equal(issue.line, expectedLine);
  assert.equal(issue.column, 1);
  assert.match(issue.message, /\.\/profile-extra\.svg/);
  assert.match(formatIssue(issue), new RegExp(`\\(README\\.md:${expectedLine}:1\\)`));
});

test('validateReadmeReferences requires canonical ./ references', () => {
  const nonCanonical = readmeText.replace('src="./profile-hero.svg"', 'src="profile-hero.svg"');
  const result = validateAgainstReadme(nonCanonical);

  const issue = result.issues.find(
    (entry) =>
      entry.code === 'ERR_README_REFERENCE' &&
      entry.message.includes('must be written as "./profile-hero.svg"'),
  );
  assert.ok(issue, result.issues.map(formatIssue).join('\n'));
  assert.equal(issue.file, 'README.md');
  assert.equal(issue.line, 3);
});

test('ignored assets skip README binding checks and reject stray references', () => {
  const ignored = structuredClone(manifest);
  const contact = ignored.assets.find((asset) => asset.id === 'contact');
  contact.readme = {
    ignore: true,
    ignoreReason: 'Contact card is temporarily hidden from README',
  };

  const ignoredExpectations = expectationsFrom(ignored);
  const stillReferenced = validateReadmeReferences(readmeText, {
    file: ignored.readme,
    expectations: ignoredExpectations,
    themes: ignored.themes,
    defaultTheme: ignored.defaultTheme,
  });

  const ignoredIssue = stillReferenced.issues.find(
    (issue) => issue.code === 'ERR_README_IGNORED_REFERENCE',
  );
  assert.ok(ignoredIssue, stillReferenced.issues.map(formatIssue).join('\n'));
  assert.equal(ignoredIssue.file, 'README.md');
  assert.equal(ignoredIssue.line, 45);
  assert.ok(ignoredIssue.field.includes('(contact).variants.default.path'));

  const manifestIssues = validateManifest(ignored, { checkFiles: false, checkReadme: false });
  assert.deepEqual(manifestIssues, []);

  const withoutContact = readmeText.replace(
    /<p align="center">\n  <a href="https:\/\/github\.com\/lliilliillliiilliii">\n    <img src="\.\/profile-contact\.svg"[\s\S]*?<\/p>\n/,
    '',
  );
  assert.ok(!withoutContact.includes('profile-contact.svg'));
  const hiddenResult = validateReadmeReferences(withoutContact, {
    file: ignored.readme,
    expectations: ignoredExpectations,
    themes: ignored.themes,
    defaultTheme: ignored.defaultTheme,
  });
  assert.equal(
    hiddenResult.issues.some((issue) => issue.code === 'ERR_README_IGNORED_REFERENCE'),
    false,
  );
  assert.equal(
    hiddenResult.issues.some((issue) => issue.field.includes('(contact)')),
    false,
    hiddenResult.issues.map(formatIssue).join('\n'),
  );
  assert.deepEqual(hiddenResult.issues, []);
});

test('ignored assets require an ignoreReason in the manifest', () => {
  const broken = structuredClone(manifest);
  const contact = broken.assets.find((asset) => asset.id === 'contact');
  contact.readme = { ignore: true };

  const issues = validateManifest(broken, { checkFiles: false, checkReadme: false });
  assert.ok(
    issues.some(
      (issue) =>
        issue.code === 'ERR_INVALID_README_BINDING' &&
        issue.field.includes('(contact).readme.ignoreReason'),
    ),
    issues.map(formatIssue).join('\n'),
  );

  const nonBoolean = structuredClone(manifest);
  nonBoolean.assets[0].readme.ignore = 'yes';
  const nonBooleanIssues = validateManifest(nonBoolean, { checkFiles: false, checkReadme: false });
  assert.ok(
    nonBooleanIssues.some(
      (issue) =>
        issue.code === 'ERR_INVALID_README_BINDING' &&
        issue.field.includes('(hero).readme.ignore'),
    ),
  );
});

test('validateThemePairing enforces dark/light theme declarations and card pairs', () => {
  assert.deepEqual(REQUIRED_THEME_PAIRS, ['dark', 'light']);
  assert.deepEqual(validateThemePairing(manifest), []);

  const missingTheme = structuredClone(manifest);
  missingTheme.themes = missingTheme.themes.filter((theme) => theme.name !== 'light');
  const themeIssues = validateThemePairing(missingTheme);
  assert.ok(
    themeIssues.some(
      (issue) =>
        issue.code === 'ERR_THEME_PAIR_INCOMPLETE' &&
        issue.field === 'themes' &&
        issue.missingTheme === 'light',
    ),
    themeIssues.map(formatIssue).join('\n'),
  );

  const missingCardVariant = structuredClone(manifest);
  delete missingCardVariant.assets.find((asset) => asset.id === 'card-2').variants.light;
  const cardIssues = validateThemePairing(missingCardVariant);
  assert.ok(
    cardIssues.some(
      (issue) =>
        issue.code === 'ERR_THEME_PAIR_INCOMPLETE' &&
        issue.field.includes('(card-2).variants') &&
        issue.missingVariants.includes('light'),
    ),
    cardIssues.map(formatIssue).join('\n'),
  );

  const manifestIssues = validateManifest(missingCardVariant, {
    checkFiles: false,
    checkReadme: false,
  });
  assert.ok(
    manifestIssues.some(
      (issue) => issue.code === 'ERR_MISSING_VARIANT' && issue.field.includes('(card-2).variants'),
    ),
    manifestIssues.map(formatIssue).join('\n'),
  );
});

test('validateThemePairing reports mismatched card stems', () => {
  const broken = structuredClone(manifest);
  broken.assets.find((asset) => asset.id === 'card-1').variants.dark.path = 'profile-card-9-dark.svg';

  const issues = validateThemePairing(broken);
  const mismatch = issues.find((issue) => issue.code === 'ERR_THEME_PAIR_MISMATCH');
  assert.ok(mismatch, issues.map(formatIssue).join('\n'));
  assert.ok(mismatch.field.includes('(card-1).variants'));
  assert.deepEqual(mismatch.stems.sort(), ['profile-card-1', 'profile-card-9']);
});

test('summarizeThemePairs reports complete and incomplete card pairs', () => {
  const summary = summarizeThemePairs(manifest);
  assert.equal(summary.length, 3);
  assert.ok(summary.every((pair) => pair.complete));
  assert.deepEqual(summary[0], {
    id: 'card-1',
    order: 1,
    variants: {
      dark: 'profile-card-1-dark.svg',
      light: 'profile-card-1-light.svg',
    },
    complete: true,
  });

  const broken = structuredClone(manifest);
  delete broken.assets.find((asset) => asset.id === 'card-3').variants.dark;
  const brokenSummary = summarizeThemePairs(broken);
  const card3 = brokenSummary.find((pair) => pair.id === 'card-3');
  assert.equal(card3.complete, false);
  assert.equal(card3.variants.dark, null);
  assert.equal(card3.variants.light, 'profile-card-3-light.svg');
});

test('validateAssets reports README and theme-pair summary counts', () => {
  const result = validateAssets();

  assert.equal(result.ok, true);
  assert.equal(result.summary.themePairCount, 3);
  assert.equal(result.summary.completeThemePairCount, 3);
  assert.equal(result.summary.readmeReferenceCount, 11);
  assert.equal(result.summary.readmePictureCount, 3);
  assert.equal(result.readme.readmePath, 'README.md');
  assert.equal(result.themePairs.length, 3);
});

test('formatIssue includes file:line:column when an issue has a location', () => {
  const formatted = formatIssue({
    code: 'ERR_README_ORPHAN',
    field: 'readme',
    message: 'README.md references ./missing.svg',
    file: 'README.md',
    line: 12,
    column: 5,
  });

  assert.equal(
    formatted,
    '[ERR_README_ORPHAN] readme (README.md:12:5): README.md references ./missing.svg',
  );
});
