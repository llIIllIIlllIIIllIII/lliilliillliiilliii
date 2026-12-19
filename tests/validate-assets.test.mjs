import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { ERROR_CODES, WorkspaceError, formatIssue } from '../scripts/lib/errors.mjs';
import { WORKSPACE_ROOT } from '../scripts/lib/paths.mjs';
import {
  DEFAULT_SVG_POLICY,
  SVG_NAMESPACE,
  resolveSvgPolicy,
  validateSvgFile,
  validateSvgText,
} from '../scripts/lib/validate-svg.mjs';
import {
  CLI_USAGE,
  parseValidateArgs,
  runValidateCli,
  validateAssets,
} from '../scripts/validate-assets.mjs';

const EXPECTED_SVG_FILES = [
  'profile-hero.svg',
  'profile-card-1-dark.svg',
  'profile-card-1-light.svg',
  'profile-card-2-dark.svg',
  'profile-card-2-light.svg',
  'profile-card-3-dark.svg',
  'profile-card-3-light.svg',
  'profile-contact.svg',
];

const baseManifest = JSON.parse(
  readFileSync(path.join(WORKSPACE_ROOT, 'profile.manifest.json'), 'utf8'),
);

function withTempWorkspace(callback) {
  const tempRoot = mkdtempSync(path.join(WORKSPACE_ROOT, 'tests', '.tmp-validate-'));

  try {
    for (const filename of EXPECTED_SVG_FILES) {
      copyFileSync(path.join(WORKSPACE_ROOT, filename), path.join(tempRoot, filename));
    }

    writeFileSync(
      path.join(tempRoot, 'profile.manifest.json'),
      `${JSON.stringify(baseManifest, null, 2)}\n`,
      'utf8',
    );

    return callback(tempRoot);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

function editManifest(root, mutate) {
  const manifestPath = path.join(root, 'profile.manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  mutate(manifest);
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

function createCapture() {
  let buffer = '';

  return {
    write(chunk) {
      buffer += String(chunk);
      return true;
    },
    read() {
      return buffer;
    },
  };
}

const VALID_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 20" width="10" height="20" role="img" aria-label="A &amp; B"><rect/></svg>';

test('validateSvgText accepts well-formed SVG documents matching expectations', () => {
  const result = validateSvgText(VALID_SVG, {
    source: 'valid.svg',
    expected: {
      width: 10,
      height: 20,
      viewBox: '0 0 10 20',
      role: 'img',
      ariaLabel: 'A & B',
    },
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.issues, []);
  assert.equal(result.metadata.width, 10);
  assert.equal(result.metadata.ariaLabel, 'A & B');
});

test('validateSvgText reports malformed XML, missing attributes, invalid attributes, and mismatches', () => {
  const malformed = validateSvgText(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 20" width="10" height="20" role="img" aria-label="A"><g></svg>',
    { source: 'bad.svg' },
  );
  assert.equal(malformed.ok, false);
  assert.ok(malformed.issues.some((issue) => issue.code === ERROR_CODES.SVG_XML_INVALID));

  const truncated = validateSvgText(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 20" width="10" height="20" role="img" aria-label="A"><rect/>',
    { source: 'truncated.svg' },
  );
  assert.ok(truncated.issues.some((issue) => issue.code === ERROR_CODES.SVG_XML_INVALID));

  const missingLabel = validateSvgText(
    VALID_SVG.replace(' aria-label="A &amp; B"', ''),
    { source: 'missing-label.svg', field: 'contact.path' },
  );
  assert.ok(
    missingLabel.issues.some(
      (issue) =>
        issue.code === ERROR_CODES.SVG_MISSING_ATTRIBUTE &&
        issue.attribute === 'aria-label' &&
        issue.field === 'contact.path',
    ),
  );

  const wrongNamespace = validateSvgText(
    VALID_SVG.replace('http://www.w3.org/2000/svg', 'https://example.com/not-svg'),
    { source: 'namespace.svg' },
  );
  assert.ok(
    wrongNamespace.issues.some(
      (issue) =>
        issue.code === ERROR_CODES.SVG_INVALID_ATTRIBUTE && issue.attribute === 'xmlns',
    ),
  );

  const zeroWidth = validateSvgText(VALID_SVG.replace('width="10"', 'width="0"'), {
    source: 'zero-width.svg',
  });
  assert.ok(
    zeroWidth.issues.some(
      (issue) =>
        issue.code === ERROR_CODES.SVG_INVALID_ATTRIBUTE && issue.message.includes('width'),
    ),
  );

  const mismatch = validateSvgText(VALID_SVG, {
    source: 'mismatch.svg',
    expected: { width: 11, viewBox: '0 0 11 20', ariaLabel: 'Other' },
  });
  assert.ok(
    mismatch.issues.some(
      (issue) =>
        issue.code === ERROR_CODES.SVG_METADATA_MISMATCH && issue.attribute === 'width',
    ),
  );
  assert.ok(
    mismatch.issues.some(
      (issue) =>
        issue.code === ERROR_CODES.SVG_METADATA_MISMATCH && issue.attribute === 'aria-label',
    ),
  );
  assert.ok(
    mismatch.issues.some(
      (issue) =>
        issue.code === ERROR_CODES.SVG_METADATA_MISMATCH && issue.attribute === 'viewBox',
    ),
  );
});

test('resolveSvgPolicy validates policy definitions and falls back to strict defaults', () => {
  assert.deepEqual(resolveSvgPolicy(undefined), { policy: DEFAULT_SVG_POLICY, issues: [] });

  const invalid = resolveSvgPolicy(
    {
      namespace: 'not-a-url',
      role: '',
      requiredAttributes: ['width', 'width', 'bogus'],
      unexpected: true,
    },
    { field: 'svg' },
  );

  assert.deepEqual(invalid.policy, DEFAULT_SVG_POLICY);
  assert.ok(invalid.issues.length >= 5);
  assert.ok(invalid.issues.every((issue) => issue.code === ERROR_CODES.INVALID_SVG_POLICY));
  assert.ok(invalid.issues.some((issue) => issue.field === 'svg.unexpected'));

  const notObject = resolveSvgPolicy('strict');
  assert.deepEqual(notObject.policy, DEFAULT_SVG_POLICY);
  assert.equal(notObject.issues[0].code, ERROR_CODES.INVALID_SVG_POLICY);

  const custom = resolveSvgPolicy({
    namespace: SVG_NAMESPACE,
    role: 'img',
    requiredAttributes: ['xmlns', 'width', 'height', 'viewBox'],
  });
  assert.deepEqual(custom.issues, []);
  assert.deepEqual(custom.policy.requiredAttributes, ['xmlns', 'width', 'height', 'viewBox']);
});

test('validateSvgFile reports missing files and invalid file paths as issues', () => {
  const missing = validateSvgFile(path.join(WORKSPACE_ROOT, 'tests', '__missing__.svg'), {
    relativePath: 'tests/__missing__.svg',
    field: 'assets[0].variants.default.path',
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.issues[0].code, ERROR_CODES.ASSET_FILE_MISSING);
  assert.equal(missing.issues[0].field, 'assets[0].variants.default.path');

  const invalidPath = validateSvgFile('');
  assert.equal(invalidPath.ok, false);
  assert.equal(invalidPath.issues[0].code, ERROR_CODES.ASSET_FILE_READ);
});

test('validateAssets validates the checked-in manifest and all SVG files', () => {
  const result = validateAssets();

  assert.equal(result.ok, true);
  assert.deepEqual(result.issues, []);
  assert.equal(result.summary.assetCount, 5);
  assert.equal(result.summary.svgCount, 8);
  assert.equal(result.policy.namespace, SVG_NAMESPACE);
  assert.equal(result.policy.role, 'img');
});

test('validateAssets reports missing SVG files with the manifest path field', () => {
  withTempWorkspace((root) => {
    rmSync(path.join(root, 'profile-card-2-light.svg'));

    const result = validateAssets({ root, checkReadme: false });

    assert.equal(result.ok, false);
    const issue = result.issues.find((entry) => entry.code === ERROR_CODES.ASSET_FILE_MISSING);
    assert.ok(issue, result.issues.map(formatIssue).join('\n'));
    assert.match(issue.field, /\(card-2\)\.variants\.light\.path/);
    assert.match(issue.message, /profile-card-2-light\.svg/);
  });
});

test('validateAssets reports malformed SVG XML', () => {
  withTempWorkspace((root) => {
    writeFileSync(
      path.join(root, 'profile-hero.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 310" width="900" height="310" role="img" aria-label="Yuka Wi GitHub Profile Hero"><g></svg>',
      'utf8',
    );

    const result = validateAssets({ root, checkReadme: false });

    assert.equal(result.ok, false);
    const issue = result.issues.find((entry) => entry.code === ERROR_CODES.SVG_XML_INVALID);
    assert.ok(issue, result.issues.map(formatIssue).join('\n'));
    assert.match(issue.field, /\(hero\)\.variants\.default\.path/);
  });
});

test('validateAssets reports missing required SVG attributes and invalid attributes', () => {
  withTempWorkspace((root) => {
    const cardPath = path.join(root, 'profile-card-1-dark.svg');
    const cardSvg = readFileSync(cardPath, 'utf8');
    writeFileSync(cardPath, cardSvg.replace(' aria-label="CANVASFLOW"', ''), 'utf8');

    const contactPath = path.join(root, 'profile-contact.svg');
    const contactSvg = readFileSync(contactPath, 'utf8');
    writeFileSync(
      contactPath,
      contactSvg.replace('http://www.w3.org/2000/svg', 'https://example.com/svg'),
      'utf8',
    );

    const result = validateAssets({ root, checkReadme: false });

    assert.equal(result.ok, false);
    assert.ok(
      result.issues.some(
        (issue) =>
          issue.code === ERROR_CODES.SVG_MISSING_ATTRIBUTE &&
          issue.attribute === 'aria-label' &&
          issue.field.includes('(card-1).variants.dark.path'),
      ),
      result.issues.map(formatIssue).join('\n'),
    );
    assert.ok(
      result.issues.some(
        (issue) =>
          issue.code === ERROR_CODES.SVG_INVALID_ATTRIBUTE &&
          issue.attribute === 'xmlns' &&
          issue.field.includes('(contact).variants.default.path'),
      ),
      result.issues.map(formatIssue).join('\n'),
    );
  });
});

test('validateAssets reports metadata mismatches between manifest and SVG files', () => {
  withTempWorkspace((root) => {
    editManifest(root, (manifest) => {
      const card = manifest.assets.find((asset) => asset.id === 'card-1');
      card.ariaLabel = 'CHANGED LABEL';
      card.variants.dark.width = 300;
    });

    const result = validateAssets({ root, checkReadme: false });

    assert.equal(result.ok, false);
    assert.ok(
      result.issues.some(
        (issue) =>
          issue.code === ERROR_CODES.SVG_METADATA_MISMATCH &&
          issue.attribute === 'width' &&
          issue.field.includes('(card-1).variants.dark.path'),
      ),
      result.issues.map(formatIssue).join('\n'),
    );
    assert.ok(
      result.issues.some(
        (issue) =>
          issue.code === ERROR_CODES.SVG_METADATA_MISMATCH &&
          issue.attribute === 'viewBox' &&
          issue.field.includes('(card-1).variants.dark.path'),
      ),
      result.issues.map(formatIssue).join('\n'),
    );
    assert.ok(
      result.issues.some(
        (issue) =>
          issue.code === ERROR_CODES.SVG_METADATA_MISMATCH &&
          issue.attribute === 'aria-label' &&
          issue.field.includes('(card-1).variants.dark.path'),
      ),
      result.issues.map(formatIssue).join('\n'),
    );
  });
});

test('validateAssets reports invalid SVG policy definitions from the manifest', () => {
  withTempWorkspace((root) => {
    editManifest(root, (manifest) => {
      manifest.svg = {
        namespace: 'not-a-url',
        requiredAttributes: ['width', 'bogus'],
        extra: true,
      };
    });

    const result = validateAssets({ root, checkReadme: false });

    assert.equal(result.ok, false);
    assert.ok(
      result.issues.some(
        (issue) =>
          issue.code === ERROR_CODES.INVALID_SVG_POLICY &&
          issue.field === 'svg.requiredAttributes',
      ),
      result.issues.map(formatIssue).join('\n'),
    );
    assert.ok(
      result.issues.some(
        (issue) =>
          issue.code === ERROR_CODES.INVALID_SVG_POLICY && issue.field === 'svg.extra',
      ),
    );
  });
});

test('validateAssets reports malformed manifest structures without throwing', () => {
  withTempWorkspace((root) => {
    writeFileSync(
      path.join(root, 'profile.manifest.json'),
      JSON.stringify({ schemaVersion: 2, assets: 'nope' }),
      'utf8',
    );

    const result = validateAssets({ root, checkReadme: false });

    assert.equal(result.ok, false);
    assert.equal(result.manifest.schemaVersion, 2);
    assert.ok(
      result.issues.some((issue) => issue.code === 'ERR_UNSUPPORTED_SCHEMA_VERSION'),
      result.issues.map(formatIssue).join('\n'),
    );
    assert.ok(result.issues.some((issue) => issue.code === 'ERR_INVALID_README'));
    assert.ok(result.issues.some((issue) => issue.code === 'ERR_INVALID_ASSET'));
  });
});

test('validateAssets reports missing manifests and rejects invalid roots', () => {
  const missingPath = path.join(WORKSPACE_ROOT, 'tests', '__missing_manifest__.json');
  const result = validateAssets({ manifestPath: missingPath });

  assert.equal(result.ok, false);
  assert.equal(result.issues.length, 1);
  assert.equal(result.issues[0].code, ERROR_CODES.MANIFEST_READ);
  assert.equal(result.issues[0].field, 'manifest');

  assert.throws(
    () => validateAssets({ root: '' }),
    (error) => error instanceof WorkspaceError && error.code === ERROR_CODES.INVALID_ROOT,
  );
  assert.throws(
    () => validateAssets({ manifestPath: '   ' }),
    (error) => error instanceof WorkspaceError && error.code === ERROR_CODES.MANIFEST_READ,
  );
});

test('parseValidateArgs handles flags and rejects unknown or incomplete arguments', () => {
  const options = parseValidateArgs(['--root', 'tmp', '--manifest=profile.json', '--no-readme']);
  assert.equal(options.root, 'tmp');
  assert.equal(options.manifestPath, 'profile.json');
  assert.equal(options.checkReadme, false);
  assert.equal(options.help, false);

  assert.equal(parseValidateArgs(['--help']).help, true);
  assert.equal(parseValidateArgs(['--readme']).checkReadme, true);

  for (const argv of [['--unknown'], ['--root'], ['--manifest'], ['--manifest='], ['--root=']]) {
    assert.throws(
      () => parseValidateArgs(argv),
      (error) =>
        error instanceof WorkspaceError &&
        (error.code === ERROR_CODES.UNKNOWN_ARGUMENT ||
          error.code === ERROR_CODES.MISSING_ARGUMENT),
      `expected argument error for ${argv.join(' ')}`,
    );
  }
});

test('runValidateCli returns stable exit codes for valid, invalid, and malformed input', () => {
  const helpOut = createCapture();
  const helpErr = createCapture();
  assert.equal(runValidateCli(['--help'], { stdout: helpOut, stderr: helpErr }), 0);
  assert.equal(helpOut.read(), `${CLI_USAGE}\n`);
  assert.equal(helpErr.read(), '');

  const okOut = createCapture();
  const okErr = createCapture();
  assert.equal(runValidateCli([], { stdout: okOut, stderr: okErr }), 0);
  assert.match(okOut.read(), /Validated 5 assets \(8 SVG files\)/);
  assert.equal(okErr.read(), '');

  const missingOut = createCapture();
  const missingErr = createCapture();
  const missingPath = path.join(WORKSPACE_ROOT, 'tests', '__missing_manifest__.json');
  assert.equal(
    runValidateCli(['--manifest', missingPath], { stdout: missingOut, stderr: missingErr }),
    1,
  );
  assert.equal(missingOut.read(), '');
  assert.match(missingErr.read(), /\[ERR_MANIFEST_READ\] manifest:/);

  const argOut = createCapture();
  const argErr = createCapture();
  assert.equal(runValidateCli(['--bogus'], { stdout: argOut, stderr: argErr }), 2);
  assert.equal(argOut.read(), '');
  assert.match(argErr.read(), /\[ERR_UNKNOWN_ARGUMENT\] Unknown argument: --bogus/);
});

test('validate-assets CLI process exits non-zero for missing manifests', () => {
  const scriptPath = path.join(WORKSPACE_ROOT, 'scripts', 'validate-assets.mjs');
  const missingPath = path.join(WORKSPACE_ROOT, 'tests', '__missing_manifest__.json');
  const result = spawnSync(process.execPath, [scriptPath, '--manifest', missingPath], {
    cwd: WORKSPACE_ROOT,
    encoding: 'utf8',
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /ERR_MANIFEST_READ/);
});

test('validateAssets reports empty manifests and unknown fields without throwing', () => {
  withTempWorkspace((root) => {
    writeFileSync(path.join(root, 'profile.manifest.json'), '  \n', 'utf8');

    const result = validateAssets({ root, checkReadme: false });
    assert.equal(result.ok, false);
    assert.equal(result.manifest, null);
    assert.equal(result.issues.length, 1);
    assert.equal(result.issues[0].code, ERROR_CODES.MANIFEST_EMPTY);
    assert.equal(result.issues[0].field, 'manifest');
    assert.equal(result.summary.issueCount, 1);

    const stdout = createCapture();
    const stderr = createCapture();
    assert.equal(
      runValidateCli(['--root', root, '--no-readme'], { stdout, stderr }),
      1,
    );
    assert.equal(stdout.read(), '');
    assert.match(stderr.read(), /\[ERR_MANIFEST_EMPTY\] manifest:/);
  });

  withTempWorkspace((root) => {
    editManifest(root, (manifest) => {
      manifest.themes[0].media = '(prefers-color-scheme: dark';
      manifest.assets[0].mystery = true;
    });

    const result = validateAssets({ root, checkReadme: false });
    assert.equal(result.ok, false);
    assert.ok(
      result.issues.some(
        (issue) => issue.code === ERROR_CODES.INVALID_THEME_MEDIA && issue.field === 'themes[0].media',
      ),
      result.issues.map(formatIssue).join('\n'),
    );
    assert.ok(
      result.issues.some(
        (issue) => issue.code === ERROR_CODES.UNKNOWN_FIELD && issue.field.includes('(hero).mystery'),
      ),
      result.issues.map(formatIssue).join('\n'),
    );
  });
});

test('validateAssets reports duplicate SVG ids and rejects invalid options', () => {
  withTempWorkspace((root) => {
    const cardPath = path.join(root, 'profile-card-1-dark.svg');
    const svg = readFileSync(cardPath, 'utf8');
    writeFileSync(
      cardPath,
      svg.replace('</svg>', '<g id="cardAccent_1_dark"/></svg>'),
      'utf8',
    );

    const result = validateAssets({ root, checkReadme: false });
    assert.equal(result.ok, false);
    assert.ok(
      result.issues.some(
        (issue) =>
          issue.code === ERROR_CODES.SVG_DUPLICATE_ID &&
          issue.id === 'cardAccent_1_dark' &&
          issue.field.includes('(card-1).variants.dark.path'),
      ),
      result.issues.map(formatIssue).join('\n'),
    );
  });

  assert.throws(
    () => validateAssets(null),
    (error) => error instanceof WorkspaceError && error.code === ERROR_CODES.INVALID_OPTIONS,
  );
  assert.throws(
    () => validateAssets({ checkReadme: 'no' }),
    (error) => error instanceof WorkspaceError && error.code === ERROR_CODES.INVALID_OPTIONS,
  );
});
