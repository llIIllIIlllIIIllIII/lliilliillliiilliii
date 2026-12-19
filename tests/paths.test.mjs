import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  AssetPathError,
  STATIC_VARIANT,
  WORKSPACE_PATHS,
  WORKSPACE_ROOT,
  assertSlug,
  assertSvgFilename,
  buildAssetFilename,
  buildThemedAssetName,
  isValidSlug,
  normalizeAssetPath,
  normalizeRoot,
  normalizeThemeName,
  normalizeVariantName,
  parseAssetFilename,
  resolveAssetFile,
  resolveWorkspacePath,
  toPosixPath,
  toWorkspaceRelative,
} from '../scripts/lib/paths.mjs';

function throwsAssetPathError(code) {
  return (error) => {
    assert.ok(error instanceof AssetPathError, `expected AssetPathError, got ${error}`);
    assert.equal(error.code, code);
    return true;
  };
}

test('workspace paths resolve to the project root and existing entry files', () => {
  assert.equal(WORKSPACE_PATHS.root, WORKSPACE_ROOT);
  assert.equal(WORKSPACE_PATHS.manifest, path.join(WORKSPACE_ROOT, 'profile.manifest.json'));
  assert.equal(WORKSPACE_PATHS.readme, path.join(WORKSPACE_ROOT, 'README.md'));
  assert.equal(WORKSPACE_PATHS.packageJson, path.join(WORKSPACE_ROOT, 'package.json'));

  for (const filePath of Object.values(WORKSPACE_PATHS)) {
    assert.ok(existsSync(filePath), `${filePath} should exist`);
  }
});

test('theme and variant names are normalized and validated', () => {
  assert.equal(STATIC_VARIANT, 'default');
  assert.equal(normalizeThemeName(' DARK '), 'dark');
  assert.equal(normalizeThemeName('high-contrast'), 'high-contrast');
  assert.equal(normalizeVariantName('Light'), 'light');
  assert.equal(normalizeVariantName('default'), 'default');

  assert.throws(() => normalizeThemeName('default'), throwsAssetPathError('ERR_RESERVED_NAME'));
  assert.throws(() => normalizeThemeName('dark_theme'), throwsAssetPathError('ERR_INVALID_NAME'));
  assert.throws(() => normalizeThemeName(''), throwsAssetPathError('ERR_INVALID_NAME'));
  assert.throws(() => normalizeThemeName(null), throwsAssetPathError('ERR_INVALID_NAME'));
  assert.throws(() => normalizeVariantName('two words'), throwsAssetPathError('ERR_INVALID_NAME'));
});

test('slug validation rejects uppercase, spaces, and unsafe characters', () => {
  assert.equal(isValidSlug('card-1'), true);
  assert.equal(isValidSlug('profile-card-1'), true);
  assert.equal(isValidSlug('Card-1'), false);
  assert.equal(isValidSlug('card--1'), false);
  assert.equal(isValidSlug('card 1'), false);
  assert.equal(isValidSlug('../card'), false);
  assert.equal(isValidSlug(123), false);
  assert.equal(assertSlug('card-1'), 'card-1');
  assert.throws(() => assertSlug('Card-1'), throwsAssetPathError('ERR_INVALID_NAME'));
});

test('POSIX normalization converts separators and rejects empty input', () => {
  assert.equal(toPosixPath('profile\\card\\1.svg'), 'profile/card/1.svg');
  assert.equal(toPosixPath('profile/card.svg'), 'profile/card.svg');
  assert.throws(() => toPosixPath(''), throwsAssetPathError('ERR_INVALID_PATH'));
});

test('workspace-relative paths resolve safely inside the project root', () => {
  const heroPath = resolveWorkspacePath('./profile-hero.svg');

  assert.equal(heroPath, path.join(WORKSPACE_ROOT, 'profile-hero.svg'));
  assert.equal(
    resolveWorkspacePath('nested//folder/placeholder.svg'),
    path.join(WORKSPACE_ROOT, 'nested', 'folder', 'placeholder.svg'),
  );

  assert.throws(() => resolveWorkspacePath('nested/../profile-hero.svg'), throwsAssetPathError('ERR_PATH_ESCAPE'));
  assert.throws(() => resolveWorkspacePath('../profile-hero.svg'), throwsAssetPathError('ERR_PATH_ESCAPE'));
  assert.throws(() => resolveWorkspacePath('/etc/passwd'), throwsAssetPathError('ERR_PATH_ABSOLUTE'));
  assert.throws(() => resolveWorkspacePath('C:\\temp\\profile.svg'), throwsAssetPathError('ERR_PATH_ABSOLUTE'));
  assert.throws(() => resolveWorkspacePath(''), throwsAssetPathError('ERR_INVALID_PATH'));
  assert.throws(() => resolveWorkspacePath('.'), throwsAssetPathError('ERR_INVALID_PATH'));
  assert.throws(() => resolveWorkspacePath('folder/'), throwsAssetPathError('ERR_INVALID_PATH'));
  assert.throws(() => resolveWorkspacePath(' profile.svg'), throwsAssetPathError('ERR_INVALID_PATH'));
  assert.throws(() => resolveWorkspacePath('profile.svg\0'), throwsAssetPathError('ERR_INVALID_PATH'));
  assert.throws(() => resolveWorkspacePath(42), throwsAssetPathError('ERR_INVALID_PATH'));
});

test('absolute asset paths convert to canonical workspace-relative POSIX paths', () => {
  const absoluteHeroPath = path.join(WORKSPACE_ROOT, 'profile-hero.svg');

  assert.equal(toWorkspaceRelative(absoluteHeroPath), 'profile-hero.svg');
  assert.throws(
    () => toWorkspaceRelative(path.join(WORKSPACE_ROOT, '..', 'outside.svg')),
    throwsAssetPathError('ERR_PATH_OUTSIDE_WORKSPACE'),
  );
  assert.throws(
    () => toWorkspaceRelative(WORKSPACE_ROOT),
    throwsAssetPathError('ERR_PATH_OUTSIDE_WORKSPACE'),
  );
  assert.throws(
    () => toWorkspaceRelative('profile-hero.svg'),
    throwsAssetPathError('ERR_INVALID_PATH'),
  );
});

test('asset paths normalize to workspace-relative SVG files', () => {
  assert.equal(normalizeAssetPath('./profile-hero.svg'), 'profile-hero.svg');
  assert.equal(
    resolveAssetFile('profile-hero.svg'),
    path.join(WORKSPACE_ROOT, 'profile-hero.svg'),
  );

  assert.throws(
    () => normalizeAssetPath('profile-hero.png'),
    throwsAssetPathError('ERR_INVALID_SVG_EXTENSION'),
  );
  assert.throws(
    () => normalizeAssetPath('../profile-hero.svg'),
    throwsAssetPathError('ERR_PATH_ESCAPE'),
  );
  assert.throws(
    () => resolveAssetFile('profile-hero'),
    throwsAssetPathError('ERR_INVALID_SVG_EXTENSION'),
  );
});

test('SVG filenames reject directories and non-SVG extensions', () => {
  assert.equal(assertSvgFilename('profile-hero.svg'), 'profile-hero.svg');
  assert.throws(
    () => assertSvgFilename('assets/profile-hero.svg'),
    throwsAssetPathError('ERR_INVALID_ASSET_NAME'),
  );
  assert.throws(
    () => assertSvgFilename('assets\\profile-hero.svg'),
    throwsAssetPathError('ERR_INVALID_ASSET_NAME'),
  );
  assert.throws(
    () => assertSvgFilename('profile-hero.png'),
    throwsAssetPathError('ERR_INVALID_ASSET_NAME'),
  );
  assert.throws(
    () => assertSvgFilename(''),
    throwsAssetPathError('ERR_INVALID_ASSET_NAME'),
  );
});

test('theme variant filenames parse and round-trip with manifest themes', () => {
  const themes = ['dark', 'light'];

  assert.deepEqual(parseAssetFilename('profile-card-1-dark.svg', { themes }), {
    filename: 'profile-card-1-dark.svg',
    stem: 'profile-card-1',
    theme: 'dark',
    variant: 'dark',
    themed: true,
    extension: '.svg',
  });
  assert.deepEqual(parseAssetFilename('profile-card-1-light.svg', { themes }), {
    filename: 'profile-card-1-light.svg',
    stem: 'profile-card-1',
    theme: 'light',
    variant: 'light',
    themed: true,
    extension: '.svg',
  });
  assert.deepEqual(parseAssetFilename('profile-hero.svg', { themes }), {
    filename: 'profile-hero.svg',
    stem: 'profile-hero',
    theme: null,
    variant: STATIC_VARIANT,
    themed: false,
    extension: '.svg',
  });

  assert.equal(buildThemedAssetName('profile-card-1', 'dark'), 'profile-card-1-dark.svg');
  assert.equal(buildAssetFilename('profile-hero'), 'profile-hero.svg');
  assert.equal(buildAssetFilename('profile-hero', 'default'), 'profile-hero.svg');
  assert.equal(buildAssetFilename('profile-card-1', 'light'), 'profile-card-1-light.svg');

  const built = buildThemedAssetName('profile-card-2', 'Light');
  assert.equal(built, 'profile-card-2-light.svg');
  assert.equal(parseAssetFilename(built, { themes }).stem, 'profile-card-2');
  assert.equal(parseAssetFilename(built, { themes }).theme, 'light');

  assert.throws(
    () => buildThemedAssetName('profile-card-1', 'default'),
    throwsAssetPathError('ERR_RESERVED_NAME'),
  );
  assert.throws(
    () => buildAssetFilename('profile card 1', 'dark'),
    throwsAssetPathError('ERR_INVALID_NAME'),
  );
  assert.throws(
    () => buildAssetFilename('profile-hero', 'default', { extension: '.png' }),
    throwsAssetPathError('ERR_INVALID_SVG_EXTENSION'),
  );
  assert.throws(
    () => parseAssetFilename('profile-card-1-dark.svg', { themes: 'dark' }),
    throwsAssetPathError('ERR_INVALID_THEME_LIST'),
  );
  assert.throws(
    () => parseAssetFilename('Profile-card-1-dark.svg', { themes }),
    throwsAssetPathError('ERR_INVALID_ASSET_NAME'),
  );
});

test('path validation rejects control characters, reserved names, and invalid roots', () => {
  assert.throws(() => resolveWorkspacePath('profile\t.svg'), throwsAssetPathError('ERR_INVALID_PATH'));
  assert.throws(() => resolveWorkspacePath('profile?.svg'), throwsAssetPathError('ERR_INVALID_PATH'));
  assert.throws(
    () => resolveWorkspacePath('folder /profile.svg'),
    throwsAssetPathError('ERR_INVALID_PATH'),
  );
  assert.throws(
    () => resolveWorkspacePath('folder/profile.svg.'),
    throwsAssetPathError('ERR_INVALID_PATH'),
  );
  assert.throws(
    () => resolveWorkspacePath('profile-hero.svg', { root: '' }),
    throwsAssetPathError('ERR_INVALID_PATH'),
  );
  assert.equal(normalizeRoot('.'), path.resolve('.'));
});
