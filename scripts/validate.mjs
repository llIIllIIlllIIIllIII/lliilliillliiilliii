import { WORKSPACE_PATHS } from './lib/paths.mjs';
import { loadManifest } from './lib/manifest.mjs';

function formatIssue(issue) {
  return `  - [${issue.code}] ${issue.field}: ${issue.message}`;
}

function main() {
  let manifest;

  try {
    manifest = loadManifest();
  } catch (error) {
    console.error(`Manifest validation failed: ${error.message}`);

    if (Array.isArray(error.issues)) {
      for (const issue of error.issues) {
        console.error(formatIssue(issue));
      }
    }

    process.exitCode = 1;
    return;
  }

  const assetCount = manifest.assets.length;
  const svgCount = manifest.assets.reduce(
    (total, asset) => total + Object.keys(asset.variants).length,
    0,
  );

  console.log(
    `Validated ${assetCount} assets (${svgCount} SVG files) and README references against ${WORKSPACE_PATHS.manifest}.`,
  );
}

main();
