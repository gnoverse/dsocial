// Usage: node scripts/set-version.mjs 1.2.3
// Writes the release version into app.json (the store version: CFBundleShortVersionString / versionName) for the
// store build (.github/workflows/store-release.yml, from the tag). Nothing is committed. Build numbers are not
// here: EAS keeps them remotely (eas.json: appVersionSource "remote", autoIncrement).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) {
  console.error(`usage: node scripts/set-version.mjs X.Y.Z (got ${version})`);
  process.exit(1);
}
const path = join(dirname(fileURLToPath(import.meta.url)), "..", "app.json");
const json = JSON.parse(readFileSync(path, "utf8"));
json.expo.version = version;
writeFileSync(path, JSON.stringify(json, null, 2) + "\n");
console.log(`app.json version: ${version}`);
