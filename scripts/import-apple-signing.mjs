// Runs only on GitHub's disposable macOS release runners.
import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

if (process.env.GITHUB_ACTIONS !== "true" || !process.env.RUNNER_TEMP)
  throw new Error(
    "Import signing credentials only on a GitHub Actions runner.",
  );
for (const name of [
  "APPLE_CERTIFICATE",
  "APPLE_CERTIFICATE_PASSWORD",
  "APPLE_API_PRIVATE_KEY",
  "APPLE_API_KEY",
  "APPLE_API_ISSUER",
])
  if (!process.env[name])
    throw new Error(`Missing release environment secret: ${name}`);
const directory = await fs.mkdtemp(
  path.join(process.env.RUNNER_TEMP, "whiteboard-signing-"),
);
await fs.chmod(directory, 0o700);
const keychain = path.join(
  process.env.RUNNER_TEMP,
  "whiteboard-signing.keychain-db",
);
const certificate = path.join(directory, "identity.p12");
const key = path.join(directory, "notarization.p8");
const password = randomBytes(32).toString("hex");
let stage = "writing temporary credential files";
const run = (command, args) => {
  stage = `${command} ${args[0]}`;
  return execFileSync(command, args, { stdio: ["ignore", "pipe", "pipe"] });
};
try {
  await fs.writeFile(
    certificate,
    Buffer.from(process.env.APPLE_CERTIFICATE, "base64"),
    { mode: 0o600 },
  );
  await fs.writeFile(key, process.env.APPLE_API_PRIVATE_KEY, { mode: 0o600 });
  run("security", ["create-keychain", "-p", password, keychain]);
  run("security", ["set-keychain-settings", "-lut", "21600", keychain]);
  run("security", ["unlock-keychain", "-p", password, keychain]);
  run("security", [
    "import",
    certificate,
    "-k",
    keychain,
    "-P",
    process.env.APPLE_CERTIFICATE_PASSWORD,
    "-T",
    "/usr/bin/codesign",
  ]);
  run("security", [
    "set-key-partition-list",
    "-S",
    "apple-tool:,apple:,codesign:",
    "-s",
    "-k",
    password,
    keychain,
  ]);
  const search = run("security", ["list-keychains", "-d", "user"])
    .toString()
    .matchAll(/"([^"]+)"/g);
  run("security", [
    "list-keychains",
    "-d",
    "user",
    "-s",
    keychain,
    ...Array.from(search, (match) => match[1]),
  ]);
  run("xcrun", [
    "notarytool",
    "store-credentials",
    "whiteboard",
    "--key",
    key,
    "--key-id",
    process.env.APPLE_API_KEY,
    "--issuer",
    process.env.APPLE_API_ISSUER,
    "--keychain",
    keychain,
  ]);
  await fs.appendFile(
    process.env.GITHUB_ENV,
    `APPLE_KEYCHAIN_PATH=${keychain}\nNOTARY_PROFILE=whiteboard\n`,
  );
  console.log("Imported Developer ID and validated notarization credentials.");
} catch {
  // execFileSync error objects include argv; never print credential-bearing arguments.
  throw new Error(
    `Could not import Apple signing credentials during ${stage}. Check the release environment secrets.`,
  );
} finally {
  await fs.rm(directory, { recursive: true, force: true });
}
