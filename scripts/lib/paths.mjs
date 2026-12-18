import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LIB_DIR = path.dirname(fileURLToPath(import.meta.url));

export const WORKSPACE_ROOT = path.resolve(LIB_DIR, '..', '..');
export const MANIFEST_FILE = 'profile.manifest.json';
export const README_FILE = 'README.md';
export const PACKAGE_FILE = 'package.json';
export const SVG_EXTENSION = '.svg';
export const STATIC_VARIANT = 'default';

export const WORKSPACE_PATHS = Object.freeze({
  root: WORKSPACE_ROOT,
  manifest: path.join(WORKSPACE_ROOT, MANIFEST_FILE),
  readme: path.join(WORKSPACE_ROOT, README_FILE),
  packageJson: path.join(WORKSPACE_ROOT, PACKAGE_FILE),
});

const SLUG_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export class AssetPathError extends Error {
  constructor(message, { code = 'ERR_ASSET_PATH', value } = {}) {
    super(message);
    this.name = 'AssetPathError';
    this.code = code;

    if (value !== undefined) {
      this.value = value;
    }
  }
}

function assertNonEmptyString(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AssetPathError(`${label} must be a non-empty string`, {
      code: 'ERR_INVALID_PATH',
      value,
    });
  }

  return value;
}

/**
 * Checks whether a value is a canonical lowercase slug such as `card-1`.
 */
export function isValidSlug(value) {
  return typeof value === 'string' && SLUG_PATTERN.test(value);
}

export function assertSlug(value, label = 'Asset stem') {
  if (!isValidSlug(value)) {
    throw new AssetPathError(
      `${label} must be a lowercase slug (letters, digits, and single hyphens)`,
      { code: 'ERR_INVALID_NAME', value },
    );
  }

  return value;
}

/**
 * Resolves a workspace root path and rejects blank or non-string values.
 */
export function normalizeRoot(root, label = 'Workspace root') {
  return path.resolve(assertNonEmptyString(root, label));
}

/**
 * Normalizes a theme name from user input while rejecting invalid or reserved names.
 */
export function normalizeThemeName(value) {
  const normalized = normalizeVariantName(value);

  if (normalized === STATIC_VARIANT) {
    throw new AssetPathError(
      `"${STATIC_VARIANT}" is reserved for non-themed assets and cannot be used as a theme`,
      { code: 'ERR_RESERVED_NAME', value },
    );
  }

  return normalized;
}

/**
 * Normalizes a variant key. The reserved `default` variant is allowed here.
 */
export function normalizeVariantName(value) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AssetPathError('Variant name must be a non-empty string', {
      code: 'ERR_INVALID_NAME',
      value,
    });
  }

  const normalized = value.trim().toLowerCase();

  if (!isValidSlug(normalized)) {
    throw new AssetPathError(
      'Variant name must be a lowercase slug (letters, digits, and single hyphens)',
      { code: 'ERR_INVALID_NAME', value },
    );
  }

  return normalized;
}

/**
 * Converts platform path separators to POSIX separators.
 */
export function toPosixPath(filePath) {
  return assertNonEmptyString(filePath, 'Path').replace(/\\/g, '/');
}

function getRelativeSegments(relativePath, label = 'Workspace relative path') {
  const posixPath = toPosixPath(relativePath);

  if (posixPath !== posixPath.trim()) {
    throw new AssetPathError(`${label} must not contain leading or trailing whitespace`, {
      code: 'ERR_INVALID_PATH',
      value: relativePath,
    });
  }

  if (posixPath.startsWith('/') || /^[a-zA-Z]:/.test(posixPath)) {
    throw new AssetPathError(`${label} must be relative to the workspace root`, {
      code: 'ERR_PATH_ABSOLUTE',
      value: relativePath,
    });
  }

  if (/[\u0000-\u001f\u007f]/.test(posixPath)) {
    throw new AssetPathError(`${label} must not contain control characters`, {
      code: 'ERR_INVALID_PATH',
      value: relativePath,
    });
  }

  if (/[<>:"|?*]/.test(posixPath)) {
    throw new AssetPathError(`${label} must not contain reserved path characters`, {
      code: 'ERR_INVALID_PATH',
      value: relativePath,
    });
  }

  if (posixPath.endsWith('/')) {
    throw new AssetPathError(`${label} must point to a file, not a directory`, {
      code: 'ERR_INVALID_PATH',
      value: relativePath,
    });
  }

  const segments = posixPath.split('/').filter((segment) => segment !== '' && segment !== '.');

  if (segments.length === 0) {
    throw new AssetPathError(`${label} must point to a file inside the workspace`, {
      code: 'ERR_INVALID_PATH',
      value: relativePath,
    });
  }

  if (segments.some((segment) => segment === '..')) {
    throw new AssetPathError(`${label} must not contain ".." segments`, {
      code: 'ERR_PATH_ESCAPE',
      value: relativePath,
    });
  }

  if (segments.some((segment) => segment !== segment.trim() || segment.endsWith('.'))) {
    throw new AssetPathError(
      `${label} segments must not contain surrounding whitespace or trailing dots`,
      {
        code: 'ERR_INVALID_PATH',
        value: relativePath,
      },
    );
  }

  return segments;
}

/**
 * Resolves a workspace-relative path and guarantees that it cannot escape `root`.
 */
export function resolveWorkspacePath(relativePath, { root = WORKSPACE_ROOT } = {}) {
  const rootDir = normalizeRoot(root);
  const segments = getRelativeSegments(relativePath);

  return path.resolve(rootDir, ...segments);
}

/**
 * Converts an absolute path inside the workspace to a canonical POSIX relative path.
 */
export function toWorkspaceRelative(absolutePath, { root = WORKSPACE_ROOT } = {}) {
  const rootDir = path.resolve(assertNonEmptyString(root, 'Workspace root'));
  const candidate = assertNonEmptyString(absolutePath, 'Absolute path');

  if (!path.isAbsolute(candidate)) {
    throw new AssetPathError('Absolute path must be absolute', {
      code: 'ERR_INVALID_PATH',
      value: absolutePath,
    });
  }

  const resolved = path.resolve(candidate);
  const relative = path.relative(rootDir, resolved);
  const escapesRoot = relative === '..' || relative.startsWith(`..${path.sep}`);

  if (relative.length === 0 || escapesRoot || path.isAbsolute(relative)) {
    throw new AssetPathError('Path must point to a file inside the workspace root', {
      code: 'ERR_PATH_OUTSIDE_WORKSPACE',
      value: absolutePath,
    });
  }

  return relative.split(path.sep).join('/');
}

/**
 * Normalizes and validates a workspace-relative SVG asset path.
 */
export function normalizeAssetPath(assetPath, { root = WORKSPACE_ROOT } = {}) {
  const rootDir = path.resolve(assertNonEmptyString(root, 'Workspace root'));
  const absolutePath = resolveWorkspacePath(assetPath, { root: rootDir });

  if (path.extname(absolutePath) !== SVG_EXTENSION) {
    throw new AssetPathError(`Asset path must use the ${SVG_EXTENSION} extension`, {
      code: 'ERR_INVALID_SVG_EXTENSION',
      value: assetPath,
    });
  }

  return toWorkspaceRelative(absolutePath, { root: rootDir });
}

/**
 * Resolves a workspace-relative SVG asset path to its absolute file path.
 */
export function resolveAssetFile(assetPath, { root = WORKSPACE_ROOT } = {}) {
  const rootDir = path.resolve(assertNonEmptyString(root, 'Workspace root'));
  const normalizedPath = normalizeAssetPath(assetPath, { root: rootDir });

  return resolveWorkspacePath(normalizedPath, { root: rootDir });
}

/**
 * Validates that a value is a bare SVG file name without directory segments.
 */
export function assertSvgFilename(filename) {
  if (typeof filename !== 'string' || filename.trim().length === 0) {
    throw new AssetPathError('SVG filename must be a non-empty string', {
      code: 'ERR_INVALID_ASSET_NAME',
      value: filename,
    });
  }

  if (filename !== path.posix.basename(filename) || /[\\/]/.test(filename)) {
    throw new AssetPathError('SVG filename must not contain directory segments', {
      code: 'ERR_INVALID_ASSET_NAME',
      value: filename,
    });
  }

  if (path.posix.extname(filename) !== SVG_EXTENSION) {
    throw new AssetPathError(`SVG filename must use the ${SVG_EXTENSION} extension`, {
      code: 'ERR_INVALID_ASSET_NAME',
      value: filename,
    });
  }

  return filename;
}

function normalizeSvgExtension(extension) {
  if (extension !== SVG_EXTENSION) {
    throw new AssetPathError(`Extension must be "${SVG_EXTENSION}"`, {
      code: 'ERR_INVALID_SVG_EXTENSION',
      value: extension,
    });
  }

  return extension;
}

/**
 * Builds a themed filename such as `profile-card-1-dark.svg`.
 */
export function buildThemedAssetName(stem, theme, { extension = SVG_EXTENSION } = {}) {
  const normalizedStem = assertSlug(stem, 'Asset stem');
  const normalizedTheme = normalizeThemeName(theme);
  const normalizedExtension = normalizeSvgExtension(extension);

  return `${normalizedStem}-${normalizedTheme}${normalizedExtension}`;
}

/**
 * Builds a filename for either a static asset (`default`) or a themed asset.
 */
export function buildAssetFilename(stem, variant = STATIC_VARIANT, { extension = SVG_EXTENSION } = {}) {
  const normalizedStem = assertSlug(stem, 'Asset stem');
  const normalizedVariant = normalizeVariantName(variant);
  const normalizedExtension = normalizeSvgExtension(extension);

  if (normalizedVariant === STATIC_VARIANT) {
    return `${normalizedStem}${normalizedExtension}`;
  }

  return buildThemedAssetName(normalizedStem, normalizedVariant, {
    extension: normalizedExtension,
  });
}

/**
 * Splits an SVG filename into its stem and variant using the manifest's theme names.
 * Filenames without a known theme suffix are treated as static (`default`) assets.
 */
export function parseAssetFilename(filename, { themes = [] } = {}) {
  const svgFilename = assertSvgFilename(filename);

  if (!Array.isArray(themes)) {
    throw new AssetPathError('Theme list must be an array', {
      code: 'ERR_INVALID_THEME_LIST',
      value: themes,
    });
  }

  const knownThemes = [...new Set(themes.map((theme) => normalizeThemeName(theme)))].sort(
    (left, right) => right.length - left.length,
  );
  const stemWithMaybeTheme = svgFilename.slice(0, -SVG_EXTENSION.length);

  for (const theme of knownThemes) {
    const suffix = `-${theme}`;

    if (stemWithMaybeTheme.endsWith(suffix)) {
      const stem = stemWithMaybeTheme.slice(0, -suffix.length);

      if (!isValidSlug(stem)) {
        throw new AssetPathError(`Invalid asset stem "${stem}" in "${svgFilename}"`, {
          code: 'ERR_INVALID_ASSET_NAME',
          value: filename,
        });
      }

      return Object.freeze({
        filename: svgFilename,
        stem,
        theme,
        variant: theme,
        themed: true,
        extension: SVG_EXTENSION,
      });
    }
  }

  if (!isValidSlug(stemWithMaybeTheme)) {
    throw new AssetPathError(`Invalid static asset stem "${stemWithMaybeTheme}" in "${svgFilename}"`, {
      code: 'ERR_INVALID_ASSET_NAME',
      value: filename,
    });
  }

  return Object.freeze({
    filename: svgFilename,
    stem: stemWithMaybeTheme,
    theme: null,
    variant: STATIC_VARIANT,
    themed: false,
    extension: SVG_EXTENSION,
  });
}
