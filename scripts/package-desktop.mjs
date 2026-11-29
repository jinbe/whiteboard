import { promises as fs } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readVersions, validateVersions } from "./version.mjs";
const version = validateVersions(await readVersions(process.cwd()));
const triple = execFileSync("rustc", ["-vV"], { encoding: "utf8" }).match(
  /^host: (.+)$/m,
)[1];
const arch = triple.startsWith("aarch64-")
  ? "apple-silicon"
  : triple.startsWith("x86_64-")
    ? "intel"
    : null;
if (!arch || !triple.endsWith("-apple-darwin"))
  throw new Error("Package this release on a native macOS runner.");
const stem = `Whiteboard-${version}-macos-${arch}`,
  output = path.resolve("release-assets");
const app = path.resolve(
  "src-tauri/target/release/bundle/macos/Whiteboard.app",
);
await fs.access(app);
await fs.mkdir(output, { recursive: true });
execFileSync("ditto", [
  "-c",
  "-k",
  "--sequesterRsrc",
  "--keepParent",
  app,
  path.join(output, stem + ".zip"),
]);
const dmgs = (await fs.readdir("src-tauri/target/release/bundle/dmg")).filter(
  (name) =>
    name.startsWith("Whiteboard_" + version + "_") && name.endsWith(".dmg"),
);
if (dmgs.length !== 1)
  throw new Error(
    "Expected one DMG for this version; build with --bundles app,dmg.",
  );
await fs.copyFile(
  path.join("src-tauri/target/release/bundle/dmg", dmgs[0]),
  path.join(output, stem + ".dmg"),
);
const checksums = [];
for (const ext of ["dmg", "zip"]) {
  const name = stem + "." + ext;
  checksums.push(
    createHash("sha256")
      .update(await fs.readFile(path.join(output, name)))
      .digest("hex") +
      "  " +
      name,
  );
}
await fs.writeFile(
  path.join(output, `SHA256SUMS-macos-${arch}.txt`),
  checksums.join("\n") + "\n",
);
console.log("Packaged " + stem + " with SHA-256 checksums.");
