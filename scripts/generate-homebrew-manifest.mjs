import { promises as fs } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { readVersions, validateVersions } from "./version.mjs";

export async function generateHomebrewManifest(directory, version) {
  const architectures = { arm64: "apple-silicon", x64: "intel" };
  const artifacts = {};
  for (const [cpu, architecture] of Object.entries(architectures)) {
    const stem = `Whiteboard-${version}-macos-${architecture}`;
    const receipt = JSON.parse(
      await fs.readFile(path.join(directory, stem + ".json"), "utf8"),
    );
    if (
      receipt.schemaVersion !== 1 ||
      receipt.version !== version ||
      receipt.architecture !== architecture ||
      receipt.name !== stem + ".zip" ||
      receipt.notarized !== true ||
      receipt.teamId !== "Y35XDMQK6U"
    )
      throw new Error(
        `A verified, notarized ${architecture} build is required for Homebrew.`,
      );
    const sha256 = createHash("sha256")
      .update(await fs.readFile(path.join(directory, receipt.name)))
      .digest("hex");
    const checksum = await fs.readFile(
      path.join(directory, `SHA256SUMS-macos-${architecture}.txt`),
      "utf8",
    );
    if (
      receipt.sha256 !== sha256 ||
      checksum.trim() !== `${sha256}  ${receipt.name}`
    )
      throw new Error(
        `Homebrew archive checksum does not match: ${architecture}.`,
      );
    artifacts[cpu] = {
      url: `https://github.com/sirsjg/whiteboard/releases/download/v${version}/${receipt.name}`,
      sha256,
    };
  }
  const manifest = {
    schemaVersion: 1,
    version,
    minimumMacOS: "13.5",
    notarized: true,
    teamId: "Y35XDMQK6U",
    artifacts,
  };
  await fs.writeFile(
    path.join(directory, "whiteboard-homebrew.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  return manifest;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const version = validateVersions(await readVersions(process.cwd()));
  await generateHomebrewManifest(path.resolve("release-assets"), version);
  console.log(
    `Verified both notarized archives and generated Homebrew metadata for ${version}.`,
  );
}
