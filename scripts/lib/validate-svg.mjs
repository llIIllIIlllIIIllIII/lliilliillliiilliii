import { existsSync, readFileSync } from 'node:fs';
import { ERROR_CODES, createIssue } from './errors.mjs';
import {
  SvgParseError,
  assertSvgMarkupBalanced,
  findDuplicateSvgIds,
  parseSvgMetadata,
  parseSvgRootAttributes,
} from './svg.mjs';

export const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
export const DEFAULT_SVG_ROLE = 'img';
export const REQUIRED_SVG_ATTRIBUTES = Object.freeze([
  'xmlns',
  'width',
  'height',
  'viewBox',
  'role',
  'aria-label',
]);

const ALLOWED_REQUIRED_ATTRIBUTES = new Set(REQUIRED_SVG_ATTRIBUTES);
const CORE_REQUIRED_ATTRIBUTES = Object.freeze(['xmlns', 'width', 'height', 'viewBox']);
const ALLOWED_POLICY_KEYS = new Set(['namespace', 'role', 'requiredAttributes']);
const SVG_CLOSING_TAG_PATTERN = /<\/svg>\s*$/i;

export const DEFAULT_SVG_POLICY = Object.freeze({
  namespace: SVG_NAMESPACE,
  role: DEFAULT_SVG_ROLE,
  requiredAttributes: REQUIRED_SVG_ATTRIBUTES,
});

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

/**
 * Validates and normalizes the optional SVG policy declared in the manifest.
 * Falls back to strict defaults whenever a value is missing or invalid.
 */
export function resolveSvgPolicy(policy, { field = 'svg' } = {}) {
  const issues = [];
  const addIssue = (issueField, message) => {
    issues.push(createIssue(ERROR_CODES.INVALID_SVG_POLICY, issueField, message));
  };

  if (policy === undefined) {
    return { policy: DEFAULT_SVG_POLICY, issues };
  }

  if (!isPlainObject(policy)) {
    addIssue(field, 'SVG policy must be an object');
    return { policy: DEFAULT_SVG_POLICY, issues };
  }

  for (const key of Object.keys(policy)) {
    if (!ALLOWED_POLICY_KEYS.has(key)) {
      addIssue(`${field}.${key}`, `Unknown SVG policy option "${key}"`);
    }
  }

  let namespace = DEFAULT_SVG_POLICY.namespace;

  if (policy.namespace !== undefined) {
    if (!isNonEmptyString(policy.namespace) || !isHttpUrl(policy.namespace)) {
      addIssue(`${field}.namespace`, 'SVG namespace must be an absolute http(s) URL');
    } else {
      namespace = policy.namespace.trim();
    }
  }

  let role = DEFAULT_SVG_POLICY.role;

  if (policy.role !== undefined) {
    if (!isNonEmptyString(policy.role)) {
      addIssue(`${field}.role`, 'SVG role must be a non-empty string');
    } else {
      role = policy.role.trim();
    }
  }

  let requiredAttributes = DEFAULT_SVG_POLICY.requiredAttributes;

  if (policy.requiredAttributes !== undefined) {
    if (!Array.isArray(policy.requiredAttributes) || policy.requiredAttributes.length === 0) {
      addIssue(`${field}.requiredAttributes`, 'requiredAttributes must be a non-empty array');
    } else {
      const seen = new Set();
      let valid = true;

      policy.requiredAttributes.forEach((attribute, index) => {
        if (typeof attribute !== 'string' || !ALLOWED_REQUIRED_ATTRIBUTES.has(attribute)) {
          addIssue(
            `${field}.requiredAttributes[${index}]`,
            `Unsupported SVG attribute "${String(attribute)}"; expected one of: ${[...ALLOWED_REQUIRED_ATTRIBUTES].join(', ')}`,
          );
          valid = false;
          return;
        }

        if (seen.has(attribute)) {
          addIssue(
            `${field}.requiredAttributes[${index}]`,
            `Duplicate required SVG attribute "${attribute}"`,
          );
          valid = false;
          return;
        }

        seen.add(attribute);
      });

      for (const coreAttribute of CORE_REQUIRED_ATTRIBUTES) {
        if (!seen.has(coreAttribute)) {
          addIssue(
            `${field}.requiredAttributes`,
            `requiredAttributes must include "${coreAttribute}"`,
          );
          valid = false;
        }
      }

      if (valid) {
        requiredAttributes = Object.freeze([...policy.requiredAttributes]);
      }
    }
  }

  return {
    policy: Object.freeze({ namespace, role, requiredAttributes }),
    issues,
  };
}

function resolvePolicyOrReport(policy) {
  if (policy === undefined) {
    return { policy: DEFAULT_SVG_POLICY, issues: [] };
  }

  return resolveSvgPolicy(policy);
}

/**
 * Validates a single SVG document's XML structure, required root attributes,
 * and optional metadata expectations. Returns structured issues instead of throwing.
 */
export function validateSvgText(
  svgText,
  { source, field = source ?? 'svg', expected = {}, policy } = {},
) {
  const policyResult = resolvePolicyOrReport(policy);
  const activePolicy = policyResult.policy;
  const issues = [...policyResult.issues];

  if (typeof svgText !== 'string' || svgText.trim().length === 0) {
    issues.push(
      createIssue(ERROR_CODES.SVG_XML_INVALID, field, 'SVG document must be a non-empty string', {
        source,
      }),
    );
    return { ok: false, issues, metadata: null };
  }

  let rootAttributes;

  try {
    rootAttributes = parseSvgRootAttributes(svgText, { source });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    issues.push(
      createIssue(ERROR_CODES.SVG_XML_INVALID, field, message, {
        source,
        causeCode: error?.code,
      }),
    );
    return { ok: false, issues, metadata: null };
  }

  if (!SVG_CLOSING_TAG_PATTERN.test(svgText)) {
    issues.push(
      createIssue(
        ERROR_CODES.SVG_XML_INVALID,
        field,
        'SVG document must end with a closing </svg> tag',
        { source },
      ),
    );
    return { ok: false, issues, metadata: null };
  }

  try {
    assertSvgMarkupBalanced(svgText, { source });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    issues.push(
      createIssue(ERROR_CODES.SVG_XML_INVALID, field, message, {
        source,
        causeCode: error?.code,
      }),
    );
    return { ok: false, issues, metadata: null };
  }

  for (const duplicate of findDuplicateSvgIds(svgText)) {
    issues.push(
      createIssue(
        ERROR_CODES.SVG_DUPLICATE_ID,
        field,
        `SVG repeats id "${duplicate.id}" on ${duplicate.count} elements (${duplicate.elements.join(', ')})`,
        { source, id: duplicate.id },
      ),
    );
  }

  for (const attribute of activePolicy.requiredAttributes) {
    const value = rootAttributes[attribute];

    if (typeof value !== 'string' || value.trim().length === 0) {
      issues.push(
        createIssue(
          ERROR_CODES.SVG_MISSING_ATTRIBUTE,
          field,
          `SVG is missing required attribute "${attribute}"`,
          { source, attribute },
        ),
      );
    }
  }

  const declaredNamespace = rootAttributes.xmlns;

  if (
    typeof declaredNamespace === 'string' &&
    declaredNamespace.trim().length > 0 &&
    declaredNamespace.trim() !== activePolicy.namespace
  ) {
    issues.push(
      createIssue(
        ERROR_CODES.SVG_INVALID_ATTRIBUTE,
        field,
        `SVG xmlns must be "${activePolicy.namespace}", received "${declaredNamespace}"`,
        { source, attribute: 'xmlns' },
      ),
    );
  }

  const hasGeometry = ['width', 'height', 'viewBox'].every(
    (attribute) =>
      typeof rootAttributes[attribute] === 'string' &&
      rootAttributes[attribute].trim().length > 0,
  );
  let metadata = null;

  if (hasGeometry) {
    try {
      metadata = parseSvgMetadata(svgText, { source });
    } catch (error) {
      if (!(error instanceof SvgParseError)) {
        throw error;
      }

      issues.push(
        createIssue(ERROR_CODES.SVG_INVALID_ATTRIBUTE, field, error.message, {
          source,
          causeCode: error.code,
        }),
      );
    }
  }

  if (metadata) {
    const addMismatch = (attribute, message) => {
      issues.push(
        createIssue(ERROR_CODES.SVG_METADATA_MISMATCH, field, message, {
          source,
          attribute,
        }),
      );
    };

    if (expected.width !== undefined && metadata.width !== expected.width) {
      addMismatch('width', `SVG width ${metadata.width} does not match expected ${expected.width}`);
    }

    if (expected.height !== undefined && metadata.height !== expected.height) {
      addMismatch(
        'height',
        `SVG height ${metadata.height} does not match expected ${expected.height}`,
      );
    }

    if (expected.viewBox !== undefined && metadata.viewBox !== expected.viewBox) {
      addMismatch(
        'viewBox',
        `SVG viewBox "${metadata.viewBox}" does not match expected "${expected.viewBox}"`,
      );
    }

    if (expected.ariaLabel !== undefined && metadata.ariaLabel !== expected.ariaLabel) {
      addMismatch(
        'aria-label',
        `SVG aria-label "${metadata.ariaLabel ?? ''}" does not match expected "${expected.ariaLabel}"`,
      );
    }

    const expectedRole = expected.role ?? activePolicy.role;

    if (expectedRole !== undefined && metadata.role !== null && metadata.role !== expectedRole) {
      addMismatch(
        'role',
        `SVG role "${metadata.role}" does not match expected "${expectedRole}"`,
      );
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    metadata,
  };
}

/**
 * Reads an SVG file from disk and validates its XML, required attributes, and metadata.
 * Missing or unreadable files are reported as structured issues.
 */
export function validateSvgFile(
  filePath,
  { source, relativePath, field, expected = {}, policy } = {},
) {
  const label = relativePath ?? source ?? filePath ?? 'svg';
  const issueField = field ?? relativePath ?? source ?? 'svg';

  if (typeof filePath !== 'string' || filePath.trim().length === 0) {
    return {
      ok: false,
      issues: [
        createIssue(ERROR_CODES.ASSET_FILE_READ, issueField, 'SVG file path must be a non-empty string'),
      ],
      metadata: null,
    };
  }

  if (!existsSync(filePath)) {
    return {
      ok: false,
      issues: [
        createIssue(ERROR_CODES.ASSET_FILE_MISSING, issueField, `SVG file does not exist: ${label}`, {
          source: label,
          path: label,
        }),
      ],
      metadata: null,
    };
  }

  let svgText;

  try {
    svgText = readFileSync(filePath, 'utf8');
  } catch (error) {
    return {
      ok: false,
      issues: [
        createIssue(
          ERROR_CODES.ASSET_FILE_READ,
          issueField,
          `Unable to read SVG file ${label}: ${error.message}`,
          { source: label, path: label },
        ),
      ],
      metadata: null,
    };
  }

  return validateSvgText(svgText, {
    source: label,
    field: issueField,
    expected,
    policy,
  });
}
