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
const triple = execFileSync("rustc", ["-vV"], { encoding: "utf8" }).match(
  /^host: (.+)$/m,
)[1];
let child, socket;
try {
  await fs.cp("dist", path.join(root, "dist"), { recursive: true });
  await fs.mkdir(path.join(root, "native"));
  await fs.copyFile("native/recognize", path.join(root, "native/recognize"));
  await fs.chmod(path.join(root, "native/recognize"), 0o755);
  await fs.copyFile(
    "desktop-runtime/server.mjs",
    path.join(root, "server.mjs"),
  );
  const output = [];
  child = spawn(
    path.resolve("src-tauri/binaries/whiteboard-node-" + triple),
    [path.join(root, "server.mjs")],
    {
      cwd: root,
      env: {
        ...process.env,
        WHITEBOARD_APP_ROOT: root,
        DATA_DIR: path.join(root, "data"),
        PORT: String(port),
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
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
    true,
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
    "Bundled runtime passed: starts without node_modules, serves the UI, finds Apple Vision, syncs and saves changes.",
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
