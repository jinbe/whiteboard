import { build } from "esbuild";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
const root = fileURLToPath(new URL("../", import.meta.url));
if (!["darwin", "linux"].includes(process.platform))
  throw new Error("This desktop build targets macOS and Linux.");
const triple = execFileSync("rustc", ["-vV"], { encoding: "utf8" }).match(
  /^host: (.+)$/m,
)?.[1];
if (!triple) throw new Error("Cannot determine the Rust target.");
if (process.platform === "linux") {
  // Distro packages often link a shared libnode that the app would not ship.
  const libraries = [
    ...execFileSync("readelf", ["-d", process.execPath], {
      encoding: "utf8",
    }).matchAll(/\(NEEDED\).*\[(.+)\]/g),
  ].map((match) => match[1]);
  if (
    libraries.some(
      (name) =>
        !/^(ld-linux.*|lib(c|m|dl|pthread|rt|stdc\+\+|gcc_s)\.so(\.\d+)*)$/.test(
          name,
        ),
    )
  )
    throw new Error(
      "Node depends on external libraries. Use an official Node.js Linux build for this build.",
    );
} else {
  const libraries = execFileSync("otool", ["-L", process.execPath], {
    encoding: "utf8",
  })
    .trim()
    .split("\n")
    .slice(1);
  if (
    libraries.some(
      (line) => !/^\s*(\/usr\/lib\/|\/System\/Library\/)/.test(line),
    )
  )
    throw new Error(
      "Node depends on external libraries. Use an official Node.js macOS installation for this build.",
    );
}
await fs.mkdir(path.join(root, "src-tauri/binaries"), { recursive: true });
await fs.mkdir(path.join(root, "desktop-runtime"), { recursive: true });
const runtime = path.join(root, "src-tauri/binaries/whiteboard-node-" + triple);
await fs.copyFile(process.execPath, runtime);
await fs.chmod(runtime, 0o755);
await build({
  entryPoints: [path.join(root, "server/index.mjs")],
  outfile: path.join(root, "desktop-runtime/server.mjs"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  minify: true,
  external: ["vite", "bufferutil", "utf-8-validate"],
  banner: {
    js: 'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);',
  },
});
await fs.writeFile(
  path.join(root, "desktop-runtime/build-info.json"),
  JSON.stringify({ legacyDataDir: path.join(root, "data") }, null, 2),
);
console.log("Desktop runtime prepared for " + triple);
