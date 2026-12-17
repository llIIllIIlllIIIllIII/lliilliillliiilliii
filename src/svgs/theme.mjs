/**
 * Shared design tokens and small helpers for the profile SVG templates.
 * Every template is a pure function that returns a complete SVG string so the
 * build script can regenerate the root-level assets deterministically.
 */

export const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, &quot;Segoe UI&quot;, &quot;PingFang SC&quot;, &quot;Hiragino Sans GB&quot;, &quot;Microsoft YaHei&quot;, Helvetica, Arial, sans-serif';

export const FONT_MONO =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export const FONT_SERIF = 'Georgia, &quot;Times New Roman&quot;, &quot;Songti SC&quot;, serif';

export const THEMES = Object.freeze(['dark', 'light']);

export const CARD_DIMENSIONS = Object.freeze({ width: 284, height: 316 });

export const CARD_FRAME_TOKENS = Object.freeze({
  light: Object.freeze({
    divider: '#d0d7de',
    meta: '#656d76',
    title: '#1f2328',
    body: '#57606a',
  }),
  dark: Object.freeze({
    divider: '#30363d',
    meta: '#8b949e',
    title: '#f0f6fc',
    body: '#8b949e',
  }),
});

/**
 * Escapes XML text content (`&`, `<`, `>`).
 */
export function escapeXmlText(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Escapes XML attribute values including double quotes.
 */
export function escapeXmlAttribute(value) {
  return escapeXmlText(value).replace(/"/g, '&quot;');
}

/**
 * Asserts that a template value is a positive finite number.
 */
export function assertPositiveNumber(value, label) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive finite number, received ${value}`);
  }

  return value;
}

/**
 * Asserts that a template value is a non-empty string.
 */
export function assertNonEmptyString(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${label} must be a non-empty string`);
  }

  return value;
}

/**
 * Wraps trusted SVG body markup in a complete root `<svg>` document.
 */
export function buildSvgDocument({ width, height, viewBox, role = 'img', ariaLabel, body }) {
  assertPositiveNumber(width, 'SVG width');
  assertPositiveNumber(height, 'SVG height');
  assertNonEmptyString(viewBox, 'SVG viewBox');
  assertNonEmptyString(ariaLabel, 'SVG aria-label');

  if (typeof body !== 'string' || body.trim().length === 0) {
    throw new TypeError('SVG body must be a non-empty string');
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${width}" height="${height}" role="${escapeXmlAttribute(role)}" aria-label="${escapeXmlAttribute(ariaLabel)}">`,
    body.replace(/^\n+|\n+$/g, ''),
    '</svg>',
    '',
  ].join('\n');
}
