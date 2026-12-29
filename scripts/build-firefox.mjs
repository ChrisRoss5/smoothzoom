// Everything that is different in the Firefox version. The build makes dist-firefox/
// out of dist/ with it. The code is the same in both, and checks for features instead.
// Files in src-firefox/ replace the ones with the same name.
import { cpSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/* Each one gets the text of the file and returns the new one */
export const changes = {
  "manifest.json"(text) {
    const { background, offline_enabled, ...manifest } = JSON.parse(text);
    // Its background is a page, so it can play the sounds without another one
    manifest.permissions = manifest.permissions.filter((name) => name != "offscreen");
    const scripts = getScripts(background.service_worker);
    manifest.background = { scripts: ["sounds/sounds.js", ...scripts] };
    manifest.browser_specific_settings = {
      gecko: {
        // The same as in the first version, or it wouldn't be an update of it
        id: "kristijan.ros@gmail.com",
        // The first one with location.ancestorOrigins, see frame-messenger.ts
        strict_min_version: "148.0",
        // See store/privacy.md
        data_collection_permissions: { required: ["none"] },
      },
    };
    return JSON.stringify(manifest, null, 2);
  },
  "index.html": (text) =>
    replace(text, [
      ["The icon in the toolbar of Chrome", "The icon in the toolbar of Firefox"],
      [
        "Click the puzzle piece next to it, and then the pin next to SmoothZoom.",
        "Click the puzzle piece, right-click SmoothZoom, and choose Pin to Toolbar.",
      ],
      ["on the Chrome Web Store, or on", "on some sites of Mozilla, or on"],
      [
        /There are two ways to do it, and both have a problem: <\/div> <ul>.*?<\/ul>/,
        "Firefox has no way to do it.</div>",
      ],
    ]),
  "updated/2.0/updated.html": (text) =>
    replace(text, [
      ["Its icon in the toolbar of Chrome", "Its icon in the toolbar of Firefox"],
    ]),
};

export function convert(name) {
  if (/background.offscreen/.test(name)) return; // See above
  const own = join("src-firefox", name);
  const from = existsSync(own) ? own : join("dist", name);
  const to = join("dist-firefox", name);
  if (!existsSync(from) || statSync(from).isDirectory()) return;
  const path = name.replaceAll("\\", "/");
  const change = /^languages.*json$/.test(path) ? pickTexts : changes[path];
  mkdirSync(dirname(to), { recursive: true });
  if (change) writeFileSync(to, change(readFileSync(from, "utf8")));
  else cpSync(from, to);
}
/* The texts of the changes above have a second version in all languages, see languages.mjs */
function pickTexts(json) {
  const texts = JSON.parse(json);
  for (const key of Object.keys(texts)) {
    const [name, isFirefox] = key.split("-firefox");
    if (isFirefox == undefined) continue;
    texts[name] = texts[key];
    delete texts[key];
  }
  return JSON.stringify(texts);
}
/* Fails if a text isn't there anymore, so that it doesn't get forgotten */
function replace(text, pairs) {
  for (const [from, to] of pairs) {
    // Lines can wrap anywhere
    const source = from.source || from.replaceAll(".", "\\.");
    const pattern = new RegExp(source.replaceAll(" ", "\\s+"), "gs");
    if (!pattern.test(text)) throw new Error("Not found for Firefox: " + from);
    text = text.replaceAll(pattern, () => to);
  }
  return text;
}
/* Firefox runs the background in a page, which has no importScripts() */
function getScripts(worker) {
  const folder = worker.replace(/[^/]+$/, "");
  const code = readFileSync(join("src", worker.replace(/js$/, "ts")), "utf8");
  const imported = [...code.matchAll(/importScripts\("(.+?)"\)/g)];
  return [...imported.map(([, file]) => join(folder, file).replaceAll("\\", "/")), worker];
}
