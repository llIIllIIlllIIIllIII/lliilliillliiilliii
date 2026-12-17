# Changelog

All notable changes to this repository are documented here. Dates use the project timezone (Asia/Shanghai).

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
