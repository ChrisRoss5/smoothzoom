// Builds src/ into dist/, which can be loaded in Chrome as an unpacked extension.
// Files keep their path: .ts and .scss get compiled, everything else is copied.
// dist-firefox/ is a copy of dist/ with the changes in build-firefox.mjs.
// Usage: node scripts/build.mjs [--watch]
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, watch } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { convert } from "./build-firefox.mjs";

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

// Not the folders themselves, because the browsers can have them loaded
for (const folder of ["dist", "dist-firefox"]) {
  mkdirSync(folder, { recursive: true });
  for (const name of readdirSync(folder))
    rmSync(join(folder, name), { recursive: true });
}

if (isWatch) {
  watch("src", { recursive: true }, (_event, name) => {
    const path = name && join("src", name);
    // Editors can replace files in multiple steps, and the last one counts
    if (path && existsSync(path) && !isCompiled(path)) copy(path);
  });
  watch("dist", { recursive: true }, (_event, name) => {
    try {
      if (name) convert(name);
    } catch (error) {
      console.error(error.message);
    }
  });
}
copy("src");

const watchArgs = isWatch ? ["--watch"] : [];
const exitCodes = await Promise.all([
  run("node_modules/typescript/bin/tsc", ...watchArgs, "--preserveWatchOutput"),
  run("node_modules/sass/sass.js", ...watchArgs, "--no-source-map", "src:dist"),
]);
for (const name of readdirSync("dist", { recursive: true })) convert(name);
process.exit(exitCodes.some(Boolean) ? 1 : 0);
