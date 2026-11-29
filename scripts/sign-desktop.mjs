import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";

if (process.platform !== "darwin") throw new Error("Sign on macOS.");
const identity =
  process.env.APPLE_SIGNING_IDENTITY ||
  "Developer ID Application: Stephen Grehan (Y35XDMQK6U)";
if (!identity.startsWith("Developer ID Application:"))
  throw new Error("A Developer ID Application identity is required.");
const app = path.resolve(
  "src-tauri/target/release/bundle/macos/Whiteboard.app",
);
await fs.access(app);
const keychain = process.env.APPLE_KEYCHAIN_PATH
  ? ["--keychain", process.env.APPLE_KEYCHAIN_PATH]
  : [];
const targets = [
  [path.join(app, "Contents/Resources/runtime/native/recognize"), []],
  [
    path.join(app, "Contents/MacOS/whiteboard-node"),
    ["--entitlements", "src-tauri/entitlements/node.plist"],
  ],
  [app, []],
];
for (const [target, entitlements] of targets) {
  execFileSync(
    "codesign",
    [
      "--force",
      "--timestamp",
      "--options",
      "runtime",
      "--sign",
      identity,
      ...keychain,
      ...entitlements,
      target,
    ],
    { stdio: "inherit" },
  );
  execFileSync("codesign", ["--verify", "--strict", target], {
    stdio: "inherit",
  });
  const details = spawnSync("codesign", ["--display", "--verbose=4", target], {
    encoding: "utf8",
  });
  const team = identity.match(/\(([A-Z0-9]+)\)$/)?.[1];
  if (
    details.status !== 0 ||
    !details.stderr.includes(`TeamIdentifier=${team}`) ||
    !details.stderr.includes("runtime") ||
    !details.stderr.includes("Timestamp=")
  )
    throw new Error(
      `Missing Developer ID, hardened runtime or timestamp: ${target}`,
    );
}
execFileSync("codesign", ["--verify", "--deep", "--strict", app], {
  stdio: "inherit",
});
console.log(
  "Signed the app, Node runtime and Vision helper with Developer ID and hardened runtime.",
);
