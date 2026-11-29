import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { initializeStorage } from "../server/storage.mjs";

test("desktop storage copies existing boards and attachments without changing the originals", async () => {
  const root = await fs.mkdtemp(path.join(tmpdir(), "whiteboard-migration-"));
  try {
    const legacy = path.join(root, "project", "data"),
      destination = path.join(
        root,
        "Application Support",
        "Whiteboard",
        "data",
      );
    await fs.mkdir(path.join(legacy, "boards"), { recursive: true });
    await fs.mkdir(path.join(legacy, "files"));
    const board = JSON.stringify({ name: "Existing board", nodes: [] });
    await fs.writeFile(path.join(legacy, "boards", "default.json"), board);
    await fs.writeFile(
      path.join(legacy, "files", "reference.png"),
      "image bytes",
    );
    await initializeStorage(destination, legacy);
    assert.equal(
      await fs.readFile(
        path.join(destination, "boards", "default.json"),
        "utf8",
      ),
      board,
    );
    assert.equal(
      await fs.readFile(
        path.join(destination, "files", "reference.png"),
        "utf8",
      ),
      "image bytes",
    );
    assert.equal(
      await fs.readFile(path.join(legacy, "boards", "default.json"), "utf8"),
      board,
    );
    await fs.writeFile(
      path.join(destination, "boards", "default.json"),
      "newer version",
    );
    await initializeStorage(destination, legacy);
    assert.equal(
      await fs.readFile(
        path.join(destination, "boards", "default.json"),
        "utf8",
      ),
      "newer version",
      "later launches never overwrite app data with the old project copy",
    );
    assert.equal(
      (await fs.readdir(path.dirname(destination))).some((n) =>
        n.includes(".migrating-"),
      ),
      false,
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
test("fresh installations create writable storage without needing a project directory", async () => {
  const root = await fs.mkdtemp(path.join(tmpdir(), "whiteboard-fresh-"));
  try {
    await initializeStorage(
      path.join(root, "data"),
      path.join(root, "missing"),
    );
    assert.deepEqual((await fs.readdir(path.join(root, "data"))).sort(), [
      "boards",
      "files",
    ]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
