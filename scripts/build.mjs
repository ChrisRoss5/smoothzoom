// Builds src/ into dist/, which can be loaded in Chrome as an unpacked extension.
// Files keep their path: .ts and .scss get compiled, everything else is copied.
// Usage: node scripts/build.mjs [--watch]
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, watch } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const isWatch = process.argv.includes("--watch");
const isCompiled = (path) => /\.(ts|scss)$/.test(path);
const copy = (path) =>
  cpSync(path, path.replace(/^src/, "dist"), {
    recursive: true,
    filter: (file) => !isCompiled(file),
  });
const run = (script, ...args) =>
  new Promise((resolve) => {
    const options = { stdio: "inherit" };
    const child = spawn(process.execPath, [script, ...args], options);
    child.on("exit", resolve);
  });

// Not the folder itself, because Chrome can have it loaded
mkdirSync("dist", { recursive: true });
for (const name of readdirSync("dist"))
  rmSync(join("dist", name), { recursive: true });
copy("src");

if (isWatch)
  watch("src", { recursive: true }, (_event, name) => {
    const path = name && join("src", name);
    // Editors can replace files in multiple steps, and the last one counts
    if (path && existsSync(path) && !isCompiled(path)) copy(path);
  });

const watchArgs = isWatch ? ["--watch"] : [];
const exitCodes = await Promise.all([
  run("node_modules/typescript/bin/tsc", ...watchArgs, "--preserveWatchOutput"),
  run("node_modules/sass/sass.js", ...watchArgs, "--no-source-map", "src:dist"),
]);
process.exit(exitCodes.some(Boolean) ? 1 : 0);
