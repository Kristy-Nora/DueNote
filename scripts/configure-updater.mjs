// Run only on a release runner. Local builds work without access to signing keys.
import { readFileSync, writeFileSync } from "node:fs";

const path = "src-tauri/tauri.conf.json";
const config = JSON.parse(readFileSync(path, "utf8"));
const pubkey = process.env.TAURI_SIGNING_PUBLIC_KEY?.trim();
const hasPrivateKey = process.env.HAS_SIGNING_KEY === "true";
if (!pubkey && !hasPrivateKey) {
  console.warn("::warning::No updater keys configured. Only manual installers will be published.");
} else {
  if (!pubkey || !hasPrivateKey) throw Error("Configure both TAURI_SIGNING_PUBLIC_KEY and TAURI_SIGNING_PRIVATE_KEY.");
  if (process.env.GITHUB_REF_NAME !== `v${config.version}`) throw Error("The tag must match the Tauri app version.");
  config.plugins.updater.pubkey = pubkey;
  config.bundle.createUpdaterArtifacts = true;
  writeFileSync(path, JSON.stringify(config, null, 2) + "\n");
}
