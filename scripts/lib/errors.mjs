/**
 * Shared error primitives, stable error codes, and issue helpers used by
 * workspace validation and build tooling.
 */

export const ERROR_CODES = Object.freeze({
  UNKNOWN_ARGUMENT: 'ERR_UNKNOWN_ARGUMENT',
  MISSING_ARGUMENT: 'ERR_MISSING_ARGUMENT',
  INVALID_ROOT: 'ERR_INVALID_ROOT',
  MANIFEST_READ: 'ERR_MANIFEST_READ',
  MANIFEST_PARSE: 'ERR_MANIFEST_PARSE',
  MANIFEST_VALIDATION: 'ERR_MANIFEST_VALIDATION',
  INVALID_SVG_POLICY: 'ERR_INVALID_SVG_POLICY',
  ASSET_FILE_MISSING: 'ERR_ASSET_FILE_MISSING',
  ASSET_FILE_READ: 'ERR_ASSET_FILE_READ',
  SVG_XML_INVALID: 'ERR_SVG_XML_INVALID',
  SVG_MISSING_ATTRIBUTE: 'ERR_SVG_MISSING_ATTRIBUTE',
  SVG_INVALID_ATTRIBUTE: 'ERR_SVG_INVALID_ATTRIBUTE',
  SVG_METADATA_MISMATCH: 'ERR_SVG_METADATA_MISMATCH',
});

/**
 * Base error for CLI and library failures that carry a stable machine-readable code.
 */
export class WorkspaceError extends Error {
  constructor(message, { code = 'ERR_WORKSPACE', cause, details } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = new.target.name;
    this.code = code;

    if (details !== undefined) {
      this.details = details;
    }
  }

  toJSON() {
    const payload = {
      name: this.name,
      code: this.code,
      message: this.message,
    };

    if (this.details !== undefined) {
      payload.details = this.details;
    }

    return payload;
  }
}

/**
 * Checks whether an arbitrary thrown value carries a stable error code.
 */
export function hasErrorCode(error, expectedCode) {
  if (typeof error !== 'object' || error === null || typeof error.code !== 'string') {
    return false;
  }

  return expectedCode === undefined ? true : error.code === expectedCode;
}

/**
 * Builds a plain, immutable validation issue that can be serialized or printed.
 */
export function createIssue(code, field, message, details = {}) {
  return Object.freeze({
    code,
    field,
    message,
    ...details,
  });
}

/**
 * Converts any coded error into a validation issue without losing its code.
 */
export function issueFromError(error, field, fallbackCode = 'ERR_UNEXPECTED') {
  const code = typeof error?.code === 'string' ? error.code : fallbackCode;
  const message = error instanceof Error ? error.message : String(error);

  return createIssue(code, field, message);
}

/**
 * Formats a single issue for human-readable CLI output.
 */
export function formatIssue(issue) {
  return `[${issue.code}] ${issue.field}: ${issue.message}`;
}

/**
 * Formats a list of issues as indented bullet lines.
 */
export function formatIssues(issues) {
  return issues.map((issue) => `  - ${formatIssue(issue)}`).join('\n');
}
