import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { generateHomebrewManifest } from "../scripts/generate-homebrew-manifest.mjs";

async function fixture(run) {
  const root = await fs.mkdtemp(path.join(tmpdir(), "whiteboard-homebrew-"));
  try {
    for (const architecture of ["apple-silicon", "intel"]) {
      const stem = `Whiteboard-0.1.1-macos-${architecture}`,
        name = stem + ".zip",
        content = Buffer.from(architecture);
      const sha256 = createHash("sha256").update(content).digest("hex");
      await fs.writeFile(path.join(root, name), content);
      await fs.writeFile(
        path.join(root, stem + ".json"),
        JSON.stringify({
          schemaVersion: 1,
          version: "0.1.1",
          architecture,
          name,
          sha256,
          notarized: true,
          teamId: "Y35XDMQK6U",
        }),
      );
      await fs.writeFile(
        path.join(root, `SHA256SUMS-macos-${architecture}.txt`),
        `${sha256}  ${name}\n`,
      );
    }
    await run(root);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}
test("Homebrew metadata binds both notarized architectures to exact versioned archives", async () =>
  fixture(async (root) => {
    const manifest = await generateHomebrewManifest(root, "0.1.1");
    assert.deepEqual(Object.keys(manifest.artifacts), ["arm64", "x64"]);
    assert.match(
      manifest.artifacts.arm64.url,
      /v0\.1\.1\/Whiteboard-0\.1\.1-macos-apple-silicon\.zip$/,
    );
    assert.deepEqual(
      JSON.parse(
        await fs.readFile(path.join(root, "whiteboard-homebrew.json")),
      ),
      manifest,
    );
  }));
test("unsigned builds, wrong signer and mixed versions cannot become a Homebrew release", async () =>
  fixture(async (root) => {
    const file = path.join(root, "Whiteboard-0.1.1-macos-intel.json");
    const original = JSON.parse(await fs.readFile(file));
    for (const change of [
      { notarized: false },
      { teamId: "OTHER" },
      { version: "0.1.0" },
      { name: "another.zip" },
    ]) {
      await fs.writeFile(file, JSON.stringify({ ...original, ...change }));
      await assert.rejects(
        generateHomebrewManifest(root, "0.1.1"),
        /verified, notarized/,
      );
    }
  }));
test("changed ZIP contents and stale checksum files are rejected", async () =>
  fixture(async (root) => {
    const zip = path.join(root, "Whiteboard-0.1.1-macos-apple-silicon.zip");
    await fs.writeFile(zip, "modified archive");
    await assert.rejects(generateHomebrewManifest(root, "0.1.1"), /checksum/);
    await fs.writeFile(zip, "apple-silicon");
    await fs.writeFile(
      path.join(root, "SHA256SUMS-macos-intel.txt"),
      "stale checksum",
    );
    await assert.rejects(generateHomebrewManifest(root, "0.1.1"), /checksum/);
  }));
