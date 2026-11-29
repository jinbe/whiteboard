import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { readVersions, validateVersions } from "./version.mjs";

if (process.platform !== "darwin") throw new Error("Notarize on macOS.");
const identity =
  process.env.APPLE_SIGNING_IDENTITY ||
  "Developer ID Application: Stephen Grehan (Y35XDMQK6U)";
const profile = process.env.NOTARY_PROFILE || "whiteboard";
const auth = ["--keychain-profile", profile];
const keychain = process.env.APPLE_KEYCHAIN_PATH;
if (keychain) auth.push("--keychain", keychain);
const version = validateVersions(await readVersions(process.cwd()));
const app = path.resolve(
  "src-tauri/target/release/bundle/macos/Whiteboard.app",
);
const arch =
  process.arch === "arm64" ? "aarch64" : "x64" === process.arch ? "x64" : null;
if (!arch) throw new Error("Unsupported Mac architecture.");
const dmgDirectory = path.resolve("src-tauri/target/release/bundle/dmg");
const dmg = path.join(dmgDirectory, `Whiteboard_${version}_${arch}.dmg`);
const temporary = await fs.mkdtemp(path.join(tmpdir(), "whiteboard-notarize-"));
const run = (command, args) =>
  execFileSync(command, args, { stdio: "inherit" });
function notarize(file, stapleTarget = file) {
  const result = JSON.parse(
    execFileSync(
      "xcrun",
      [
        "notarytool",
        "submit",
        file,
        ...auth,
        "--wait",
        "--output-format",
        "json",
      ],
      { encoding: "utf8", timeout: 1800000 },
    ),
  );
  if (result.status !== "Accepted") {
    if (result.id) run("xcrun", ["notarytool", "log", result.id, ...auth]);
    throw new Error(`Apple notarization failed: ${result.status}`);
  }
  console.log(`Apple accepted ${path.basename(file)} (${result.id}).`);
  run("xcrun", ["stapler", "staple", stapleTarget]);
  run("xcrun", ["stapler", "validate", stapleTarget]);
}
try {
  // ZIPs cannot be stapled. Submit the app as ZIP, then staple its app ticket.
  const zip = path.join(temporary, "Whiteboard.zip");
  run("codesign", ["--verify", "--deep", "--strict", app]);
  run("ditto", ["-c", "-k", "--sequesterRsrc", "--keepParent", app, zip]);
  notarize(zip, app);
  run("spctl", ["--assess", "--type", "execute", "--verbose=2", app]);
  // Build the disk image from the already-stapled app, then notarize it too.
  const stage = path.join(temporary, "image");
  await fs.mkdir(stage);
  run("ditto", [app, path.join(stage, "Whiteboard.app")]);
  await fs.symlink("/Applications", path.join(stage, "Applications"));
  await fs.mkdir(dmgDirectory, { recursive: true });
  await fs.rm(dmg, { force: true });
  run("hdiutil", [
    "create",
    "-quiet",
    "-volname",
    "Whiteboard",
    "-srcfolder",
    stage,
    "-fs",
    "HFS+",
    "-format",
    "UDZO",
    dmg,
  ]);
  run("codesign", [
    "--force",
    "--timestamp",
    "--sign",
    identity,
    ...(keychain ? ["--keychain", keychain] : []),
    dmg,
  ]);
  notarize(dmg);
  run("spctl", [
    "--assess",
    "--type",
    "open",
    "--context",
    "context:primary-signature",
    "--verbose=2",
    dmg,
  ]);
  console.log("App and DMG are notarized, stapled and accepted by Gatekeeper.");
} finally {
  await fs.rm(temporary, { recursive: true, force: true });
}
