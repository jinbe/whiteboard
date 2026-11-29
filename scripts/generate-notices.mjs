import { promises as fs } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const sections = [
  "WHITEBOARD — THIRD-PARTY LICENSE NOTICES\n\nThis file lists dependency copyright and license notices. Some target-specific or build-time dependencies may not be present in every distribution.\n",
];
async function licenses(directory, explicit) {
  const files = (await fs.readdir(directory)).filter((name) =>
    /^(licen[cs]e|copying|notice|unlicense)([._-].*)?$/i.test(name),
  );
  if (explicit) files.push(explicit);
  const result = [];
  for (const name of new Set(files)) {
    const filename = path.resolve(directory, name);
    if ((await fs.stat(filename)).isFile())
      result.push(name + "\n" + (await fs.readFile(filename, "utf8")));
  }
  return result.join("\n\n");
}
const nodeRoot = path.dirname(path.dirname(process.execPath));
let nodeLicense;
for (const filename of [
  path.join(nodeRoot, "LICENSE"),
  path.join(nodeRoot, "share/doc/node/LICENSE"),
]) {
  try {
    nodeLicense = await fs.readFile(filename, "utf8");
    break;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
if (!nodeLicense)
  throw new Error(
    "The Node.js distribution LICENSE file is required to package its runtime.",
  );
sections.push(`Node.js ${process.version}\n${nodeLicense}`);
const lock = JSON.parse(await fs.readFile("package-lock.json", "utf8"));
for (const [location, entry] of Object.entries(lock.packages).sort()) {
  if (!location || entry.dev || entry.link) continue;
  const pkg = JSON.parse(
    await fs.readFile(path.join(location, "package.json"), "utf8"),
  );
  const text = await licenses(location);
  if (!text)
    throw new Error("Missing production dependency license: " + pkg.name);
  sections.push(
    `${pkg.name} ${pkg.version}\nLicense: ${pkg.license || entry.license || "See below"}\n${text}`,
  );
}
const triple = execFileSync("rustc", ["-vV"], { encoding: "utf8" }).match(
  /^host: (.+)$/m,
)[1];
const metadata = JSON.parse(
  execFileSync(
    "cargo",
    [
      "metadata",
      "--manifest-path",
      "src-tauri/Cargo.toml",
      "--format-version",
      "1",
      "--locked",
      "--filter-platform",
      triple,
    ],
    { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 },
  ),
);
for (const pkg of metadata.packages
  .filter((p) => p.name !== "whiteboard-desktop")
  .sort((a, b) => a.name.localeCompare(b.name))) {
  const text = await licenses(
    path.dirname(pkg.manifest_path),
    pkg.license_file,
  );
  if (!text && !pkg.license)
    throw new Error("Missing Rust dependency license: " + pkg.name);
  sections.push(
    `${pkg.name} ${pkg.version}\nLicense: ${pkg.license || "See below"}\nSource: ${pkg.repository || "https://crates.io/crates/" + pkg.name}\n${text || "License terms are declared by this crate; consult its source for the full notice."}`,
  );
}
await fs.mkdir("desktop-runtime", { recursive: true });
await fs.writeFile(
  "desktop-runtime/THIRD_PARTY_NOTICES.txt",
  sections.join("\n\n" + "=".repeat(72) + "\n\n"),
);
console.log("Dependency notices generated.");
