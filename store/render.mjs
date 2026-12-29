// Renders the images for the store into store/images/, and the ones for the readme into
// store/readme/, with the real extension from dist/ in the installed Chrome (or the one in
// CHROME). Also src/img/share.jpg, the preview of zoom.k1k1.dev in messengers.
// Usage: node store/render.mjs [--skip-animation]
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { openChrome } from "../scripts/chrome.mjs";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const { max, ceil, exp, log, round } = Math;
const size = { width: 1280, height: 800 };
const images = "store/images/";
const readme = "store/readme/";

/* Server. Extensions don't run in local files by default. */

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml" };
const server = createServer(({ url }, response) => {
  const path = normalize("." + new URL(url, "http://localhost").pathname);
  if (path.startsWith("..") || !existsSync(path) || !types[extname(path)])
    return response.writeHead(404).end();
  response.writeHead(200, { "Content-Type": types[extname(path)] });
  response.end(readFileSync(path));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const source = `http://127.0.0.1:${server.address().port}/store/source/`;

/* The real popup, with some of its options changed. It gets opened next to the
page, so that it shows the option for the current site. */
async function capturePopup(worker) {
  const options = {
    outlineColor: "#21a0ff",
    customBackground: true,
    backgroundColor: "#0b1530",
    backgroundCorners: 30,
    backgroundGlow: 40,
    playSounds: true, // Shows its settings
  };
  const created = chrome.waitFor(
    ({ method, params }) =>
      method == "Target.targetInfoChanged" && params.targetInfo.url.endsWith("popup.html")
  );
  const tabId = await worker.evaluate(`(async () => {
    await chrome.storage.sync.set(${JSON.stringify(options)});
    const [{ windowId }] = await chrome.tabs.query({ url: "${source.replace(/:\d+/, "")}*" });
    const tab = { url: "popup/popup.html", active: false, windowId };
    return (await chrome.tabs.create(tab)).id;
  })()`);
  const { targetInfo } = (await created).params;
  const popup = await attach(targetInfo.targetId, { width: 356, height: 600, deviceScaleFactor: 4 });
  await popup.evaluate(`new Promise((resolve) => {
    const check = () => {
      const isReady = document.querySelector("#content")?.classList.contains("ready");
      if (isReady && !document.querySelector("#site").style.display) resolve();
    };
    new MutationObserver(check).observe(document, { subtree: true, childList: true, attributes: true });
    check();
  })`);
  await worker.evaluate(`chrome.tabs.update(${tabId}, { active: true }).then(() => 1)`);
  const area = await popup.evaluate(
    `document.querySelector("#popup").getBoundingClientRect().toJSON()`
  );
  await popup.capture("store/source/popup.png", area);
  // For the readme: high enough for the whole list, with a warning as an example
  await popup.send("Emulation.setDeviceMetricsOverride",
    { width: 356, height: 1000, deviceScaleFactor: 2, mobile: false });
  const fullArea = await popup.evaluate(`(async () => {
    const find = (selector) => document.querySelector(selector);
    find("#popup").style.maxHeight = find("#list").style.maxHeight = "none";
    find(".gestures-warning").hidden = false;
    // The list notices its new size after the next frame
    for (let i = 0; i < 3; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    return find("#popup").getBoundingClientRect().toJSON();
  })()`);
  await popup.capture(readme + "popup.png", fullArea);
  await worker.evaluate("chrome.storage.sync.set({ playSounds: false })");
  await worker.evaluate(`chrome.tabs.remove(${tabId}).then(() => 1)`);
}

/* Zooming. Everything goes through the real extension: the right button is held
and the wheel turns, and the option "Strength" decides how far each step goes. */

let contentScript = 0;
let zoom = 1;
let strength = 0;
/* Opens the page again, which also ends the zoom */
async function openPage() {
  const created = page.waitFor(
    ({ method, params }) =>
      method == "Runtime.executionContextCreated" && params.context.origin.endsWith(id)
  );
  await page.open(source + "page.html");
  contentScript = (await created).params.context.id;
  zoom = 1;
}
async function setOptions(options) {
  // The extension added its listener first, so it already knows them
  await page.evaluate(
    `new Promise((resolve, reject) => {
      chrome.storage.onChanged.addListener(function listener() {
        chrome.storage.onChanged.removeListener(listener);
        resolve();
      });
      chrome.storage.sync.set(${JSON.stringify(options)}).catch(reject);
    })`,
    contentScript
  );
}
function sendMouse(type, { x, y }, options = {}) {
  const event = { type, x, y, button: "right", buttons: 2, ...options };
  return page.send("Input.dispatchMouseEvent", event);
}
/* Each step can be this many times bigger or smaller than needed, because Chrome
allows only 120 changes of the options per minute */
async function zoomTo(target, getView, tolerance = 1) {
  const steps = ceil((target - zoom) / 4 - 1e-6);
  const step = max(0.05, (target - zoom) / steps);
  if (max(step / strength, strength / step) > tolerance) {
    strength = step;
    // The opposite of getStrength() in popup.ts
    const value = step < 1 ? (step - 0.25) / 1.5 : 0.5 + (step - 1) / 6;
    await setOptions({ strength: value });
  }
  for (let i = 0; i < steps; i++)
    await sendMouse("mouseWheel", getCursor(getView(target), target), { deltaX: 0, deltaY: -100 });
  const transform = "getComputedStyle(document.documentElement).transform";
  zoom = await page.evaluate(`new DOMMatrix(${transform}).a`);
  // What is in view follows the cursor, which can be between two pixels here
  const cursor = getCursor(getView(zoom), zoom);
  await sendMouse("mouseMoved", cursor);
  return cursor;
}
/* Where the cursor has to be, so that the view starts at this point of the page */
function getCursor({ x, y }, zoom) {
  return { x: (x * zoom) / (zoom - 1), y: (y * zoom) / (zoom - 1) };
}
/* Where the scenes start on the page, and how much they have to be zoomed */
async function getStops() {
  const holes = await page.evaluate(
    `[...document.querySelectorAll("template")].map(({ dataset }) => ({ ...dataset }))`
  );
  const stops = [{ x: 0, y: 0, zoom: 1 }];
  for (const { x, y, ratio } of holes) {
    const last = stops.at(-1);
    stops.push({
      x: last.x + x / last.zoom,
      y: last.y + y / last.zoom,
      zoom: last.zoom * ratio,
    });
  }
  return stops;
}

/* The zoom goes through all scenes until it's at the first one again */
async function captureAnimation(stops) {
  const frames = [];
  const folder = join(temporary, "frames");
  mkdirSync(folder);
  const save = async (seconds, cursor, turn) => {
    await page.evaluate(`showCursor(${cursor.x}, ${cursor.y}, ${turn})`);
    const name = frames.length / 2 + ".png";
    await page.capture(join(folder, name));
    frames.push(`file ${name}`, `duration ${seconds}`);
  };
  const smooth = (x) => x * x * (3 - 2 * x);
  const perSecond = 25;

  /* The point that stays in its place until the next scene. The real cursor only
  moves by a fraction of a pixel after the first one, because the page is already
  so big, and it would look like the zoom goes somewhere else. */
  const centers = stops.slice(1).map((to, i) => {
    const from = stops[i];
    const ratio = to.zoom / from.zoom;
    const getCenter = (key) => ((to[key] - from[key]) * from.zoom * ratio) / (ratio - 1);
    return { x: getCenter("x"), y: getCenter("y") };
  });
  let turn = 0;
  const moveCursor = async (from, to, pause) => {
    for (let i = 0; i <= 12; i++) {
      const x = from.x + (to.x - from.x) * smooth(i / 12);
      const y = from.y + (to.y - from.y) * smooth(i / 12);
      await save(i % 12 ? 1 / perSecond : pause, { x, y }, turn);
    }
  };

  // From where the cursor is at the end to where it is at the start
  await moveCursor(centers.at(-1), centers[0], 0.6);
  await page.evaluate("hideCursor()"); // It would otherwise be zoomed too
  await sendMouse("mousePressed", centers[0], { clickCount: 1 });
  for (let i = 1; i < stops.length; i++) {
    const [from, to] = [stops[i - 1], stops[i]];
    const depth = log(to.zoom / from.zoom);
    const count = round(16 + 16 * depth);
    // Zooms into the point that is at the same place in both scenes
    const getView = (zoom) => {
      const amount = (1 - from.zoom / zoom) / (1 - from.zoom / to.zoom);
      return {
        x: from.x + (to.x - from.x) * amount,
        y: from.y + (to.y - from.y) * amount,
      };
    };
    for (let j = 1; j <= count; j++) {
      const target = from.zoom * exp(smooth(j / count) * depth);
      await zoomTo(target, getView, 1.1);
      if (j == count) break; // The same as the first frame of the next move
      await save(1 / perSecond, centers[i - 1], (turn += 0.35));
    }
    if (i < stops.length - 1) await moveCursor(centers[i - 1], centers[i], 0.4);
  }
  const list = join(folder, "frames.txt");
  writeFileSync(list, frames.join("\n"));
  const { status, error, stderr } = spawnSync(
    "ffmpeg",
    [
      ...["-y", "-v", "error", "-f", "concat", "-i", list, "-fps_mode", "passthrough"],
      ...["-vf", "scale=800:-1:flags=lanczos", "-c:v", "libwebp_anim", "-loop", "0"],
      ...["-quality", "60", "-compression_level", "4", readme + "zoom.webp"],
    ],
    { encoding: "utf8" }
  );
  if (status != 0) throw new Error("ffmpeg: " + (error || stderr));
}

/* Start */

const chrome = await openChrome();
const { id, worker, attach, createPage, temporary } = chrome;
const page = await createPage(size);
await page.send("Runtime.enable");
for (const folder of [images, readme]) mkdirSync(folder, { recursive: true });

try {
  await openPage();
  await page.activate();
  await capturePopup(worker);
  await page.activate();
  await openPage();
  await setOptions({ transition: 0 });
  const stops = await getStops();
  await sendMouse("mousePressed", { x: 640, y: 400 }, { clickCount: 1 });
  for (let i = 1; i < 5; i++) {
    // A bit closer, so that the edge of the scene can't be in the picture
    const stop = stops[i];
    const view = { x: stop.x + 2 / stop.zoom, y: stop.y + 1.25 / stop.zoom };
    await zoomTo(stop.zoom * (size.width / (size.width - 4)), () => view);
    await page.capture(`${images}screenshot-${i + 1}.png`);
  }

  const imagePage = await createPage({ width: 1400, height: 2300 });
  await imagePage.activate();
  await imagePage.open(source + "images.html");
  const files = {
    "screenshot-1": images + "screenshot-1.png",
    tile: images + "tile-small.png",
    marquee: images + "tile-marquee.png",
    share: "src/img/share.jpg",
  };
  for (const [name, file] of Object.entries(files)) {
    const { x, y, width, height } = await imagePage.evaluate(
      `document.querySelector("#${name}").getBoundingClientRect().toJSON()`
    );
    await imagePage.capture(file, { x, y, width, height });
  }

  if (!process.argv.includes("--skip-animation")) {
    await page.activate();
    await openPage();
    await captureAnimation(stops);
  }
} finally {
  await chrome.close();
  server.close();
}
