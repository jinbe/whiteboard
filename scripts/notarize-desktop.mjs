import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

if (process.platform !== "darwin") throw new Error("Notarize on macOS.");
const profile = process.env.NOTARY_PROFILE || "whiteboard";
const auth = ["--keychain-profile", profile];
const keychain = process.env.APPLE_KEYCHAIN_PATH;
if (keychain) auth.push("--keychain", keychain);
const app = path.resolve(
  "src-tauri/target/release/bundle/macos/Whiteboard.app",
);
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
  console.log(
    "App is notarized, stapled and accepted by Gatekeeper; ready for Homebrew packaging.",
  );
} finally {
  await fs.rm(temporary, { recursive: true, force: true });
}
