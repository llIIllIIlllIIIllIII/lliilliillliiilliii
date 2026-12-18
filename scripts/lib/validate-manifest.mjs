import path from 'node:path';
import { createIssue } from './errors.mjs';
import { parseAssetFilename } from './paths.mjs';

/**
 * Themes that every card asset must pair so dark/light readers always get a matching card.
 */
export const REQUIRED_THEME_PAIRS = Object.freeze(['dark', 'light']);

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function themeNamesFromManifest(manifest) {
  if (!isPlainObject(manifest) || !Array.isArray(manifest.themes)) {
    return [];
  }

  return manifest.themes
    .filter((theme) => isPlainObject(theme) && isNonEmptyString(theme.name))
    .map((theme) => theme.name);
}

function assetFieldFor(asset, index) {
  const idSuffix = isNonEmptyString(asset?.id) ? ` (${asset.id})` : '';

  return `assets[${index}]${idSuffix}`;
}

/**
 * Validates dark/light theme declarations and card variant pairing.
 *
 * - Manifest themes must declare both `dark` and `light`.
 * - Each card must provide a variant for every declared theme.
 * - Card variants must share one filename stem and map to their own theme suffix.
 *
 * Returns a structured issue list; it never throws for malformed manifests.
 */
export function validateThemePairing(manifest, { themeNames } = {}) {
  const issues = [];

  if (!isPlainObject(manifest)) {
    return issues;
  }

  const declaredThemes = Array.isArray(themeNames)
    ? [...new Set(themeNames.filter(isNonEmptyString))]
    : [...new Set(themeNamesFromManifest(manifest))];
  const themeSet = new Set(declaredThemes);

  for (const requiredTheme of REQUIRED_THEME_PAIRS) {
    if (!themeSet.has(requiredTheme)) {
      issues.push(
        createIssue(
          'ERR_THEME_PAIR_INCOMPLETE',
          'themes',
          `Manifest themes must declare the "${requiredTheme}" theme to pair dark/light card variants`,
          { missingTheme: requiredTheme },
        ),
      );
    }
  }

  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];

  assets.forEach((asset, index) => {
    if (!isPlainObject(asset) || asset.kind !== 'card') {
      return;
    }

    const assetField = assetFieldFor(asset, index);
    const variants = isPlainObject(asset.variants) ? asset.variants : {};
    const variantNames = Object.keys(variants);
    const requiredThemes = REQUIRED_THEME_PAIRS.filter((themeName) => themeSet.has(themeName));
    const missingRequired = requiredThemes.filter((themeName) => !variantNames.includes(themeName));

    if (missingRequired.length > 0) {
      issues.push(
        createIssue(
          'ERR_THEME_PAIR_INCOMPLETE',
          `${assetField}.variants`,
          `Card must provide paired dark/light variants; missing: ${missingRequired
            .map((themeName) => `"${themeName}"`)
            .join(', ')}`,
          { missingVariants: missingRequired },
        ),
      );
    }

    const parsedByTheme = new Map();

    for (const variantName of variantNames) {
      const variant = variants[variantName];

      if (!isPlainObject(variant) || !isNonEmptyString(variant.path)) {
        continue;
      }

      const filename = path.posix.basename(variant.path.replace(/\\/g, '/'));

      try {
        const parsed = parseAssetFilename(filename, { themes: declaredThemes });

        if (parsed.themed) {
          parsedByTheme.set(variantName, parsed);
        }
      } catch {
        // Invalid filenames are already reported by validateManifest().
      }
    }

    const stems = new Map();

    for (const [variantName, parsed] of parsedByTheme) {
      if (!stems.has(parsed.stem)) {
        stems.set(parsed.stem, []);
      }

      stems.get(parsed.stem).push(variantName);
    }

    if (stems.size > 1) {
      const detail = [...stems.entries()]
        .map(([stem, names]) => `"${stem}" (${names.join(', ')})`)
        .join(' vs ');

      issues.push(
        createIssue(
          'ERR_THEME_PAIR_MISMATCH',
          `${assetField}.variants`,
          `Theme variants must share the same filename stem; found ${detail}`,
          { stems: [...stems.keys()] },
        ),
      );
    }
  });

  return issues;
}

/**
 * Summarizes the dark/light pair state of every card asset for reports and CLI output.
 */
export function summarizeThemePairs(manifest) {
  if (!isPlainObject(manifest) || !Array.isArray(manifest.assets)) {
    return [];
  }

  return manifest.assets
    .filter((asset) => isPlainObject(asset) && asset.kind === 'card')
    .map((asset, index) => {
      const variants = isPlainObject(asset.variants) ? asset.variants : {};
      const paths = {};

      for (const themeName of REQUIRED_THEME_PAIRS) {
        const variant = variants[themeName];
        paths[themeName] =
          isPlainObject(variant) && typeof variant.path === 'string' ? variant.path : null;
      }

      return {
        id: isNonEmptyString(asset.id) ? asset.id : `card-${index + 1}`,
        order: Number.isInteger(asset.order) ? asset.order : null,
        variants: paths,
        complete: REQUIRED_THEME_PAIRS.every((themeName) => paths[themeName] !== null),
      };
    });
}
