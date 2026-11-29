import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import semver from "semver";

export async function readVersions(root) {
  const pkg = JSON.parse(
    await fs.readFile(path.join(root, "package.json"), "utf8"),
  );
  const lock = JSON.parse(
    await fs.readFile(path.join(root, "package-lock.json"), "utf8"),
  );
  const tauri = JSON.parse(
    await fs.readFile(path.join(root, "src-tauri/tauri.conf.json"), "utf8"),
  );
  const cargo = await fs.readFile(
    path.join(root, "src-tauri/Cargo.toml"),
    "utf8",
  );
  const cargoLock = await fs.readFile(
    path.join(root, "src-tauri/Cargo.lock"),
    "utf8",
  );
  return {
    package: pkg.version,
    npmLock: lock.version,
    npmRoot: lock.packages[""].version,
    tauri: tauri.version,
    cargo: cargo.match(/\[package\][\s\S]*?\nversion\s*=\s*"([^"]+)"/)?.[1],
    cargoLock: cargoLock.match(
      /\[\[package\]\]\nname = "whiteboard-desktop"\nversion = "([^"]+)"/,
    )?.[1],
  };
}
export function validateVersions(versions, tag) {
  const version = versions.package;
  if (
    semver.valid(version) !== version ||
    Object.values(versions).some((v) => v !== version)
  )
    throw new Error(
      "Versions must be valid SemVer and agree in package.json, package-lock.json, Tauri, Cargo.toml and Cargo.lock: " +
        JSON.stringify(versions),
    );
  if (tag && tag !== "v" + version)
    throw new Error(`Release tag ${tag} must match v${version}.`);
  return version;
}
export async function bumpVersion(root, input) {
  const current = validateVersions(await readVersions(root));
  const next = ["major", "minor", "patch"].includes(input)
    ? semver.inc(current, input)
    : semver.valid(input);
  if (!next || !semver.gt(next, current))
    throw new Error(
      "Choose major, minor, patch, or a valid SemVer greater than " +
        current +
        ".",
    );
  for (const name of [
    "package.json",
    "package-lock.json",
    "src-tauri/tauri.conf.json",
  ]) {
    const filename = path.join(root, name),
      value = JSON.parse(await fs.readFile(filename, "utf8"));
    value.version = next;
    if (name === "package-lock.json") value.packages[""].version = next;
    await fs.writeFile(filename, JSON.stringify(value, null, 2) + "\n");
  }
  const cargoFile = path.join(root, "src-tauri/Cargo.toml");
  await fs.writeFile(
    cargoFile,
    (await fs.readFile(cargoFile, "utf8")).replace(
      /(\[package\][\s\S]*?\nversion\s*=\s*")[^"]+(")/,
      "$1" + next + "$2",
    ),
  );
  const lockFile = path.join(root, "src-tauri/Cargo.lock");
  await fs.writeFile(
    lockFile,
    (await fs.readFile(lockFile, "utf8")).replace(
      /(\[\[package\]\]\nname = "whiteboard-desktop"\nversion = ")[^"]+(")/,
      "$1" + next + "$2",
    ),
  );
  validateVersions(await readVersions(root));
  return next;
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  try {
    const command = process.argv[2] || "check";
    if (command === "check") {
      const tag =
        process.env.GITHUB_REF_TYPE === "tag"
          ? process.env.GITHUB_REF_NAME
          : undefined;
      console.log(
        "Version " +
          validateVersions(await readVersions(root), tag) +
          " is synchronized.",
      );
    } else if (command === "bump")
      console.log(
        "Updated all manifests to " +
          (await bumpVersion(root, process.argv[3])) +
          ". Commit the changes, then tag v" +
          (await readVersions(root)).package +
          ".",
      );
    else
      throw new Error(
        "Usage: node scripts/version.mjs check | bump <major|minor|patch|version>",
      );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
