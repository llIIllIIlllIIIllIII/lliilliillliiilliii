import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ERROR_CODES, formatIssue } from '../scripts/lib/errors.mjs';
import { ManifestError, readManifest, validateManifest } from '../scripts/lib/manifest.mjs';
import { validateAssets } from '../scripts/validate-assets.mjs';
import { AssetBuildError, buildAssets, prepareAssetOutputs } from '../scripts/build-assets.mjs';
import {
  FIXTURES_ROOT,
  FIXTURE_NAMES,
  fixtureDir,
  readFixtureFile,
  runBuildCli,
  runValidateCli,
  withFixtureCopy,
  withTempDir,
} from './helpers/fixtures.mjs';

function issueDetails(issues) {
  return issues.map((issue) => formatIssue(issue)).join('\n');
}

function codesOf(issues) {
  return [...new Set(issues.map((issue) => issue.code))];
}

test('fixture corpus ships every documented scenario directory with a README', () => {
  for (const name of FIXTURE_NAMES) {
    const directory = fixtureDir(name);
    assert.ok(existsSync(directory), `missing fixture directory: ${name}`);
    assert.ok(
      existsSync(path.join(directory, 'README.md')),
      `fixture "${name}" should contain README.md`,
    );
  }

  assert.ok(existsSync(path.join(fixtureDir('valid'), 'profile.manifest.json')));
  assert.ok(!existsSync(path.join(fixtureDir('missing-svg'), 'fixture-card-1-light.svg')));
  assert.ok(!existsSync(path.join(fixtureDir('missing-theme-pair'), 'fixture-card-1-light.svg')));
  assert.ok(!existsSync(path.join(fixtureDir('missing-manifest'), 'profile.manifest.json')));
  assert.equal(readFixtureFile('empty-manifest', 'profile.manifest.json').trim(), '');
  assert.equal(readFixtureFile('empty-config', 'profile.manifest.json').trim(), '{}');

  assert.throws(() => fixtureDir('../valid'), /Unknown fixture/);

  const fixturesReadme = readFileSync(path.join(FIXTURES_ROOT, 'README.md'), 'utf8');
  for (const name of FIXTURE_NAMES) {
    assert.ok(
      fixturesReadme.includes(`\`${name}/\``),
      `tests/fixtures/README.md should document "${name}/"`,
    );
  }
});

test('valid fixture passes manifest, asset, and CLI validation with exit code 0', () => {
  const root = fixtureDir('valid');
  const manifestPath = path.join(root, 'profile.manifest.json');

  const manifest = readManifest({ manifestPath });
  assert.equal(manifest.name, 'fixture-profile');
  assert.deepEqual(validateManifest(manifest, { root }), []);

  const result = validateAssets({ root });
  assert.equal(result.ok, true, issueDetails(result.issues));
  assert.deepEqual(result.issues, []);
  assert.equal(result.manifestPath, manifestPath);
  assert.equal(result.summary.assetCount, 3);
  assert.equal(result.summary.svgCount, 4);
  assert.equal(result.summary.themePairCount, 1);
  assert.equal(result.summary.completeThemePairCount, 1);
  assert.equal(result.readme.referenceCount, 5);
  assert.equal(result.readme.pictureCount, 1);

  const cli = runValidateCli(['--root', root]);
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(cli.stderr, '');
  assert.match(
    cli.stdout,
    /Validated 3 assets \(4 SVG files\), 1\/1 dark\/light theme pairs, and 5 README references/,
  );
  assert.ok(cli.stdout.includes(manifestPath));

  const equalsForm = runValidateCli([`--root=${root}`, '--no-readme']);
  assert.equal(equalsForm.status, 0, equalsForm.stderr);
});

test('missing-svg fixture reports ERR_ASSET_FILE_MISSING with field and message, exit code 1', () => {
  const root = fixtureDir('missing-svg');
  const result = validateAssets({ root });

  assert.equal(result.ok, false);
  assert.deepEqual(codesOf(result.issues), [ERROR_CODES.ASSET_FILE_MISSING]);

  const issue = result.issues[0];
  assert.equal(issue.code, 'ERR_ASSET_FILE_MISSING');
  assert.equal(issue.field, 'assets[1] (card-1).variants.light.path');
  assert.equal(issue.message, 'SVG file does not exist: fixture-card-1-light.svg');

  const cli = runValidateCli(['--root', root]);
  assert.equal(cli.status, 1);
  assert.equal(cli.stdout, '');
  assert.match(cli.stderr, /\[ERR_ASSET_FILE_MISSING\] assets\[1\] \(card-1\)\.variants\.light\.path:/);
  assert.match(cli.stderr, /fixture-card-1-light\.svg/);
  assert.match(cli.stderr, /Asset validation failed: \d+ issue\(s\) found\./);
});

test('corrupt-svg fixture reports ERR_SVG_XML_INVALID and exits with code 1', () => {
  const root = fixtureDir('corrupt-svg');
  const result = validateAssets({ root });

  assert.equal(result.ok, false);
  assert.ok(
    result.issues.some(
      (issue) =>
        issue.code === ERROR_CODES.SVG_XML_INVALID &&
        issue.field === 'assets[0] (hero).variants.default.path' &&
        issue.message.length > 0,
    ),
    issueDetails(result.issues),
  );

  const cli = runValidateCli(['--root', root]);
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /\[ERR_SVG_XML_INVALID\] assets\[0\] \(hero\)\.variants\.default\.path/);
  assert.match(cli.stderr, /Mismatched closing tag/);
  assert.match(cli.stderr, /Asset validation failed: \d+ issue\(s\) found\./);
});

test('broken-readme fixture reports orphan, alt binding, and theme pair issues with locations', () => {
  const root = fixtureDir('broken-readme');
  const result = validateAssets({ root });

  assert.equal(result.ok, false);
  const codes = codesOf(result.issues);
  assert.ok(codes.includes(ERROR_CODES.README_ORPHAN), issueDetails(result.issues));
  assert.ok(codes.includes(ERROR_CODES.README_REFERENCE), issueDetails(result.issues));
  assert.ok(codes.includes(ERROR_CODES.THEME_PAIR_INCOMPLETE), issueDetails(result.issues));

  const orphan = result.issues.find((issue) => issue.code === ERROR_CODES.README_ORPHAN);
  assert.ok(orphan, issueDetails(result.issues));
  assert.equal(orphan.file, 'README.md');
  assert.equal(orphan.line, 16);
  assert.equal(orphan.column, 1);
  assert.match(orphan.message, /references \.\/fixture-orphan\.svg/);
  assert.match(orphan.message, /not declared in the manifest/);

  const altIssue = result.issues.find(
    (issue) =>
      issue.code === ERROR_CODES.README_REFERENCE &&
      issue.field === 'assets[0] (hero).readme.alt',
  );
  assert.ok(altIssue, issueDetails(result.issues));
  assert.equal(altIssue.message, 'README.md is missing alt="Fixture Hero"');

  const pairIssue = result.issues.find(
    (issue) =>
      issue.code === ERROR_CODES.THEME_PAIR_INCOMPLETE &&
      issue.field.includes('(card-1).variants.light') &&
      issue.file === 'README.md',
  );
  assert.ok(pairIssue, issueDetails(result.issues));
  assert.equal(pairIssue.line, 9);
  assert.match(pairIssue.message, /prefers-color-scheme: light/);

  const cli = runValidateCli(['--root', root]);
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /\[ERR_README_ORPHAN\] readme \(README\.md:16:1\):/);
  assert.match(cli.stderr, /\[ERR_THEME_PAIR_INCOMPLETE\]/);
  assert.match(cli.stderr, /Asset validation failed: \d+ issue\(s\) found\./);

  const skipped = validateAssets({ root, checkReadme: false });
  assert.equal(skipped.ok, true, issueDetails(skipped.issues));
  const cliSkipped = runValidateCli(['--root', root, '--no-readme']);
  assert.equal(cliSkipped.status, 0, cliSkipped.stderr);
  assert.equal(cliSkipped.stderr, '');
});

test('missing-theme-pair fixture reports incomplete dark/light card pairing and exits with 1', () => {
  const root = fixtureDir('missing-theme-pair');
  const result = validateAssets({ root });

  assert.equal(result.ok, false);
  const pairIssues = result.issues.filter(
    (issue) => issue.code === ERROR_CODES.THEME_PAIR_INCOMPLETE,
  );
  assert.ok(pairIssues.length >= 1, issueDetails(result.issues));
  assert.ok(
    pairIssues.some(
      (issue) =>
        issue.field === 'assets[1] (card-1).variants' &&
        issue.message.includes('missing: "light"'),
    ),
    issueDetails(result.issues),
  );
  assert.ok(
    codesOf(result.issues).includes('ERR_MISSING_VARIANT'),
    issueDetails(result.issues),
  );

  const cli = runValidateCli(['--root', root]);
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /\[ERR_THEME_PAIR_INCOMPLETE\]/);
  assert.match(cli.stderr, /Asset validation failed: \d+ issue\(s\) found\./);
});

test('empty-manifest fixture fails fast with ERR_MANIFEST_EMPTY and exit code 1', () => {
  const root = fixtureDir('empty-manifest');
  const manifestPath = path.join(root, 'profile.manifest.json');

  assert.throws(
    () => readManifest({ manifestPath }),
    (error) => {
      assert.ok(error instanceof ManifestError);
      assert.equal(error.code, ERROR_CODES.MANIFEST_EMPTY);
      assert.equal(error.message, `Manifest at ${manifestPath} is empty`);
      return true;
    },
  );

  const result = validateAssets({ root });
  assert.equal(result.ok, false);
  assert.equal(result.manifest, null);
  assert.equal(result.issues.length, 1);
  assert.equal(result.issues[0].code, ERROR_CODES.MANIFEST_EMPTY);
  assert.equal(result.issues[0].field, 'manifest');
  assert.equal(result.issues[0].message, `Manifest at ${manifestPath} is empty`);
  assert.equal(result.summary.issueCount, 1);

  const cli = runValidateCli(['--root', root]);
  assert.equal(cli.status, 1);
  assert.equal(cli.stdout, '');
  assert.match(cli.stderr, /\[ERR_MANIFEST_EMPTY\] manifest: Manifest at .+profile\.manifest\.json is empty/);
  assert.match(cli.stderr, /Asset validation failed: 1 issue\(s\) found\./);
});

test('empty-config fixture reports structural manifest issues and exits with code 1', () => {
  const root = fixtureDir('empty-config');
  const manifestPath = path.join(root, 'profile.manifest.json');

  const manifest = readManifest({ manifestPath });
  assert.deepEqual(manifest, {});

  const result = validateAssets({ root });
  assert.equal(result.ok, false);
  const codes = codesOf(result.issues);
  assert.ok(codes.includes('ERR_INVALID_MANIFEST'), issueDetails(result.issues));
  assert.ok(codes.includes('ERR_UNSUPPORTED_SCHEMA_VERSION'), issueDetails(result.issues));
  assert.ok(codes.includes(ERROR_CODES.INVALID_README), issueDetails(result.issues));
  assert.ok(
    result.issues.every(
      (issue) => typeof issue.code === 'string' && typeof issue.field === 'string' && issue.message.length > 0,
    ),
    issueDetails(result.issues),
  );

  const cli = runValidateCli(['--root', root]);
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /\[ERR_INVALID_MANIFEST\]/);
  assert.match(cli.stderr, /Asset validation failed: \d+ issue\(s\) found\./);
});

test('invalid-json fixture reports ERR_MANIFEST_PARSE and exit code 1', () => {
  const root = fixtureDir('invalid-json');
  const manifestPath = path.join(root, 'profile.manifest.json');

  assert.throws(
    () => readManifest({ manifestPath }),
    (error) => {
      assert.ok(error instanceof ManifestError);
      assert.equal(error.code, ERROR_CODES.MANIFEST_PARSE);
      assert.match(error.message, /Unable to parse manifest at/);
      return true;
    },
  );

  const result = validateAssets({ root });
  assert.equal(result.ok, false);
  assert.equal(result.issues.length, 1);
  assert.equal(result.issues[0].code, ERROR_CODES.MANIFEST_PARSE);
  assert.match(result.issues[0].message, /Unable to parse manifest at/);

  const cli = runValidateCli(['--root', root]);
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /\[ERR_MANIFEST_PARSE\] manifest: Unable to parse manifest at/);
});

test('missing-manifest fixture reports ERR_MANIFEST_READ and exit code 1', () => {
  const root = fixtureDir('missing-manifest');
  const manifestPath = path.join(root, 'profile.manifest.json');

  const result = validateAssets({ root });
  assert.equal(result.ok, false);
  assert.equal(result.manifest, null);
  assert.equal(result.issues[0].code, ERROR_CODES.MANIFEST_READ);
  assert.match(result.issues[0].message, /Unable to read manifest at/);
  assert.ok(result.issues[0].message.includes(manifestPath));

  const cli = runValidateCli(['--root', root]);
  assert.equal(cli.status, 1);
  assert.equal(cli.stdout, '');
  assert.match(cli.stderr, /\[ERR_MANIFEST_READ\] manifest: Unable to read manifest at/);
});

test('validator CLI exits with code 2 for invalid arguments and 0 for --help', () => {
  const root = fixtureDir('valid');

  const unknown = runValidateCli(['--root', root, '--bogus']);
  assert.equal(unknown.status, 2);
  assert.equal(unknown.stdout, '');
  assert.match(
    unknown.stderr,
    /^Invalid arguments: \[ERR_UNKNOWN_ARGUMENT\] Unknown argument: --bogus/,
  );

  const missingValue = runValidateCli(['--root']);
  assert.equal(missingValue.status, 2);
  assert.match(missingValue.stderr, /\[ERR_MISSING_ARGUMENT\] Missing value for --root/);

  const emptyValue = runValidateCli(['--manifest=']);
  assert.equal(emptyValue.status, 2);
  assert.match(emptyValue.stderr, /\[ERR_MISSING_ARGUMENT\] Missing value for --manifest/);

  const help = runValidateCli(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage: node scripts\/validate-assets\.mjs/);
});

test('--manifest can point at a fixture manifest while assets resolve from --root', () => {
  const root = fixtureDir('valid');
  const manifestPath = path.join(root, 'profile.manifest.json');

  const cli = runValidateCli(['--root', root, '--manifest', manifestPath]);
  assert.equal(cli.status, 0, cli.stderr);

  const copied = withTempDir((tempDir) => {
    const externalManifest = path.join(tempDir, 'alternate.manifest.json');
    writeFileSync(externalManifest, readFixtureFile('valid', 'profile.manifest.json'), 'utf8');
    return runValidateCli(['--root', root, '--manifest', externalManifest]);
  });

  assert.equal(copied.status, 0, copied.stderr);
  assert.ok(copied.stdout.includes('alternate.manifest.json'));
});

test('fixture copies allow mutation checks without altering checked-in fixtures', () => {
  withFixtureCopy('valid', (root) => {
    rmSync(path.join(root, 'fixture-card-1-light.svg'));
    const result = validateAssets({ root });
    assert.equal(result.ok, false);
    assert.ok(
      result.issues.some(
        (issue) =>
          issue.code === ERROR_CODES.ASSET_FILE_MISSING &&
          issue.field.includes('(card-1).variants.light.path'),
      ),
      issueDetails(result.issues),
    );
  });

  const pristine = validateAssets({ root: fixtureDir('valid') });
  assert.equal(pristine.ok, true, issueDetails(pristine.issues));
});

test('build script rejects invalid options with coded errors and checks fixture roots', () => {
  assert.throws(
    () => buildAssets({ root: '' }),
    (error) => error instanceof AssetBuildError && error.code === ERROR_CODES.INVALID_ROOT,
  );
  assert.throws(
    () => buildAssets({ root: fixtureDir('valid'), check: 'yes' }),
    (error) =>
      error instanceof AssetBuildError && error.code === ERROR_CODES.INVALID_BUILD_OUTPUT,
  );
  assert.throws(
    () => prepareAssetOutputs(null),
    (error) =>
      error instanceof AssetBuildError && error.code === ERROR_CODES.INVALID_BUILD_OUTPUT,
  );

  withFixtureCopy('valid', (root) => {
    const outputs = prepareAssetOutputs({ root });
    assert.equal(outputs.length, 8);
    assert.ok(outputs.every((output) => path.dirname(output.targetPath) === root));

    const drift = buildAssets({ root, check: true });
    assert.equal(drift.length, 8);
    assert.ok(
      drift.every((entry) => entry.status === 'missing'),
      drift.map((entry) => `${entry.filename}:${entry.status}`).join(', '),
    );
    assert.ok(!existsSync(path.join(root, 'profile-hero.svg')));

    const built = buildAssets({ root });
    assert.ok(built.every((entry) => entry.status === 'written'));
    assert.ok(existsSync(path.join(root, 'profile-hero.svg')));

    const rebuilt = buildAssets({ root });
    assert.ok(rebuilt.every((entry) => entry.status === 'unchanged'));
    assert.equal(buildAssets({ root, check: true }).length, 8);
    assert.ok(buildAssets({ root, check: true }).every((entry) => entry.status === 'unchanged'));
  });

  const unknown = runBuildCli(['--bogus']);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Asset build failed: \[ERR_UNKNOWN_ARGUMENT\] Unknown argument: --bogus/);

  const check = runBuildCli(['--check']);
  assert.equal(check.status, 0, check.stderr);
});
