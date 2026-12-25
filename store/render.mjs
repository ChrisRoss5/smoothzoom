// Renders the images for the store and the readme into store/images/, with the
// real extension from dist/ in the installed Chrome (or the one in CHROME).
// Usage: node store/render.mjs [--skip-animation]
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const temporary = mkdtempSync(join(tmpdir(), "smoothzoom-"));
const { max, ceil, exp, log, round } = Math;
const size = { width: 1280, height: 800 };
const images = "store/images/";

/* Chrome */

function findChrome() {
  const { CHROME, PROGRAMFILES, LOCALAPPDATA } = process.env;
  const path = [
    CHROME,
    PROGRAMFILES + "/Google/Chrome/Application/chrome.exe",
    PROGRAMFILES + " (x86)/Google/Chrome/Application/chrome.exe",
    LOCALAPPDATA + "/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
  ].find((path) => path && existsSync(path));
  if (!path) throw new Error("Chrome not found. Set its path in CHROME.");
  return path;
}
/* Extensions can only be loaded over the pipe, where messages end with \0 */
function startChrome() {
  const child = spawn(
    findChrome(),
    [
      "--headless=new",
      "--remote-debugging-pipe",
      "--enable-unsafe-extension-debugging",
      "--user-data-dir=" + join(temporary, "profile"),
      "--no-first-run",
      "--lang=en-US",
    ],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] }
  );
  const [input, output] = child.stdio.slice(3);
  const requests = new Map();
  const listeners = new Set();
  let id = 0;
  let rest = "";
  output.setEncoding("utf8").on("data", (data) => {
    const messages = (rest + data).split("\0");
    rest = messages.pop();
    for (const text of messages) {
      const message = JSON.parse(text);
      if (!message.id) for (const listener of [...listeners]) listener(message);
      else {
        const { resolve, reject } = requests.get(message.id);
        requests.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      }
    }
  });
  return {
    exited: new Promise((resolve) => child.once("exit", resolve)),
    send: (method, params = {}, sessionId = undefined) =>
      new Promise((resolve, reject) => {
        requests.set(++id, { resolve, reject });
        input.write(JSON.stringify({ id, method, params, sessionId }) + "\0");
      }),
    waitFor: (isExpected) =>
      new Promise((resolve) => {
        const listener = (message) => {
          if (!isExpected(message)) return;
          listeners.delete(listener);
          resolve(message);
        };
        listeners.add(listener);
      }),
  };
}
async function attach(targetId, metrics) {
  const { sessionId } = await chrome.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (method, params) => chrome.send(method, params, sessionId);
  const page = {
    send,
    waitFor: (isExpected) =>
      chrome.waitFor((message) => message.sessionId == sessionId && isExpected(message)),
    async evaluate(expression, contextId) {
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression,
        contextId,
        awaitPromise: true,
        returnByValue: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception.description);
      return result.value;
    },
    async open(url) {
      const loaded = page.waitFor(({ method }) => method == "Page.loadEventFired");
      await send("Page.navigate", { url });
      await loaded;
      await page.evaluate("document.fonts.ready.then(() => 1)");
    },
    activate: () => chrome.send("Target.activateTarget", { targetId }),
    /* After the next frame, because it could still show the previous state */
    async capture(path, clip) {
      await page.evaluate(
        "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))"
      );
      const { data } = await send("Page.captureScreenshot", {
        clip: clip && { ...clip, scale: 1 },
        captureBeyondViewport: !!clip,
      });
      writeFileSync(path, Buffer.from(data, "base64"));
    },
  };
  if (metrics) {
    await send("Page.enable");
    await send("Emulation.setDeviceMetricsOverride", {
      deviceScaleFactor: 1,
      mobile: false,
      ...metrics,
    });
  }
  return page;
}
async function createPage(metrics) {
  const { targetId } = await chrome.send("Target.createTarget", { url: "about:blank" });
  return attach(targetId, metrics);
}

/* Server. Extensions don't run in local files by default. */

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png" };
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
    showMoreOptions: true,
    outlineColor: "#21a0ff",
    customBackground: true,
    backgroundColor: "#0b1530",
    backgroundCorners: 30,
    backgroundGlow: 40,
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
  await popup.capture("store/source/popup.png");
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

  // From where the cursor is at the end to where it is at the start
  const [first, last] = [getCursor(stops[1], stops[1].zoom), getCursor(stops.at(-1), stops.at(-1).zoom)];
  for (let i = 0; i <= 10; i++) {
    const x = last.x + (first.x - last.x) * smooth(i / 10);
    const y = last.y + (first.y - last.y) * smooth(i / 10);
    await save(i % 10 ? 1 / perSecond : 0.7, { x, y }, 0);
  }
  await page.evaluate("hideCursor()"); // It would otherwise be zoomed too
  await sendMouse("mousePressed", first, { clickCount: 1 });
  let turn = 0;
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
      const cursor = await zoomTo(target, getView, 1.1);
      const isLast = i == stops.length - 1 && j == count;
      if (isLast) break; // The same as the first frame
      await save(j == count ? 1 : 1 / perSecond, cursor, (turn += 0.35));
    }
  }
  const list = join(folder, "frames.txt");
  writeFileSync(list, frames.join("\n"));
  const { status, error, stderr } = spawnSync(
    "ffmpeg",
    [
      ...["-y", "-v", "error", "-f", "concat", "-i", list, "-fps_mode", "passthrough"],
      ...["-vf", "scale=800:-1:flags=lanczos", "-c:v", "libwebp_anim", "-loop", "0"],
      ...["-quality", "60", "-compression_level", "4", images + "zoom.webp"],
    ],
    { encoding: "utf8" }
  );
  if (status != 0) throw new Error("ffmpeg: " + (error || stderr));
}

/* Start */

const chrome = startChrome();
await chrome.send("Target.setDiscoverTargets", { discover: true });
// It opens its welcome page as soon as it runs
const started = chrome.waitFor(({ params }) =>
  params.targetInfo?.url.endsWith("index.html#installed")
);
const { id } = await chrome.send("Extensions.loadUnpacked", { path: join(process.cwd(), "dist") });
await started;
const { targetInfos } = await chrome.send("Target.getTargets");
const { targetId } = targetInfos.find(
  ({ type, url }) => type == "service_worker" && url.includes(id)
);
const worker = await attach(targetId);
const page = await createPage(size);
await page.send("Runtime.enable");
mkdirSync(images, { recursive: true });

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

  const imagePage = await createPage({ width: 1400, height: 1700 });
  await imagePage.activate();
  await imagePage.open(source + "images.html");
  const names = { "screenshot-1": "screenshot-1", tile: "tile-small", marquee: "tile-marquee" };
  for (const [name, fileName] of Object.entries(names)) {
    const { x, y, width, height } = await imagePage.evaluate(
      `document.querySelector("#${name}").getBoundingClientRect().toJSON()`
    );
    await imagePage.capture(`${images}${fileName}.png`, { x, y, width, height });
  }

  if (!process.argv.includes("--skip-animation")) {
    await page.activate();
    await openPage();
    await captureAnimation(stops);
  }
} finally {
  chrome.send("Browser.close");
  await chrome.exited;
  server.close();
  rmSync(temporary, { recursive: true, maxRetries: 5, retryDelay: 200 });
}
