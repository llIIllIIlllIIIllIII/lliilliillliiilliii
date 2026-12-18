import { readFileSync } from 'node:fs';

export class SvgParseError extends Error {
  constructor(message, { code = 'ERR_INVALID_SVG', source } = {}) {
    super(message);
    this.name = 'SvgParseError';
    this.code = code;

    if (source !== undefined) {
      this.source = source;
    }
  }
}

const SVG_OPEN_TAG_PATTERN = /<svg\b([^>]*)>/i;
const ATTRIBUTE_PATTERN = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const LENGTH_PATTERN = /^(\d+(?:\.\d+)?)(?:px)?$/i;
const NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

const NAMED_ENTITIES = Object.freeze({
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  nbsp: '\u00a0',
  quot: '"',
});

function decodeCodePoint(codePoint, fallback) {
  return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
    ? String.fromCodePoint(codePoint)
    : fallback;
}

function decodeXmlEntities(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, body) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      return decodeCodePoint(Number.parseInt(body.slice(2), 16), entity);
    }

    if (body.startsWith('#')) {
      return decodeCodePoint(Number.parseInt(body.slice(1), 10), entity);
    }

    return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
  });
}

function parseSvgAttributes(svgText, source) {
  if (typeof svgText !== 'string' || svgText.trim().length === 0) {
    throw new SvgParseError('SVG source must be a non-empty string', {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  const openTag = SVG_OPEN_TAG_PATTERN.exec(svgText);

  if (!openTag) {
    throw new SvgParseError('SVG source must start with an <svg> element', {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  const leadingText = svgText
    .slice(0, openTag.index)
    .replace(
      /^(?:\s+|<\?xml[\s\S]*?\?>\s*|<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*/i,
      '',
    );

  if (leadingText.trim().length > 0) {
    throw new SvgParseError('SVG must not contain content before the root <svg> element', {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  const attributes = Object.create(null);

  for (const match of openTag[1].matchAll(ATTRIBUTE_PATTERN)) {
    const rawValue = match[2] ?? match[3] ?? '';
    attributes[match[1]] = decodeXmlEntities(rawValue);
  }

  return attributes;
}

/**
 * Parses attributes on the root `<svg>` opening tag with XML entity decoding.
 */
export function parseSvgRootAttributes(svgText, { source } = {}) {
  return parseSvgAttributes(svgText, source);
}

function parseLength(rawValue, name, source) {
  if (typeof rawValue !== 'string' || rawValue.trim().length === 0) {
    throw new SvgParseError(`SVG is missing a numeric ${name} attribute`, {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  const match = LENGTH_PATTERN.exec(rawValue.trim());
  const value = match ? Number(match[1]) : Number.NaN;

  if (!Number.isFinite(value) || value <= 0) {
    throw new SvgParseError(`SVG ${name} must be a positive pixel length, received "${rawValue}"`, {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  return value;
}

function parseViewBox(rawValue, source) {
  if (typeof rawValue !== 'string' || rawValue.trim().length === 0) {
    throw new SvgParseError('SVG is missing a viewBox attribute', {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  const parts = rawValue.trim().split(/[\s,]+/);

  if (parts.length !== 4 || parts.some((part) => !NUMBER_PATTERN.test(part))) {
    throw new SvgParseError(`SVG viewBox must contain four numbers, received "${rawValue}"`, {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  const values = parts.map(Number);

  if (!Number.isFinite(values[2]) || !Number.isFinite(values[3]) || values[2] <= 0 || values[3] <= 0) {
    throw new SvgParseError('SVG viewBox width and height must be positive numbers', {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  return Object.freeze(values);
}

/**
 * Extracts root-level metadata from an SVG document without external dependencies.
 */
export function parseSvgMetadata(svgText, { source } = {}) {
  const attributes = parseSvgAttributes(svgText, source);
  const width = parseLength(attributes.width, 'width', source);
  const height = parseLength(attributes.height, 'height', source);
  const rawViewBox = attributes.viewBox;

  if (typeof rawViewBox !== 'string' || rawViewBox.trim().length === 0) {
    throw new SvgParseError('SVG is missing a viewBox attribute', {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  return Object.freeze({
    width,
    height,
    viewBox: rawViewBox.trim(),
    viewBoxValues: parseViewBox(rawViewBox, source),
    role: attributes.role ?? null,
    ariaLabel: attributes['aria-label'] ?? null,
  });
}

const SVG_DOCUMENT_CLOSING_PATTERN = /<\/svg>\s*$/i;
const TAG_PATTERN = /<(\/?)([A-Za-z_][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
const ID_TAG_PATTERN = /<([A-Za-z_][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
const ID_ATTRIBUTE_PATTERN = /(?:^|\s)id\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

function stripNonElementMarkup(svgText) {
  return svgText
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '');
}

/**
 * Finds element ids that appear more than once in an SVG document.
 * Returns entries in first-seen order so validation output stays deterministic.
 */
export function findDuplicateSvgIds(svgText) {
  if (typeof svgText !== 'string' || svgText.trim().length === 0) {
    return Object.freeze([]);
  }

  const markup = stripNonElementMarkup(svgText);
  const occurrences = new Map();

  for (const tagMatch of markup.matchAll(ID_TAG_PATTERN)) {
    const elementName = tagMatch[1];
    const rawAttributes = tagMatch[2];

    for (const attributeMatch of rawAttributes.matchAll(ID_ATTRIBUTE_PATTERN)) {
      const id = decodeXmlEntities(attributeMatch[1] ?? attributeMatch[2] ?? '').trim();

      if (id.length === 0) {
        continue;
      }

      const entry = occurrences.get(id) ?? { id, count: 0, elements: [] };
      entry.count += 1;
      entry.elements.push(elementName);
      occurrences.set(id, entry);
    }
  }

  return Object.freeze(
    [...occurrences.values()]
      .filter((entry) => entry.count > 1)
      .map((entry) => Object.freeze({ ...entry, elements: Object.freeze(entry.elements) })),
  );
}

function assertBalancedSvgMarkup(svgText, source) {
  const markup = stripNonElementMarkup(svgText);
  const stack = [];
  let cursor = 0;
  let rootCount = 0;

  TAG_PATTERN.lastIndex = 0;

  for (let match = TAG_PATTERN.exec(markup); match !== null; match = TAG_PATTERN.exec(markup)) {
    const precedingText = markup.slice(cursor, match.index);

    if (precedingText.includes('<')) {
      throw new SvgParseError('SVG contains malformed markup before a tag', {
        code: 'ERR_INVALID_SVG',
        source,
      });
    }

    if (stack.length === 0 && precedingText.trim().length > 0) {
      throw new SvgParseError('SVG must not contain text outside the root element', {
        code: 'ERR_INVALID_SVG',
        source,
      });
    }

    cursor = TAG_PATTERN.lastIndex;

    const isClosing = match[1] === '/';
    const name = match[2];
    const rawAttributes = match[3];

    if (isClosing) {
      if (rawAttributes.trim().length > 0) {
        throw new SvgParseError(`Closing tag </${name}> must not contain attributes`, {
          code: 'ERR_INVALID_SVG',
          source,
        });
      }

      const openName = stack.pop();

      if (openName !== name) {
        const expected = openName ? ` (expected </${openName}>)` : '';
        throw new SvgParseError(`Mismatched closing tag </${name}>${expected}`, {
          code: 'ERR_INVALID_SVG',
          source,
        });
      }
    } else {
      if (stack.length === 0) {
        rootCount += 1;

        if (rootCount > 1) {
          throw new SvgParseError('SVG must contain exactly one root element', {
            code: 'ERR_INVALID_SVG',
            source,
          });
        }
      }

      if (!rawAttributes.trimEnd().endsWith('/')) {
        stack.push(name);
      }
    }
  }

  const trailingText = markup.slice(cursor);

  if (trailingText.includes('<')) {
    throw new SvgParseError('SVG contains an unterminated tag', {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  if (trailingText.trim().length > 0 && stack.length === 0) {
    throw new SvgParseError('SVG must not contain text outside the root element', {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  if (stack.length > 0) {
    throw new SvgParseError(`SVG has an unclosed <${stack[stack.length - 1]}> element`, {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  if (rootCount === 0) {
    throw new SvgParseError('SVG must contain a root element', {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }
}

/**
 * Exposes SVG tag-balance validation so higher-level validators can report structured issues.
 */
export function assertSvgMarkupBalanced(svgText, { source } = {}) {
  assertBalancedSvgMarkup(svgText, source);
}

/**
 * Validates a complete SVG document: well-formed tag structure, root metadata,
 * and optional expectations for dimensions, `viewBox`, `role`, and `aria-label`.
 */
export function validateSvgDocument(
  svgText,
  { source, width, height, viewBox, role, ariaLabel } = {},
) {
  const metadata = parseSvgMetadata(svgText, { source });

  if (typeof svgText === 'string' && !SVG_DOCUMENT_CLOSING_PATTERN.test(svgText)) {
    throw new SvgParseError('SVG document must end with a closing </svg> tag', {
      code: 'ERR_INVALID_SVG',
      source,
    });
  }

  assertBalancedSvgMarkup(svgText, source);

  const duplicates = findDuplicateSvgIds(svgText);

  if (duplicates.length > 0) {
    const detail = duplicates
      .map((entry) => `"${entry.id}" (${entry.elements.join(', ')})`)
      .join('; ');

    throw new SvgParseError(`SVG document contains duplicate ids: ${detail}`, {
      code: 'ERR_SVG_DUPLICATE_ID',
      source,
    });
  }

  const mismatches = [];
  const expectEqual = (label, actual, expected) => {
    if (expected !== undefined && actual !== expected) {
      mismatches.push(
        `${label} expected ${JSON.stringify(expected)} but received ${JSON.stringify(actual)}`,
      );
    }
  };

  expectEqual('width', metadata.width, width);
  expectEqual('height', metadata.height, height);
  expectEqual('viewBox', metadata.viewBox, viewBox);
  expectEqual('role', metadata.role, role);
  expectEqual('aria-label', metadata.ariaLabel, ariaLabel);

  if (mismatches.length > 0) {
    throw new SvgParseError(`SVG document validation failed: ${mismatches.join('; ')}`, {
      code: 'ERR_SVG_VALIDATION',
      source,
    });
  }

  return metadata;
}

/**
 * Reads an SVG file from disk and returns its validated root metadata.
 */
export function readSvgMetadata(filePath) {
  if (typeof filePath !== 'string' || filePath.trim().length === 0) {
    throw new SvgParseError('SVG file path must be a non-empty string', {
      code: 'ERR_INVALID_SVG_PATH',
      source: filePath,
    });
  }

  let svgText;

  try {
    svgText = readFileSync(filePath, 'utf8');
  } catch (error) {
    throw new SvgParseError(`Unable to read SVG at ${filePath}: ${error.message}`, {
      code: 'ERR_SVG_READ',
      source: filePath,
    });
  }

  return parseSvgMetadata(svgText, { source: filePath });
}
