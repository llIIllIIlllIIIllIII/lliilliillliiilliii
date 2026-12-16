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

  const attributes = Object.create(null);

  for (const match of openTag[1].matchAll(ATTRIBUTE_PATTERN)) {
    const rawValue = match[2] ?? match[3] ?? '';
    attributes[match[1]] = decodeXmlEntities(rawValue);
  }

  return attributes;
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
