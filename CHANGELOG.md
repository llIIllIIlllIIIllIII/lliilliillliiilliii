# Changelog

All notable changes to this repository are documented here. Dates use the project timezone (Asia/Shanghai).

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
