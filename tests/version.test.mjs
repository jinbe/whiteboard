import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  bumpVersion,
  readVersions,
  validateVersions,
} from "../scripts/version.mjs";
async function fixture() {
  const root = await fs.mkdtemp(path.join(tmpdir(), "whiteboard-version-"));
  await fs.mkdir(path.join(root, "src-tauri"));
  for (const [file, value] of Object.entries({
    "package.json": { name: "whiteboard", version: "0.1.0", license: "MIT" },
    "package-lock.json": {
      version: "0.1.0",
      packages: { "": { version: "0.1.0" } },
    },
    "src-tauri/tauri.conf.json": { version: "0.1.0" },
  }))
    await fs.writeFile(path.join(root, file), JSON.stringify(value));
  await fs.writeFile(
    path.join(root, "src-tauri/Cargo.toml"),
    '[package]\nname = "whiteboard-desktop"\nversion = "0.1.0"\n',
  );
  await fs.writeFile(
    path.join(root, "src-tauri/Cargo.lock"),
    'version = 4\n\n[[package]]\nname = "dependency"\nversion = "2.0.0"\n\n[[package]]\nname = "whiteboard-desktop"\nversion = "0.1.0"\n',
  );
  return root;
}
test("version bumps synchronize npm, Tauri and Cargo without changing dependency versions", async () => {
  const root = await fixture();
  try {
    assert.equal(await bumpVersion(root, "patch"), "0.1.1");
    assert.equal(validateVersions(await readVersions(root), "v0.1.1"), "0.1.1");
    assert.match(
      await fs.readFile(path.join(root, "src-tauri/Cargo.lock"), "utf8"),
      /name = "dependency"\nversion = "2.0.0"/,
    );
    assert.equal(
      JSON.parse(await fs.readFile(path.join(root, "package.json"), "utf8"))
        .license,
      "MIT",
    );
    assert.equal(await bumpVersion(root, "minor"), "0.2.0");
    assert.equal(await bumpVersion(root, "0.3.0-beta.1"), "0.3.0-beta.1");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
test("invalid versions, mismatched manifests, release tags, and downgrades are rejected", async () => {
  const root = await fixture();
  try {
    const versions = await readVersions(root);
    assert.throws(
      () => validateVersions({ ...versions, cargo: "0.2.0" }),
      /agree/,
    );
    assert.throws(() => validateVersions(versions, "v0.9.0"), /must match/);
    assert.throws(
      () =>
        validateVersions(
          Object.fromEntries(Object.keys(versions).map((k) => [k, "01.2.3"])),
        ),
      /SemVer/,
    );
    await assert.rejects(bumpVersion(root, "0.0.9"), /greater/);
    await assert.rejects(bumpVersion(root, "banana"), /SemVer/);
    assert.equal((await readVersions(root)).package, "0.1.0");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
