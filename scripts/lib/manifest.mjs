import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  AssetPathError,
  STATIC_VARIANT,
  WORKSPACE_PATHS,
  WORKSPACE_ROOT,
  isValidSlug,
  normalizeAssetPath,
  parseAssetFilename,
  resolveWorkspacePath,
} from './paths.mjs';
import { readSvgMetadata } from './svg.mjs';

export const MANIFEST_SCHEMA_VERSION = 1;
export const ASSET_KINDS = Object.freeze(['hero', 'card', 'contact']);

const README_WIDTH_PATTERN = /^\d+(?:\.\d+)?(?:%|px)?$/;

export class ManifestError extends Error {
  constructor(message, { code = 'ERR_MANIFEST', cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = 'ManifestError';
    this.code = code;
  }
}

export class ManifestValidationError extends Error {
  constructor(issues, message = `Invalid profile manifest: ${issues.length} issue(s)`) {
    super(message);
    this.name = 'ManifestValidationError';
    this.code = 'ERR_MANIFEST_VALIDATION';
    this.issues = issues;
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isHttpUrl(value) {
  if (!isNonEmptyString(value)) {
    return false;
  }

  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeHtmlAttribute(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function attributeValuePattern(attributeName, expectedValue) {
  return new RegExp(
    `(?<![\\w-])${escapeRegExp(attributeName)}\\s*=\\s*(["'])${escapeRegExp(expectedValue)}\\1`,
  );
}

function findImgTagWithAlt(readmeText, alt) {
  const pattern = attributeValuePattern('alt', escapeHtmlAttribute(alt));

  for (const match of readmeText.matchAll(/<img\b[^>]*>/g)) {
    if (pattern.test(match[0])) {
      return match[0];
    }
  }

  return null;
}

function hasSvgReference(readmeText, assetPath) {
  const pattern = new RegExp(
    `(?<![\\w-])(?:src|srcset)\\s*=\\s*(["'])\\./${escapeRegExp(assetPath)}\\1`,
  );

  return pattern.test(readmeText);
}

/**
 * Reads and parses the manifest JSON without validating its contents.
 */
export function readManifest({ manifestPath = WORKSPACE_PATHS.manifest } = {}) {
  let rawText;

  try {
    rawText = readFileSync(manifestPath, 'utf8');
  } catch (error) {
    throw new ManifestError(`Unable to read manifest at ${manifestPath}: ${error.message}`, {
      code: 'ERR_MANIFEST_READ',
      cause: error,
    });
  }

  let parsed;

  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    throw new ManifestError(`Unable to parse manifest at ${manifestPath}: ${error.message}`, {
      code: 'ERR_MANIFEST_PARSE',
      cause: error,
    });
  }

  if (!isPlainObject(parsed)) {
    throw new ManifestError(`Manifest at ${manifestPath} must contain a JSON object`, {
      code: 'ERR_MANIFEST_PARSE',
    });
  }

  return parsed;
}

/**
 * Validates manifest structure plus, optionally, synchronized SVG files and README references.
 */
