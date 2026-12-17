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
import { validateReadmeReferences } from './validate-readme.mjs';
import { validateThemePairing } from './validate-manifest.mjs';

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
export function validateManifest(
  manifest,
  { root = WORKSPACE_ROOT, checkFiles = true, checkReadme = true } = {},
) {
  const issues = [];
  const issue = (field, message, code = 'ERR_INVALID_MANIFEST') => {
    issues.push({ code, field, message });
  };

  if (!isPlainObject(manifest)) {
    issue('manifest', 'Manifest root must be a JSON object', 'ERR_INVALID_MANIFEST');
    return issues;
  }

  if (!isNonEmptyString(manifest.name)) {
    issue('name', 'Manifest name must be a non-empty string', 'ERR_INVALID_MANIFEST');
  }

  const rootDir = path.resolve(root);

  if (manifest.schemaVersion !== MANIFEST_SCHEMA_VERSION) {
    issue(
      'schemaVersion',
      `schemaVersion must be ${MANIFEST_SCHEMA_VERSION}`,
      'ERR_UNSUPPORTED_SCHEMA_VERSION',
    );
  }

  let readmeAbsolutePath = null;

  if (!isNonEmptyString(manifest.readme)) {
    issue('readme', 'readme must be a non-empty workspace-relative path', 'ERR_INVALID_README');
  } else {
    try {
      readmeAbsolutePath = resolveWorkspacePath(manifest.readme, { root: rootDir });
    } catch (error) {
      if (error instanceof AssetPathError) {
        issue('readme', error.message, error.code);
      } else {
        throw error;
      }
    }
  }

  let readmeText = null;

  if (checkReadme && readmeAbsolutePath) {
    if (!existsSync(readmeAbsolutePath)) {
      issue('readme', `README file does not exist: ${manifest.readme}`, 'ERR_README_MISSING');
    } else {
      try {
        readmeText = readFileSync(readmeAbsolutePath, 'utf8');
      } catch (error) {
        issue(
          'readme',
          `Unable to read README file ${manifest.readme}: ${error.message}`,
          'ERR_README_READ',
        );
      }
    }
  }

  const themeNames = [];
  const mediaByTheme = new Map();

  if (!Array.isArray(manifest.themes) || manifest.themes.length === 0) {
    issue('themes', 'Manifest must declare at least one theme', 'ERR_INVALID_THEME');
  } else {
    manifest.themes.forEach((theme, index) => {
      const field = `themes[${index}]`;

      if (!isPlainObject(theme)) {
        issue(field, 'Theme entry must be an object', 'ERR_INVALID_THEME');
        return;
      }

      const nameValid =
        typeof theme.name === 'string' && isValidSlug(theme.name) && theme.name !== STATIC_VARIANT;

      if (!nameValid) {
        issue(
          `${field}.name`,
          `Theme name must be a lowercase slug other than "${STATIC_VARIANT}"`,
          'ERR_INVALID_THEME',
        );
      } else if (themeNames.includes(theme.name)) {
        issue(`${field}.name`, `Duplicate theme name "${theme.name}"`, 'ERR_DUPLICATE_THEME');
      } else {
        themeNames.push(theme.name);
      }

      if (!isNonEmptyString(theme.media)) {
        issue(`${field}.media`, 'Theme media query must be a non-empty string', 'ERR_INVALID_THEME');
      } else if (nameValid && !mediaByTheme.has(theme.name)) {
        mediaByTheme.set(theme.name, theme.media);
      }
    });
  }

  if (!isNonEmptyString(manifest.defaultTheme)) {
    issue('defaultTheme', 'defaultTheme must name one of the declared themes', 'ERR_INVALID_THEME');
  } else if (!themeNames.includes(manifest.defaultTheme)) {
    issue(
      'defaultTheme',
      `defaultTheme "${manifest.defaultTheme}" is not declared in themes`,
      'ERR_UNKNOWN_THEME',
    );
  }

  const manifestAssetPaths = new Set();
  const readmeExpectations = [];
  const assets = manifest.assets;

  if (!Array.isArray(assets) || assets.length === 0) {
    issue('assets', 'Manifest must declare at least one asset', 'ERR_INVALID_ASSET');
  } else {
    const seenIds = new Set();
    const seenCardOrders = new Map();
    const counts = new Map(ASSET_KINDS.map((kind) => [kind, 0]));

    assets.forEach((asset, index) => {
      const field = `assets[${index}]`;

      if (!isPlainObject(asset)) {
        issue(field, 'Asset entry must be an object', 'ERR_INVALID_ASSET');
        return;
      }

      const idValid = typeof asset.id === 'string' && isValidSlug(asset.id);
      const assetField = idValid ? `${field} (${asset.id})` : field;

      if (!idValid) {
        issue(`${assetField}.id`, 'Asset id must be a lowercase slug', 'ERR_INVALID_ASSET');
      } else if (seenIds.has(asset.id)) {
        issue(`${assetField}.id`, `Duplicate asset id "${asset.id}"`, 'ERR_DUPLICATE_ASSET_ID');
      } else {
        seenIds.add(asset.id);
      }

      const kindValid = ASSET_KINDS.includes(asset.kind);

      if (!kindValid) {
        issue(
          `${assetField}.kind`,
          `Asset kind must be one of: ${ASSET_KINDS.join(', ')}`,
          'ERR_INVALID_ASSET',
        );
      } else {
        counts.set(asset.kind, counts.get(asset.kind) + 1);
      }

      if (!isNonEmptyString(asset.title)) {
        issue(`${assetField}.title`, 'Asset title must be a non-empty string', 'ERR_INVALID_ASSET');
      }

      if (!isNonEmptyString(asset.ariaLabel)) {
        issue(
          `${assetField}.ariaLabel`,
          'Asset ariaLabel must be a non-empty string',
          'ERR_INVALID_ASSET',
        );
      }

      if (asset.kind === 'card') {
        if (!isNonEmptyString(asset.tagline)) {
          issue(
            `${assetField}.tagline`,
            'Card assets must include a non-empty tagline',
            'ERR_INVALID_ASSET',
          );
        }

        if (!Number.isInteger(asset.order) || asset.order < 1) {
          issue(
            `${assetField}.order`,
            'Card order must be a positive integer',
            'ERR_INVALID_ASSET',
          );
        } else if (seenCardOrders.has(asset.order)) {
          issue(
            `${assetField}.order`,
            `Duplicate card order ${asset.order} (already used by "${seenCardOrders.get(asset.order)}")`,
            'ERR_DUPLICATE_CARD_ORDER',
          );
        } else {
          seenCardOrders.set(asset.order, idValid ? asset.id : field);
        }
      }

      const variants = asset.variants;
      const isStaticAsset = asset.kind === 'hero' || asset.kind === 'contact';

      if (!isPlainObject(variants) || Object.keys(variants).length === 0) {
        issue(
          `${assetField}.variants`,
          'Asset must declare at least one variant',
          'ERR_INVALID_VARIANT',
        );
      } else {
        const variantEntries = Object.entries(variants);
        const variantNames = variantEntries.map(([variantName]) => variantName);

        if (isStaticAsset) {
          for (const variantName of variantNames) {
            if (variantName !== STATIC_VARIANT) {
              issue(
                `${assetField}.variants.${variantName}`,
                `Static ${asset.kind} assets only support the "${STATIC_VARIANT}" variant`,
                'ERR_UNKNOWN_VARIANT',
              );
            }
          }

          if (!variantNames.includes(STATIC_VARIANT)) {
            issue(
              `${assetField}.variants`,
              `Static ${asset.kind} assets must declare the "${STATIC_VARIANT}" variant`,
              'ERR_MISSING_VARIANT',
            );
          }
        } else if (asset.kind === 'card') {
          for (const variantName of variantNames) {
            if (variantName === STATIC_VARIANT || !themeNames.includes(variantName)) {
              issue(
                `${assetField}.variants.${variantName}`,
                `Variant "${variantName}" does not match any declared theme`,
                'ERR_UNKNOWN_VARIANT',
              );
            }
          }

          for (const themeName of themeNames) {
            if (!variantNames.includes(themeName)) {
              issue(
                `${assetField}.variants`,
                `Missing "${themeName}" variant required by themes`,
                'ERR_MISSING_VARIANT',
              );
            }
          }
        }

        let cardStem = null;
        let cardStemVariant = null;

        for (const [variantName, variant] of variantEntries) {
          const variantField = `${assetField}.variants.${variantName}`;

          if (!isPlainObject(variant)) {
            issue(variantField, 'Variant must be an object', 'ERR_INVALID_VARIANT');
            continue;
          }

          let normalizedPath = null;

          if (!isNonEmptyString(variant.path)) {
            issue(
              `${variantField}.path`,
              'Variant path must be a non-empty workspace-relative path',
              'ERR_INVALID_ASSET_PATH',
            );
          } else {
            try {
              normalizedPath = normalizeAssetPath(variant.path, { root: rootDir });

              if (variant.path !== normalizedPath) {
                issue(
                  `${variantField}.path`,
                  `Path must be canonical workspace-relative POSIX (expected "${normalizedPath}")`,
                  'ERR_ASSET_PATH',
                );
              }
            } catch (error) {
              if (error instanceof AssetPathError) {
                issue(`${variantField}.path`, error.message, error.code);
              } else {
                throw error;
              }
            }
          }

          const widthValid = Number.isInteger(variant.width) && variant.width > 0;
          const heightValid = Number.isInteger(variant.height) && variant.height > 0;

          if (!widthValid) {
            issue(
              `${variantField}.width`,
              'Variant width must be a positive integer',
              'ERR_INVALID_DIMENSION',
            );
          }

          if (!heightValid) {
            issue(
              `${variantField}.height`,
              'Variant height must be a positive integer',
              'ERR_INVALID_DIMENSION',
            );
          }

          if (normalizedPath) {
            const filename = path.posix.basename(normalizedPath);

            try {
              const parsed = parseAssetFilename(filename, { themes: themeNames });

              if (isStaticAsset && parsed.themed) {
                issue(
                  `${variantField}.path`,
                  `Static ${asset.kind} filenames must not include a theme suffix`,
                  'ERR_ASSET_NAME',
                );
              } else if (asset.kind === 'card') {
                if (!parsed.themed) {
                  issue(
                    `${variantField}.path`,
                    `Card variant filename must end with "-${variantName}.svg"`,
                    'ERR_ASSET_NAME',
                  );
                } else {
                  if (parsed.theme !== variantName) {
                    issue(
                      `${variantField}.path`,
                      `Filename theme "${parsed.theme}" does not match variant "${variantName}"`,
                      'ERR_THEME_MISMATCH',
                    );
                  }

                  if (cardStem === null) {
                    cardStem = parsed.stem;
                    cardStemVariant = variantName;
                  } else if (cardStem !== parsed.stem) {
                    issue(
                      `${variantField}.path`,
                      `Theme variants must share the same stem ("${cardStem}" from "${cardStemVariant}", got "${parsed.stem}")`,
                      'ERR_THEME_PAIR_MISMATCH',
                    );
                  }
                }
              }
            } catch (error) {
              if (error instanceof AssetPathError) {
                issue(`${variantField}.path`, error.message, error.code);
              } else {
                throw error;
              }
            }

            if (manifestAssetPaths.has(normalizedPath)) {
              issue(
                `${variantField}.path`,
                `Duplicate asset path "${normalizedPath}"`,
                'ERR_DUPLICATE_ASSET_PATH',
              );
            } else {
              manifestAssetPaths.add(normalizedPath);
            }

            if (checkFiles) {
              const absolutePath = resolveWorkspacePath(normalizedPath, { root: rootDir });

              if (!existsSync(absolutePath)) {
                issue(
                  `${variantField}.path`,
                  `Asset file does not exist: ${normalizedPath}`,
                  'ERR_ASSET_MISSING',
                );
              } else {
                try {
                  const metadata = readSvgMetadata(absolutePath);

                  if (widthValid && metadata.width !== variant.width) {
                    issue(
                      `${variantField}.width`,
                      `Manifest width ${variant.width} does not match SVG width ${metadata.width} in ${normalizedPath}`,
                      'ERR_SVG_MISMATCH',
                    );
                  }

                  if (heightValid && metadata.height !== variant.height) {
                    issue(
                      `${variantField}.height`,
                      `Manifest height ${variant.height} does not match SVG height ${metadata.height} in ${normalizedPath}`,
                      'ERR_SVG_MISMATCH',
                    );
                  }

                  if (widthValid && heightValid) {
                    const [minX, minY, viewBoxWidth, viewBoxHeight] = metadata.viewBoxValues;

                    if (
                      minX !== 0 ||
                      minY !== 0 ||
                      viewBoxWidth !== variant.width ||
                      viewBoxHeight !== variant.height
                    ) {
                      issue(
                        `${variantField}.viewBox`,
                        `SVG viewBox "${metadata.viewBox}" does not match declared ${variant.width}x${variant.height}`,
                        'ERR_SVG_MISMATCH',
                      );
                    }
                  }

                  if (
                    isNonEmptyString(asset.ariaLabel) &&
                    metadata.ariaLabel !== asset.ariaLabel
                  ) {
                    issue(
                      `${assetField}.ariaLabel`,
                      `Manifest aria-label "${asset.ariaLabel}" does not match SVG aria-label "${metadata.ariaLabel ?? ''}" in ${normalizedPath}`,
                      'ERR_SVG_MISMATCH',
                    );
                  }
                } catch (error) {
                  issue(
                    `${variantField}.path`,
                    `Unable to inspect SVG "${normalizedPath}": ${error.message}`,
                    'ERR_SVG_READ',
                  );
                }
              }
            }
          }
        }
      }

      let readmeBinding = null;

      if (!isPlainObject(asset.readme)) {
        issue(
          `${assetField}.readme`,
          'Asset must declare README binding metadata',
          'ERR_INVALID_README_BINDING',
        );
      } else {
        readmeBinding = asset.readme;

        if (!isNonEmptyString(readmeBinding.anchor) || !isHttpUrl(readmeBinding.anchor)) {
          issue(
            `${assetField}.readme.anchor`,
            'README anchor must be an absolute http(s) URL',
            'ERR_INVALID_README_BINDING',
          );
        }

        if (!isNonEmptyString(readmeBinding.alt)) {
          issue(
            `${assetField}.readme.alt`,
            'README alt text must be a non-empty string',
            'ERR_INVALID_README_BINDING',
          );
        }

        if (
          typeof readmeBinding.width !== 'string' ||
          !README_WIDTH_PATTERN.test(readmeBinding.width) ||
          Number.parseFloat(readmeBinding.width) <= 0
        ) {
          issue(
            `${assetField}.readme.width`,
            'README width must be a positive percentage or pixel length',
            'ERR_INVALID_README_BINDING',
          );
        }
      }

      if (isPlainObject(variants)) {
        readmeExpectations.push({
          field: assetField,
          kind: asset.kind,
          readme: readmeBinding,
          variants: Object.entries(variants)
            .filter(([, variant]) => isPlainObject(variant) && isNonEmptyString(variant.path))
            .map(([variantName, variant]) => ({ variantName, path: variant.path })),
        });
      }
    });

    if (counts.get('hero') !== 1) {
      issue(
        'assets',
        `Manifest must declare exactly one hero asset (found ${counts.get('hero')})`,
        'ERR_ASSET_COUNT',
      );
    }

    if (counts.get('contact') !== 1) {
      issue(
        'assets',
        `Manifest must declare exactly one contact asset (found ${counts.get('contact')})`,
        'ERR_ASSET_COUNT',
      );
    }

    if (counts.get('card') === 0) {
      issue(
        'assets',
        'Manifest must declare at least one card asset',
        'ERR_ASSET_COUNT',
      );
    }
  }

  if (readmeText !== null) {
    const referencedSvgPaths = new Set();

    for (const match of readmeText.matchAll(
      /(?<![\w-])(?:src|srcset)\s*=\s*(["'])\.\/([^"']+\.svg)\1/g,
    )) {
      referencedSvgPaths.add(match[2]);
    }

    for (const expectation of readmeExpectations) {
      const binding = expectation.readme;

      if (binding) {
        if (isNonEmptyString(binding.alt)) {
          const imgTag = findImgTagWithAlt(readmeText, binding.alt);

          if (!imgTag) {
            issue(
              `${expectation.field}.readme.alt`,
              `README.md is missing alt="${binding.alt}"`,
              'ERR_README_REFERENCE',
            );
          } else if (
            typeof binding.width === 'string' &&
            README_WIDTH_PATTERN.test(binding.width) &&
            Number.parseFloat(binding.width) > 0 &&
            !attributeValuePattern('width', binding.width).test(imgTag)
          ) {
            issue(
              `${expectation.field}.readme.width`,
              `README.md <img alt="${binding.alt}"> is missing width="${binding.width}"`,
              'ERR_README_REFERENCE',
            );
          }
        }

        if (isNonEmptyString(binding.anchor) && isHttpUrl(binding.anchor)) {
          const anchorPattern = attributeValuePattern('href', binding.anchor);

          if (!anchorPattern.test(readmeText)) {
            issue(
              `${expectation.field}.readme.anchor`,
              `README.md is missing href="${binding.anchor}"`,
              'ERR_README_REFERENCE',
            );
          }
        }
      }

      for (const variant of expectation.variants) {
        if (!hasSvgReference(readmeText, variant.path)) {
          issue(
            `${expectation.field}.variants.${variant.variantName}.path`,
            `README.md does not reference ./${variant.path}`,
            'ERR_README_REFERENCE',
          );
        }

        if (expectation.kind === 'card') {
          const media = mediaByTheme.get(variant.variantName);

          if (isNonEmptyString(media) && !attributeValuePattern('media', media).test(readmeText)) {
            issue(
              `${expectation.field}.variants.${variant.variantName}`,
              `README.md is missing media="${media}"`,
              'ERR_README_REFERENCE',
            );
          }
        }
      }
    }

    for (const referencedPath of referencedSvgPaths) {
      if (!manifestAssetPaths.has(referencedPath)) {
        issue(
          'readme',
          `README.md references ./${referencedPath}, which is not declared in the manifest`,
          'ERR_README_ORPHAN',
        );
      }
    }
  }

  return issues;
}

/**
 * Throws a ManifestValidationError when validation finds any issues.
 */
export function assertValidManifest(manifest, options = {}) {
  const issues = validateManifest(manifest, options);

  if (issues.length > 0) {
    throw new ManifestValidationError(issues);
  }

  return manifest;
}

/**
 * Reads, validates, and returns the checked-in profile manifest.
 */
export function loadManifest(options = {}) {
  const manifest = readManifest(options);
  assertValidManifest(manifest, options);

  return manifest;
}
