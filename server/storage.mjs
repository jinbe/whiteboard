import { promises as fs } from "node:fs";
import path from "node:path";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
export const APP_ID = "local.steve.whiteboard";
export function defaultDataDir() {
  const base =
    process.platform === "darwin"
      ? path.join(homedir(), "Library", "Application Support")
      : process.platform === "win32"
        ? process.env.APPDATA || path.join(homedir(), "AppData", "Roaming")
        : process.env.XDG_DATA_HOME || path.join(homedir(), ".local", "share");
  return path.join(base, APP_ID, "data");
}
export async function initializeStorage(destination, legacy) {
  if (legacy && path.resolve(legacy) !== path.resolve(destination)) {
    let destinationExists = true;
    try {
      await fs.access(destination);
    } catch (error) {
      if (error.code === "ENOENT") destinationExists = false;
      else throw error;
    }
    let legacyExists = false;
    try {
      legacyExists = (await fs.stat(legacy)).isDirectory();
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (!destinationExists && legacyExists) {
      const staged = destination + ".migrating-" + randomUUID();
      await fs.mkdir(path.dirname(destination), { recursive: true });
      try {
        await fs.cp(legacy, staged, { recursive: true, errorOnExist: true });
        await fs.rename(staged, destination);
      } catch (error) {
        await fs.rm(staged, { recursive: true, force: true });
        throw error;
      }
    }
  }
  await fs.mkdir(path.join(destination, "files"), { recursive: true });
  await fs.mkdir(path.join(destination, "boards"), { recursive: true });
  return destination;
}
