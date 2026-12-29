// Builds src/ into dist/, which can be loaded in Chrome as an unpacked extension.
// Files keep their path: .ts and .scss get compiled, everything else is copied.
// The popup gets one file with all of its scripts, see packPopup().
// dist-firefox/ is a copy of dist/ with the changes in build-firefox.mjs.
// Usage: node scripts/build.mjs [--watch]
import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  watch,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { convert } from "./build-firefox.mjs";
import { packLanguages, writeEnglish } from "./languages.mjs";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const isWatch = process.argv.includes("--watch");
const isCompiled = (path) => /\.(ts|scss)$/.test(path);
const copy = (path) =>
  cpSync(path, path.replace(/^src/, "dist"), {
    recursive: true,
    filter: (file) => !isCompiled(file) && !file.endsWith(".md"),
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
    if (/\.(html|ts|json)$/.test(name)) updateLanguages();
    if (/popup\.html$|(cat|smooth-zoom)\.svg$/.test(name)) packPopup();
  });
  watch("dist", { recursive: true }, (_event, name) => {
    try {
      if (name && /languages.texts\.js$/.test(name)) packLanguages();
      if (name && isInPopup(name)) packPopup();
      if (name) convert(name);
    } catch (error) {
      console.error(error.message);
    }
  });
}
writeEnglish();
copy("src");

const watchArgs = isWatch ? ["--watch"] : [];
const exitCodes = await Promise.all([
  run("node_modules/typescript/bin/tsc", ...watchArgs, "--preserveWatchOutput"),
  run("node_modules/sass/sass.js", ...watchArgs, "--no-source-map", "src:dist"),
]);
packLanguages();
packPopup();
for (const name of readdirSync("dist", { recursive: true })) convert(name);
process.exit(exitCodes.some(Boolean) ? 1 : 0);

function updateLanguages() {
  try {
    writeEnglish();
    packLanguages();
  } catch (error) {
    console.error(error.message);
  }
}
/* Browsers show the popup once all of its files are loaded, and each one takes time. So
its scripts become a single file, and the cat and the logo go right into the page. */
function packPopup() {
  const html = readFileSync("src/popup/popup.html", "utf8");
  const scripts = getPopupScripts(html);
  // While watching, they get compiled one after the other
  if (!scripts.every((path) => existsSync(path))) return;
  const code = scripts.map((path) => readFileSync(path, "utf8")).join("\n");
  writeFileSync("dist/popup/all.js", code);
  const packed = html
    .replace(/<use href="..\/img\/(.+?)#(.+?)" \/>/g, (_, file, id) => getPart(file, id))
    .replace(/<script [^]*<\/script>/, '<script src="all.js"></script>');
  writeFileSync("dist/popup/popup.html", packed);
}
function getPart(file, id) {
  const svg = readFileSync("src/img/" + file, "utf8");
  return svg.match(new RegExp(`<g id="${id}"[^]*?\\n  </g>`))[0];
}
function getPopupScripts(html) {
  const sources = [...html.matchAll(/<script src="(.+?)"/g)];
  return sources.map(([, source]) => join("dist/popup", source));
}
function isInPopup(name) {
  const html = readFileSync("src/popup/popup.html", "utf8");
  return getPopupScripts(html).includes(join("dist", name));
}
