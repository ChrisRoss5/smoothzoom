// Folders for the profiles of the browsers that the scripts start
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/* Deleted when the script ends, also by an error or Ctrl + C */
export function createTemporary() {
  removeOld();
  const path = mkdtempSync(join(tmpdir(), `smoothzoom-${process.pid}-`));
  process.once("SIGINT", () => process.exit(1));
  process.once("exit", () => remove(path));
  return path;
}
/* The browser can still be closing its files */
export function remove(path) {
  rmSync(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
/* A script that gets killed can't delete its folder, so the next one does */
function removeOld() {
  for (const name of readdirSync(tmpdir())) {
    const [, pid] = name.match(/^smoothzoom-(\d+)-\w{6}$/) || [];
    if (pid && !isRunning(+pid)) remove(join(tmpdir(), name));
  }
}
function isRunning(pid) {
  try {
    return process.kill(pid, 0); // Only asks
  } catch (error) {
    return error.code == "EPERM";
  }
}
