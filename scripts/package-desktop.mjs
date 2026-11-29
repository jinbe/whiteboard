import { promises as fs } from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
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
const notarized = process.env.WHITEBOARD_REQUIRE_NOTARIZATION === "true";
let teamId = null;
if (notarized) {
  execFileSync("codesign", ["--verify", "--deep", "--strict", app], {
    stdio: "inherit",
  });
  const signature = spawnSync("codesign", ["--display", "--verbose=4", app], {
    encoding: "utf8",
  });
  teamId = signature.stderr.match(/^TeamIdentifier=(.+)$/m)?.[1];
  if (
    signature.status !== 0 ||
    teamId !== "Y35XDMQK6U" ||
    !signature.stderr.includes("runtime") ||
    !signature.stderr.includes("Timestamp=")
  )
    throw new Error(
      "Release app is missing its expected Developer ID, hardened runtime, or timestamp.",
    );
  execFileSync("xcrun", ["stapler", "validate", app], { stdio: "inherit" });
  execFileSync("spctl", ["--assess", "--type", "execute", "--verbose=2", app], {
    stdio: "inherit",
  });
}
await fs.mkdir(output, { recursive: true });
const name = stem + ".zip";
execFileSync("ditto", [
  "-c",
  "-k",
  "--sequesterRsrc",
  "--keepParent",
  app,
  path.join(output, name),
]);
const sha256 = createHash("sha256")
  .update(await fs.readFile(path.join(output, name)))
  .digest("hex");
await fs.writeFile(
  path.join(output, `SHA256SUMS-macos-${arch}.txt`),
  `${sha256}  ${name}\n`,
);
await fs.writeFile(
  path.join(output, stem + ".json"),
  JSON.stringify(
    {
      schemaVersion: 1,
      version,
      architecture: arch,
      name,
      sha256,
      notarized,
      teamId,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  `Packaged ${name} with checksum and signing receipt (notarized: ${notarized}).`,
);
