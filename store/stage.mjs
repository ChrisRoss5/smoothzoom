// Pages that get zoomed by the real extension. Shared by render-readme.mjs and render-images.mjs.
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const { max, ceil } = Math;

/* Server. Extensions don't run in local files by default. */

const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
/* folders has the ones outside of the project, e.g. { captures: "C:/..." } */
export async function startServer(folders = {}) {
  const server = createServer(({ url }, response) => {
    let path = normalize("." + new URL(url, "http://localhost").pathname);
    const [name] = path.split(/[\\/]/);
    if (folders[name]) path = folders[name] + path.slice(name.length);
    if (path.startsWith("..") || !existsSync(path) || !types[extname(path)])
      return response.writeHead(404).end();
    response.writeHead(200, { "Content-Type": types[extname(path)] });
    response.end(readFileSync(path));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => server.close() };
}

/* The real popup in its light theme, with some of its options changed. It gets opened next to the
page, so that it shows the option for the current site. */
export async function openPopup(chrome, url, options, deviceScaleFactor) {
  const { worker, attach } = chrome;
  const created = chrome.waitFor(
    ({ method, params }) =>
      method == "Target.targetInfoChanged" && params.targetInfo.url.endsWith("popup.html")
  );
  const tabId = await worker.evaluate(`(async () => {
    await chrome.storage.sync.set(${JSON.stringify(options)});
    const [{ windowId }] = await chrome.tabs.query({ url: "${url.replace(/:\d+/, "")}*" });
    const tab = { url: "popup/popup.html", active: false, windowId };
    return (await chrome.tabs.create(tab)).id;
  })()`);
  const { targetInfo } = (await created).params;
  const popup = await attach(targetInfo.targetId, { width: 356, height: 600, deviceScaleFactor });
  await popup.evaluate(`new Promise((resolve) => {
    const check = () => {
      const isReady = document.querySelector("#content")?.classList.contains("ready");
      if (isReady && !document.querySelector("#site").style.display) resolve();
    };
    new MutationObserver(check).observe(document, { subtree: true, childList: true, attributes: true });
    check();
  })`);
  await worker.evaluate(`chrome.tabs.update(${tabId}, { active: true }).then(() => 1)`);
  await popup.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "light" }],
  });
  // The logo and the arrow below the list move at the start
  await popup.evaluate(`document.getAnimations()
    .filter(({ effect }) => effect.getComputedTiming().endTime < Infinity)
    .forEach((animation) => animation.finish())`);
  return {
    ...popup,
    area: await popup.evaluate(
      `document.querySelector("#popup").getBoundingClientRect().toJSON()`
    ),
    close: () => worker.evaluate(`chrome.tabs.remove(${tabId}).then(() => 1)`),
  };
}

/* Zooming. Everything goes through the real extension: the right button is held
and the wheel turns, and the option "Strength" decides how far each step goes. */

export async function createStage(chrome, metrics) {
  const page = await chrome.createPage(metrics);
  await page.send("Runtime.enable");
  let contentScript = 0;
  let zoom = 1;
  let strength = 0;
  return { ...page, open, setOptions, sendMouse, zoomTo };

  /* Opening a page also ends the zoom */
  async function open(url) {
    const created = page.waitFor(
      ({ method, params }) =>
        method == "Runtime.executionContextCreated" && params.context.origin.endsWith(chrome.id)
    );
    await page.open(url);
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
}
/* Where the cursor has to be, so that the view starts at this point of the page */
export function getCursor({ x, y }, zoom) {
  return { x: (x * zoom) / (zoom - 1), y: (y * zoom) / (zoom - 1) };
}
