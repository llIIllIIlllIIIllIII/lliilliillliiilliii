import { createIssue } from './errors.mjs';

const README_WIDTH_PATTERN = /^\d+(?:\.\d+)?(?:%|px)?$/;
const TAG_PATTERN = /<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/g;
const ATTRIBUTE_PATTERN =
  /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
const URL_SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

const NAMED_ENTITIES = Object.freeze({
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
});

/**
 * Decodes the small set of HTML entities that appear in README attributes.
 */
export function decodeHtmlEntities(value) {
  return String(value).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (entity, body) => {
    if (body.startsWith('#')) {
      const codePoint =
        body[1] === 'x' || body[1] === 'X'
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10);

      return Number.isInteger(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : entity;
    }

    return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
  });
}

function buildLineIndex(text) {
  const starts = [0];

  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\n') {
      starts.push(index + 1);
    }
  }

  return starts;
}

function locateOffset(offset, lineStarts) {
  let low = 0;
  let high = lineStarts.length - 1;

  while (low < high) {
    const middle = (low + high + 1) >> 1;

    if (lineStarts[middle] <= offset) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }

  return { line: low + 1, column: offset - lineStarts[low] + 1 };
}

function parseAttributes(attributeText) {
  const attributes = {};
  const source = attributeText.replace(/\/\s*$/, '');

  ATTRIBUTE_PATTERN.lastIndex = 0;

  let match;

  while ((match = ATTRIBUTE_PATTERN.exec(source)) !== null) {
    const name = match[1].toLowerCase();
    const rawValue = match[2] ?? match[3] ?? match[4] ?? '';

    if (!(name in attributes)) {
      attributes[name] = decodeHtmlEntities(rawValue);
    }
  }

  return attributes;
}

function maskRange(characters, start, end) {
  for (let index = start; index < end; index += 1) {
    if (characters[index] !== '\n' && characters[index] !== '\r') {
      characters[index] = ' ';
    }
  }
}

/**
 * Blanks out fenced code blocks, inline code spans, and HTML comments so documentation
 * examples such as `<picture>` are never mistaken for real README asset tags.
 * Character offsets are preserved so line/column coordinates remain accurate.
 */
function maskNonMarkup(text) {
  const characters = text.split('');
  const fencePattern = /^[ \t]*(```+|~~~+)[^\n]*$/gm;
  let fenceStart = null;
  let match;

  while ((match = fencePattern.exec(text)) !== null) {
    const lineEnd = text.indexOf('\n', match.index);
    const end = lineEnd === -1 ? text.length : lineEnd;

    if (fenceStart === null) {
      fenceStart = match.index;
      maskRange(characters, match.index, end);
    } else {
      maskRange(characters, fenceStart, end);
      fenceStart = null;
    }
  }

  if (fenceStart !== null) {
    maskRange(characters, fenceStart, text.length);
  }

  const withoutFences = characters.join('');
  const inlineCharacters = withoutFences.split('');
  const inlinePattern = /(`+)([\s\S]*?)\1/g;

  while ((match = inlinePattern.exec(withoutFences)) !== null) {
    maskRange(inlineCharacters, match.index, match.index + match[0].length);
  }

  const masked = inlineCharacters.join('');

  return masked.replace(/<!--[\s\S]*?-->/g, (comment) =>
    comment.replace(/[^\n\r]/g, ' '),
  );
}

function parseSrcsetCandidates(srcset) {
  return String(srcset)
    .split(',')
    .map((candidate) => candidate.trim())
    .filter((candidate) => candidate.length > 0)
    .map((candidate) => candidate.split(/\s+/)[0]);
}

/**
 * Resolves a README `src` / `srcset` URL to a workspace-relative SVG path.
 * Returns `null` for non-SVG or remote URLs.
 */
export function resolveSvgReference(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return null;
  }

  const trimmed = rawUrl.trim();

  if (trimmed.length === 0 || URL_SCHEME_PATTERN.test(trimmed) || trimmed.startsWith('//')) {
    return null;
  }

  const pathPart = trimmed.split(/[?#]/)[0];

  if (!/\.svg$/i.test(pathPart)) {
    return null;
  }

  if (pathPart.startsWith('/') || pathPart.includes('\\')) {
    return { path: null, canonical: false, raw: trimmed, reason: 'not-relative' };
  }

  const canonical = pathPart.startsWith('./');
  const relative = canonical ? pathPart.slice(2) : pathPart;

  if (relative.length === 0 || relative.split('/').some((segment) => segment === '..')) {
    return { path: null, canonical: false, raw: trimmed, reason: 'escape' };
  }

  return { path: relative, canonical, raw: trimmed };
}

/**
 * Parses `<img>`, `<source>`, `<picture>`, and `<a>` tags out of README markdown/HTML.
 * Every returned reference carries 1-based line/column coordinates and its enclosing picture id.
 */
export function parseReadmeReferences(readmeText, { file = 'README.md' } = {}) {
  if (typeof readmeText !== 'string') {
    throw new TypeError('README text must be a string');
  }

  const lineStarts = buildLineIndex(readmeText);
  const scanText = maskNonMarkup(readmeText);
  const references = [];
  const pictures = [];
  const anchors = [];
  const pictureStack = [];

  TAG_PATTERN.lastIndex = 0;

  let match;

  while ((match = TAG_PATTERN.exec(scanText)) !== null) {
    const [rawTag, closing, rawName, rawAttributes] = match;
    const tagName = rawName.toLowerCase();
    const position = locateOffset(match.index, lineStarts);

    if (tagName === 'picture') {
      if (closing) {
        pictureStack.pop();
      } else {
        const picture = {
          id: pictures.length,
          file,
          line: position.line,
          column: position.column,
          offset: match.index,
          sources: [],
          img: null,
        };

        pictures.push(picture);
        pictureStack.push(picture);
      }

      continue;
    }

    if (closing) {
      continue;
    }

    const attributes = parseAttributes(rawAttributes);
    const picture = pictureStack.length > 0 ? pictureStack[pictureStack.length - 1] : null;

    if (tagName === 'a') {
      if (typeof attributes.href === 'string' && attributes.href.trim().length > 0) {
        anchors.push({
          file,
          href: attributes.href,
          line: position.line,
          column: position.column,
          offset: match.index,
        });
      }

      continue;
    }

    if (tagName !== 'img' && tagName !== 'source') {
      continue;
    }

    const candidates = [];

    if (typeof attributes.src === 'string' && attributes.src.trim().length > 0) {
      candidates.push(attributes.src.trim());
    }

    if (typeof attributes.srcset === 'string' && attributes.srcset.trim().length > 0) {
      candidates.push(...parseSrcsetCandidates(attributes.srcset));
    }

    for (const candidate of candidates) {
      const resolved = resolveSvgReference(candidate);
      const reference = {
        tag: tagName,
        file,
        line: position.line,
        column: position.column,
        offset: match.index,
        rawTag,
        rawUrl: candidate,
        isSvg: resolved !== null,
        path: resolved ? resolved.path : null,
        canonical: resolved ? resolved.canonical : false,
        reason: resolved ? resolved.reason ?? null : null,
        media: typeof attributes.media === 'string' ? attributes.media : null,
        alt: typeof attributes.alt === 'string' ? attributes.alt : null,
        width: typeof attributes.width === 'string' ? attributes.width : null,
        pictureId: picture ? picture.id : null,
      };

      references.push(reference);

      if (picture) {
        if (tagName === 'source') {
          picture.sources.push(reference);
        } else if (picture.img === null) {
          picture.img = reference;
        }
      }
    }
  }

  return { file, references, pictures, anchors };
}

function locationOf(reference) {
  return { file: reference.file, line: reference.line, column: reference.column };
}

function collectRefsByPath(references) {
  const refsByPath = new Map();

  for (const reference of references) {
    if (!reference.path) {
      continue;
    }

    const list = refsByPath.get(reference.path) ?? [];
    list.push(reference);
    refsByPath.set(reference.path, list);
  }

  return refsByPath;
}

/**
 * Validates README asset references against manifest expectations.
 *
 * Checks performed:
 * - every `./*.svg` reference must be canonical and declared in the manifest (orphans reported with location);
 * - every non-ignored manifest variant must be referenced by README;
 * - README `alt`, `width`, and `href` bindings must match the manifest;
 * - card assets must render dark/light pairs inside a `<picture>` with matching `media`
 *   `<source>` elements and a fallback `<img>` pointing at the default theme;
 * - assets marked `readme.ignore: true` must not be referenced in README.
 */
export function validateReadmeReferences(
  readmeText,
  { file = 'README.md', expectations = [], themes = [], defaultTheme = null } = {},
) {
  const parsed = parseReadmeReferences(readmeText, { file });
  const { references, pictures, anchors } = parsed;
  const issues = [];
  const mediaByTheme = new Map();

  for (const theme of Array.isArray(themes) ? themes : []) {
    if (theme && typeof theme.name === 'string' && typeof theme.media === 'string') {
      mediaByTheme.set(theme.name, theme.media);
    }
  }

  const manifestPaths = new Set();

  for (const expectation of expectations) {
    for (const variant of expectation.variants ?? []) {
      if (typeof variant.path === 'string') {
        manifestPaths.add(variant.path);
      }
    }
  }

  const refsByPath = collectRefsByPath(references);
  const picturesById = new Map(pictures.map((picture) => [picture.id, picture]));

  for (const reference of references) {
    if (!reference.isSvg) {
      continue;
    }

    if (reference.path === null) {
      issues.push(
        createIssue(
          'ERR_README_REFERENCE',
          'readme',
          `README.md reference "${reference.rawUrl}" must be a workspace-relative ./ path`,
          locationOf(reference),
        ),
      );
    } else if (!reference.canonical) {
      issues.push(
        createIssue(
          'ERR_README_REFERENCE',
          'readme',
          `README.md reference "${reference.rawUrl}" must be written as "./${reference.path}"`,
          locationOf(reference),
        ),
      );
    }

    if (reference.path !== null && !manifestPaths.has(reference.path)) {
      issues.push(
        createIssue(
          'ERR_README_ORPHAN',
          'readme',
          `README.md references ./${reference.path}, which is not declared in the manifest`,
          locationOf(reference),
        ),
      );
    }
  }

  for (const expectation of expectations) {
    const field = expectation.field;
    const binding = expectation.readme;
    const ignored = binding?.ignore === true;
    const variants = Array.isArray(expectation.variants) ? expectation.variants : [];
    const variantPaths = new Set(variants.map((variant) => variant.path));
    const assetName = typeof expectation.id === 'string' && expectation.id.length > 0
      ? expectation.id
      : field;

    if (ignored) {
      for (const variant of variants) {
        for (const reference of refsByPath.get(variant.path) ?? []) {
          issues.push(
            createIssue(
              'ERR_README_IGNORED_REFERENCE',
              `${field}.variants.${variant.variantName}.path`,
              `README.md references ./${variant.path}, but asset "${assetName}" is marked readme.ignore`,
              locationOf(reference),
            ),
          );
        }
      }

      continue;
    }

    if (binding) {
      if (typeof binding.alt === 'string' && binding.alt.trim().length > 0) {
        const matchedImg =
          references.find((reference) => reference.tag === 'img' && reference.alt === binding.alt) ??
          null;

        if (!matchedImg) {
          issues.push(
            createIssue(
              'ERR_README_REFERENCE',
              `${field}.readme.alt`,
              `README.md is missing alt="${binding.alt}"`,
            ),
          );
        } else if (
          typeof binding.width === 'string' &&
          README_WIDTH_PATTERN.test(binding.width) &&
          matchedImg.width !== binding.width
        ) {
          issues.push(
            createIssue(
              'ERR_README_REFERENCE',
              `${field}.readme.width`,
              `README.md <img alt="${binding.alt}"> is missing width="${binding.width}"`,
              locationOf(matchedImg),
            ),
          );
        }
      }

      if (
        typeof binding.anchor === 'string' &&
        /^https?:\/\//i.test(binding.anchor) &&
        !anchors.some((anchor) => anchor.href === binding.anchor)
      ) {
        issues.push(
          createIssue(
            'ERR_README_REFERENCE',
            `${field}.readme.anchor`,
            `README.md is missing href="${binding.anchor}"`,
          ),
        );
      }
    }

    const themed = expectation.kind === 'card';

    for (const variant of variants) {
      const refs = refsByPath.get(variant.path) ?? [];

      if (refs.length === 0) {
        issues.push(
          createIssue(
            'ERR_README_REFERENCE',
            `${field}.variants.${variant.variantName}.path`,
            `README.md does not reference ./${variant.path}`,
          ),
        );

        continue;
      }

      if (!themed) {
        continue;
      }

      const media = mediaByTheme.get(variant.variantName);
      const sourceRefs = refs.filter((reference) => reference.tag === 'source');
      const matchingSources = sourceRefs.filter(
        (reference) => media === undefined || reference.media === media,
      );

      for (const reference of refs) {
        if (reference.pictureId === null) {
          issues.push(
            createIssue(
              'ERR_THEME_PAIR_INCOMPLETE',
              `${field}.variants.${variant.variantName}`,
              `README.md references ./${variant.path} outside a <picture> theme pair (expected <source media="${media}">)`,
              locationOf(reference),
            ),
          );
        }
      }

      if (sourceRefs.length > 0 && matchingSources.length === 0) {
        issues.push(
          createIssue(
            'ERR_README_REFERENCE',
            `${field}.variants.${variant.variantName}`,
            `README.md <source> for ./${variant.path} must declare media="${media}"`,
            locationOf(sourceRefs[0]),
          ),
        );
      }
    }

    if (!themed) {
      continue;
    }

    const cardPictureIds = new Set();

    for (const variant of variants) {
      for (const reference of refsByPath.get(variant.path) ?? []) {
        if (reference.pictureId !== null) {
          cardPictureIds.add(reference.pictureId);
        }
      }
    }

    for (const pictureId of cardPictureIds) {
      const picture = picturesById.get(pictureId);

      if (!picture) {
        continue;
      }

      const pictureLocation = { file, line: picture.line, column: picture.column };

      for (const source of picture.sources) {
        if (source.path && !variantPaths.has(source.path)) {
          issues.push(
            createIssue(
              'ERR_THEME_PAIR_INCOMPLETE',
              `${field}.variants`,
              `README.md <picture> mixes ./${source.path} with variants of "${assetName}"`,
              locationOf(source),
            ),
          );
        }
      }

      for (const theme of Array.isArray(themes) ? themes : []) {
        if (!theme || typeof theme.name !== 'string') {
          continue;
        }

        const variant = variants.find((entry) => entry.variantName === theme.name);

        if (!variant) {
          continue;
        }

        const hasSource = picture.sources.some(
          (source) => source.path === variant.path && source.media === theme.media,
        );

        if (!hasSource) {
          issues.push(
            createIssue(
              'ERR_THEME_PAIR_INCOMPLETE',
              `${field}.variants.${theme.name}`,
              `README.md <picture> is missing <source media="${theme.media}" srcset="./${variant.path}">`,
              pictureLocation,
            ),
          );
        }
      }

      if (!picture.img) {
        issues.push(
          createIssue(
            'ERR_THEME_PAIR_INCOMPLETE',
            `${field}.variants`,
            'README.md <picture> is missing a fallback <img> element',
            pictureLocation,
          ),
        );
      } else if (typeof defaultTheme === 'string' && defaultTheme.length > 0) {
        const fallbackVariant = variants.find((entry) => entry.variantName === defaultTheme);

        if (
          fallbackVariant &&
          picture.img.path &&
          picture.img.path !== fallbackVariant.path
        ) {
          issues.push(
            createIssue(
              'ERR_THEME_PAIR_INCOMPLETE',
              `${field}.variants.${defaultTheme}`,
              `README.md <picture> fallback <img> references ./${picture.img.path}, expected default theme ./${fallbackVariant.path}`,
              locationOf(picture.img),
            ),
          );
        }
      }
    }
  }

  return {
    file,
    issues,
    references,
    pictures,
    anchors,
    summary: {
      referenceCount: references.length,
      pictureCount: pictures.length,
      anchorCount: anchors.length,
      issueCount: issues.length,
    },
  };
}
