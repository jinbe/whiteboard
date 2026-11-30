import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
const root = await fs.mkdtemp(path.join(tmpdir(), "whiteboard-bundled-"));
const listener = createServer();
await new Promise((r) => listener.listen(0, "127.0.0.1", r));
const port = listener.address().port;
await new Promise((r) => listener.close(r));
const mac = process.platform === "darwin";
let node, runtime;
if (mac) {
  const bundle = path.resolve(
    "src-tauri/target/release/bundle/macos/Whiteboard.app/Contents",
  );
  node = path.join(bundle, "MacOS/whiteboard-node");
  runtime = path.join(bundle, "Resources/runtime");
} else {
  // Tauri leaves the unpacked .deb tree next to the package.
  const debs = path.resolve("src-tauri/target/release/bundle/deb");
  const [unpacked] = (await fs.readdir(debs, { withFileTypes: true })).filter(
    (entry) => entry.isDirectory(),
  );
  const usr = path.join(debs, unpacked.name, "data/usr");
  node = path.join(usr, "bin/whiteboard-node");
  runtime = path.join(usr, "lib/Whiteboard/runtime");
}
let child, socket;
try {
  await fs.cp(path.join(runtime, "dist"), path.join(root, "dist"), {
    recursive: true,
  });
  await fs.copyFile(
    path.join(runtime, "server.mjs"),
    path.join(root, "server.mjs"),
  );
  // Exercise the signed Vision executable, not just its presence on disk.
  if (mac) {
    await fs.mkdir(path.join(root, "native"));
    await fs.copyFile(
      path.join(runtime, "native/recognize"),
      path.join(root, "native/recognize"),
    );
    await fs.chmod(path.join(root, "native/recognize"), 0o755);
    const blank = path.join(root, "blank.png");
    await fs.writeFile(
      blank,
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6cSAAAAAASUVORK5CYII=",
        "base64",
      ),
    );
    execFileSync("sips", ["-z", "64", "64", blank], { stdio: "ignore" });
    assert.deepEqual(
      JSON.parse(
        execFileSync(path.join(root, "native/recognize"), [blank], {
          encoding: "utf8",
        }),
      ),
      [],
    );
  }
  const output = [];
  child = spawn(node, [path.join(root, "server.mjs")], {
    cwd: root,
    env: {
      ...process.env,
      WHITEBOARD_APP_ROOT: root,
      DATA_DIR: path.join(root, "data"),
      PORT: String(port),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => output.push(chunk.toString()));
  child.stderr.on("data", (chunk) => output.push(chunk.toString()));
  const deadline = Date.now() + 10000;
  while (true) {
    if (child.exitCode !== null) throw new Error(output.join(""));
    try {
      if ((await fetch(`http://localhost:${port}/api/health`)).ok) break;
    } catch {}
    if (Date.now() > deadline)
      throw new Error("Bundled server did not start: " + output.join(""));
    await new Promise((r) => setTimeout(r, 30));
  }
  assert.equal(
    (await (await fetch(`http://localhost:${port}/api/health`)).json()).service,
    "whiteboard",
  );
  assert.equal((await fetch(`http://localhost:${port}`)).status, 200);
  assert.equal(
    (await (await fetch(`http://localhost:${port}/api/info`)).json()).ocrApple,
    mac,
  );
  socket = new WebSocket(`ws://localhost:${port}/sync`);
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Bundled WebSocket did not save")),
      5000,
    );
    socket.on("message", (raw) => {
      const message = JSON.parse(raw);
      if (message.type === "snapshot")
        socket.send(
          JSON.stringify({
            type: "commit",
            id: "desktop-check",
            upserts: [
              {
                id: "text",
                type: "text",
                x: 5,
                y: 5,
                w: 100,
                h: 30,
                color: "#303b35",
                width: 1,
                text: "Saved from packaged runtime",
              },
            ],
            removes: [],
          }),
        );
      if (message.type === "delta") {
        clearTimeout(timer);
        resolve();
      }
    });
  });
  assert.equal(
    JSON.parse(
      await fs.readFile(path.join(root, "data/boards/default.json"), "utf8"),
    ).nodes[0].text,
    "Saved from packaged runtime",
  );
  console.log(
    `Bundled runtime passed: starts without node_modules, serves the UI${mac ? ", runs Apple Vision" : ""}, syncs and saves changes.`,
  );
} finally {
  socket?.terminate();
  if (child && child.exitCode === null) {
    const stopped = new Promise((r) => child.once("exit", r));
    child.kill("SIGTERM");
    await stopped;
  }
  await fs.rm(root, { recursive: true, force: true });
}
