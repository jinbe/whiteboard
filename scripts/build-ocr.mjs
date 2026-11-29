import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
if (process.platform !== "darwin") {
  console.log(
    "Apple Vision recognition requires macOS. Drawing works on every platform.",
  );
  process.exit(0);
}
const root = fileURLToPath(new URL("../", import.meta.url));
console.log("Building local Apple Vision recognizer…");
const result = spawnSync(
  "swiftc",
  [
    "-O",
    ...(process.env.MACOSX_DEPLOYMENT_TARGET
      ? [
          "-target",
          `${process.arch === "arm64" ? "arm64" : "x86_64"}-apple-macosx${process.env.MACOSX_DEPLOYMENT_TARGET}`,
        ]
      : []),
    root + "native/recognize.swift",
    "-o",
    root + "native/recognize",
  ],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
