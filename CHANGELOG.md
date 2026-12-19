# Changelog

All notable changes to this repository are documented here. Dates use the project timezone (Asia/Shanghai).

## 2026-12-19

### Added

- Added strict manifest field allowlists: unknown keys on the root manifest, `themes[]`, `assets[]`, `variants`, and `readme` bindings now report `ERR_UNKNOWN_FIELD`; non-card assets declaring `order` report `ERR_INVALID_ASSET`.
- Added theme media query validation (`isValidMediaQuery()`) reporting `ERR_INVALID_THEME_MEDIA` for unbalanced, empty, or control-character media queries, and a dedicated `ERR_MANIFEST_EMPTY` error for blank manifest files.
- Added SVG duplicate element id detection via `findDuplicateSvgIds()` in `scripts/lib/svg.mjs` (reported as `ERR_SVG_DUPLICATE_ID`), plus rejection of multiple root elements and non-whitespace content before the root `<svg>` element.
- Added `normalizeRoot()` and stricter workspace path rejection for control characters, Windows reserved characters (`< > : " | ? *`), surrounding whitespace in segments, and trailing-dot segments.
- Added new stable error codes in `scripts/lib/errors.mjs`: `ERR_MANIFEST_EMPTY`, `ERR_INVALID_OPTIONS`, `ERR_UNKNOWN_FIELD`, `ERR_INVALID_THEME_MEDIA`, `ERR_SVG_DUPLICATE_ID`, `ERR_INVALID_BUILD_OUTPUT`, `ERR_ASSET_READ`, and `ERR_ASSET_WRITE`.
- Added `tests/fixtures/` with nine minimal workspace fixtures (`valid`, `missing-svg`, `corrupt-svg`, `broken-readme`, `missing-theme-pair`, `empty-manifest`, `empty-config`, `invalid-json`, `missing-manifest`) plus `tests/fixtures/README.md` documenting each scenario and expected error codes.
- Added `tests/helpers/fixtures.mjs` (`fixtureDir()`, `readFixtureFile()`, `withFixtureCopy()`, `withTempDir()`, `runValidateCli()`, `runBuildCli()`) for fixture-backed tests and child-process CLI exit assertions.
- Added the `npm run test:fixtures` script to `package.json` for running only the fixture-driven suite.

### Changed

- `prepareAssetOutputs()` now sorts outputs by filename using code-unit comparison so build order and `results` are deterministic across platforms; `buildAssets()` validates option shapes and wraps read/write failures with the failing filename and error code.
- `AssetBuildError` now preserves `cause`, and the build CLI prints failures as `Asset build failed: [code] message`.
- `validateAssets()` and `validateManifest()` now reject non-object options and non-boolean `checkFiles` / `checkReadme` flags with `ERR_INVALID_OPTIONS`, and reject blank workspace roots with `ERR_INVALID_ROOT`.
- `validateThemePairing()` now safely ignores non-array `themeNames` input and deduplicates declared themes before checking dark/light pairing.

### Tests

- Extended `tests/manifest.test.mjs`, `tests/paths.test.mjs`, `tests/svg.test.mjs`, `tests/build-assets.test.mjs`, and `tests/validate-assets.test.mjs` with boundary cases for empty/malformed manifests, unknown fields, invalid media queries, duplicate SVG ids, multiple roots, leading content, invalid relative paths, invalid options, deterministic build ordering, write failures, and CLI unknown arguments.
- Added `tests/fixtures.test.mjs` asserting error codes, messages, README `line:column` locations, and CLI exit statuses for every fixture: valid workspace (`0`), missing SVG (`ERR_ASSET_FILE_MISSING`), corrupt SVG (`ERR_SVG_XML_INVALID`), broken README (`ERR_README_REFERENCE`, `ERR_THEME_PAIR_INCOMPLETE`, `ERR_README_ORPHAN`), missing theme pair (`ERR_THEME_PAIR_INCOMPLETE`, `ERR_MISSING_VARIANT`), empty manifest (`ERR_MANIFEST_EMPTY`), empty config object, invalid JSON (`ERR_MANIFEST_PARSE`), missing manifest (`ERR_MANIFEST_READ`), invalid CLI arguments (`2`), `--help` (`0`), and build option/`--check` behavior.

### Documentation

- Documented manifest allowlists, media query rules, SVG duplicate id detection, deterministic build ordering, and new error codes in `README.md`.
- Documented the fixture-driven test workflow, `npm run test:fixtures`, fixture inventory, and error/exit-code assertions in `README.md`.

## 2026-12-18

### Added

- Added `scripts/lib/validate-readme.mjs` (`parseReadmeReferences()`, `validateReadmeReferences()`, `resolveSvgReference()`) to parse README `<img>`/`<source>`/`<picture>`/`<a>` tags with 1-based `line:column` coordinates, detect orphan or non-canonical `./*.svg` references, and validate `alt`/`width`/`href` bindings.
- Added dark/light card theme pairing checks: card assets must render inside a `<picture>` with matching `media` `<source>` elements for every declared theme and a fallback `<img>` pointing at `defaultTheme`; violations report `ERR_THEME_PAIR_INCOMPLETE` with the README location.
- Added `scripts/lib/validate-manifest.mjs` (`validateThemePairing()`, `summarizeThemePairs()`, `REQUIRED_THEME_PAIRS`) to require both `dark` and `light` themes, paired card variants sharing one filename stem, and to summarize pair completeness for reports.
- Added `readme.ignore` / `readme.ignoreReason` manifest binding support: ignored assets skip README binding requirements, require a reason, and report `ERR_README_IGNORED_REFERENCE` when stale README references remain; `profile.manifest.json` now declares `"ignore": false` explicitly on every asset.
- Added `tests/validate-readme.test.mjs` covering README reference parsing, picture pairing, media mismatches, orphan/non-canonical references, ignored assets, theme pair validation, report summaries, and location formatting.

### Changed

- `formatIssue()` in `scripts/lib/errors.mjs` now renders file locations as `[code] field (file:line:column): message`, and `ERROR_CODES` gained the README and theme-pair error codes.
- `validateManifest()` now delegates README checks to `validateReadmeReferences()` and card stem/theme pairing to `validateThemePairing()`, removing duplicated inline regex helpers from `scripts/lib/manifest.mjs`.
- `validateAssets()` reports `themePairs` and a `readme` summary (`referenceCount`, `pictureCount`, `anchorCount`) and the CLI success line now includes theme-pair and README reference counts.

### Documentation

- Documented README reference parsing, dark/light `<picture>` pairing rules, `readme.ignore` / `ignoreReason`, new error codes, and `file:line:column` issue formatting in `README.md`.

## 2026-12-17

### Added

- Added `scripts/lib/errors.mjs` with shared `WorkspaceError`, stable `ERROR_CODES`, and issue formatting helpers.
- Added `scripts/lib/validate-svg.mjs` (`resolveSvgPolicy()`, `validateSvgText()`, `validateSvgFile()`) to report missing files, malformed XML, missing/invalid required root attributes, and manifest/SVG metadata mismatches as structured issues.
- Added `scripts/validate-assets.mjs` (`validateAssets()`, `runValidateCli()`) with `--root`, `--manifest`, and `--no-readme` options, explicit exit codes (`0` valid, `1` validation failure, `2` invalid arguments), and `scripts/validate.mjs` delegating to it.
- Added a top-level `svg` policy block to `profile.manifest.json` declaring the SVG namespace, expected `role`, and required root attributes, and added manifest `name` plus SVG policy shape validation.
- Added `tests/validate-assets.test.mjs` covering valid assets, missing files, malformed XML, missing/invalid attributes, metadata mismatches, malformed manifests, SVG policy errors, CLI exit codes, and argument parsing.
- Added `src/svgs/` templates (`theme.mjs`, `cards.mjs`, `hero.mjs`, `contact.mjs`, `index.mjs`) that generate all 8 profile SVGs from a declarative asset registry and `CARD_PROJECTS` catalog with shared dark/light palettes.
- Added `scripts/build-assets.mjs` with `prepareAssetOutputs()`, `buildAssets()`, and `--check` drift detection so root-level SVGs can be regenerated deterministically while keeping existing filenames and README references unchanged.
- Added `validateSvgDocument()` in `scripts/lib/svg.mjs` to verify tag balance, closing `</svg>`, and consistency of width, height, `viewBox`, `role`, and `aria-label`.
- Added `npm run build` and `npm run build:check` scripts and included the build drift check in `npm run check`.
- Added `tests/build-assets.test.mjs` covering asset determinism, checked-in SVG parity, template input errors, malformed markup detection, and check-mode drift reporting.

### Changed

- `npm run validate` now runs `scripts/validate-assets.mjs` and reports `[code] field: message` issues before exiting non-zero on invalid workspace content.
- Root-level `profile-*.svg` files are now build outputs from `src/svgs/` with normalized indentation and cleaned numeric coordinates, preserving dimensions, accessible labels, and README compatibility.

### Documentation

- Documented the SVG policy block, `validate-assets.mjs` CLI options, error codes, and exit statuses in `README.md`.
- Documented the `src/svgs/` template layout, build workflow, and updated maintenance commands in `README.md`.

## 2026-12-16

### Added

- Added `profile.manifest.json` as the single source of truth for all 8 SVG assets, dark/light theme pairs, dimensions, `aria-label` metadata, and README link/alt/width bindings.
- Added `scripts/lib/paths.mjs` for workspace-safe path resolution, theme/variant naming validation, and themed filename parsing/building.
- Added `scripts/lib/svg.mjs` and `scripts/lib/manifest.mjs` to validate SVG root metadata and cross-check the manifest against files and README references.
- Added `scripts/validate.mjs` plus `npm run validate`, `npm test`, and `npm run check` entry points in `package.json`.
- Added unit tests for path safety, filename naming, SVG metadata parsing, manifest validation, and checked-in asset consistency.

### Documentation

- Documented the manifest conventions and maintenance commands in `README.md` without changing the existing profile card rendering or root-level SVG paths.

## Activity Notes

- Collaborative note #1 with @cleverlynx4503 (2026-12-20T10:12:13)
- 

- Update notes #2 (2026-12-20T10:12:51)
- 
