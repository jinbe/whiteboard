import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
execFileSync(
  process.execPath,
  [
    "node_modules/@tauri-apps/cli/tauri.js",
    "icon",
    "assets/app-icon.svg",
    "--output",
    "src-tauri/icons",
  ],
  { stdio: "inherit" },
);
const keep = new Set([
  "32x32.png",
  "128x128.png",
  "128x128@2x.png",
  "icon.icns",
]);
for (const name of await fs.readdir("src-tauri/icons"))
  if (!keep.has(name))
    await fs.rm("src-tauri/icons/" + name, { recursive: true, force: true });
