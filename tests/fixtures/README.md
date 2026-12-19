# Test fixtures

Minimal workspace fixtures used by `tests/fixtures.test.mjs` to exercise the validator,
build helpers, and CLI exit behavior against checked-in scenarios. Paths inside each
fixture are workspace-relative, so a fixture directory can be passed directly to
`validateAssets({ root })` or `node scripts/validate-assets.mjs --root <dir>`.

| Fixture | Scenario | Expected behavior |
| --- | --- | --- |
| `valid/` | Complete minimal workspace (hero + one dark/light card pair + contact) | No issues; CLI exit `0` |
| `missing-svg/` | Card light variant declared but its SVG file is absent | `ERR_ASSET_FILE_MISSING`; CLI exit `1` |
| `corrupt-svg/` | Hero SVG contains an unclosed `<g>` element | `ERR_SVG_XML_INVALID`; CLI exit `1` |
| `broken-readme/` | Wrong hero `alt`, missing light `<source>`, orphan SVG reference | `ERR_README_REFERENCE`, `ERR_THEME_PAIR_INCOMPLETE`, `ERR_README_ORPHAN` with README locations; CLI exit `1` |
| `missing-theme-pair/` | Card manifest only declares the dark variant | `ERR_THEME_PAIR_INCOMPLETE`; CLI exit `1` |
| `empty-manifest/` | Blank `profile.manifest.json` | `ERR_MANIFEST_EMPTY`; CLI exit `1` |
| `empty-config/` | `profile.manifest.json` contains `{}` | Structural `ERR_INVALID_MANIFEST` / `ERR_UNSUPPORTED_SCHEMA_VERSION` / `ERR_INVALID_README` issues; CLI exit `1` |
| `invalid-json/` | Truncated, unparsable manifest JSON | `ERR_MANIFEST_PARSE`; CLI exit `1` |
| `missing-manifest/` | Workspace without a manifest file | `ERR_MANIFEST_READ`; CLI exit `1` |

Fixture directories are read-only inputs. Tests that need to mutate files use
`withFixtureCopy()` from `tests/helpers/fixtures.mjs` to copy a fixture into a throwaway
directory under `tests/` and clean it up afterward.
