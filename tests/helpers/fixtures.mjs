import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const WORKSPACE_ROOT = path.resolve(HERE, '..', '..');
export const FIXTURES_ROOT = path.resolve(HERE, '..', 'fixtures');

export const FIXTURE_NAMES = Object.freeze([
  'valid',
  'missing-svg',
  'corrupt-svg',
  'broken-readme',
  'missing-theme-pair',
  'empty-manifest',
  'empty-config',
  'invalid-json',
  'missing-manifest',
]);

/**
 * Resolves the absolute path of a fixture workspace directory.
 */
export function fixtureDir(name) {
  if (!FIXTURE_NAMES.includes(name)) {
    throw new Error(`Unknown fixture "${name}"`);
  }

  return path.join(FIXTURES_ROOT, name);
}

/**
 * Reads a UTF-8 file inside a fixture workspace.
 */
export function readFixtureFile(name, ...segments) {
  return readFileSync(path.join(fixtureDir(name), ...segments), 'utf8');
}

/**
 * Copies a fixture workspace into a throwaway directory under tests/ so tests can
 * mutate it without touching the checked-in fixtures.
 */
export function withFixtureCopy(name, callback, { prefix = 'fixture-copy-' } = {}) {
  const tempRoot = mkdtempSync(path.join(WORKSPACE_ROOT, 'tests', `.tmp-${prefix}`));

  try {
    cpSync(fixtureDir(name), tempRoot, { recursive: true });
    return callback(tempRoot);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

/**
 * Creates an empty throwaway directory under tests/ for ad-hoc workspace layouts.
 */
export function withTempDir(callback, { prefix = 'fixture-tmp-' } = {}) {
  const tempRoot = mkdtempSync(path.join(WORKSPACE_ROOT, 'tests', `.tmp-${prefix}`));

  try {
    return callback(tempRoot);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

/**
 * Runs the validator CLI as a child process and captures stdout, stderr, and exit status.
 */
export function runValidateCli(args = [], { cwd = WORKSPACE_ROOT } = {}) {
  return spawnSync(
    process.execPath,
    [path.join(WORKSPACE_ROOT, 'scripts', 'validate-assets.mjs'), ...args],
    { cwd, encoding: 'utf8' },
  );
}

/**
 * Runs the asset build CLI as a child process and captures stdout, stderr, and exit status.
 */
export function runBuildCli(args = [], { cwd = WORKSPACE_ROOT } = {}) {
  return spawnSync(
    process.execPath,
    [path.join(WORKSPACE_ROOT, 'scripts', 'build-assets.mjs'), ...args],
    { cwd, encoding: 'utf8' },
  );
}
