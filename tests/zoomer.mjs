// Zooms pages like a user, with real mouse and key events. Shared by the tests, which
// run in Chrome, or in Firefox with --firefox.
import { openChrome } from "../scripts/chrome.mjs";
import { openFirefox } from "../scripts/firefox.mjs";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function openZoomer() {
  const isFirefox = process.argv.includes("--firefox");
  const browser = await (isFirefox ? openFirefox() : openChrome());
  const errors = [];
  collectErrors();

  return { ...browser, isFirefox, errors, setOptions, openPage };

  async function setOptions(options) {
    await browser.worker.evaluate(`chrome.storage.sync.set(${JSON.stringify(options)})`);
    await sleep(150); // Until the pages know it too
  }
  async function openPage(url, metrics = { width: 1200, height: 750 }) {
    const page = await browser.createPage(metrics);
    await page.activate();
    await page.open(url);
    await sleep(1500); // Many sites still change after loading
    return { ...page, ...getActions(page) };
  }
  async function collectErrors() {
    const isError = ({ method, params }) =>
      method == "Runtime.exceptionThrown" ||
      (method == "Log.entryAdded" && params.entry.level == "error") ||
      (method == "log.entryAdded" && params.level == "error"); // Firefox
    while (true) {
      const text = JSON.stringify((await browser.waitFor(isError)).params);
      if (/-extension:\/\//.test(text)) errors.push(text.slice(0, 500));
    }
  }
}
function getActions({ mouse, wheel, key, evaluate }) {
  return {
    /* activationKey is "rightClick", "altKey", "ctrlKey" or "shiftKey" */
    press: (point, activationKey = "rightClick") =>
      activationKey == "rightClick"
        ? mouse("press", point, "right")
        : key("press", activationKey),
    async release(point, activationKey = "rightClick") {
      if (activationKey == "rightClick") await mouse("release", point, "right");
      else await key("release", activationKey);
      await sleep(600); // The zoom takes 200 ms to end
    },
    /* Without a button, as if it was released somewhere else */
    move: (point) => mouse("move", point),
    /* A step of a regular wheel is 100. Up is negative. */
    async wheel(point, deltaY, activationKey = "rightClick", deltaX = 0) {
      await wheel(point, deltaX, deltaY, activationKey);
      await sleep(350);
    },
    sendWheel: wheel, // Without waiting for the zoom
    getState: () =>
      evaluate(`(() => {
        const html = document.documentElement;
        const [, scale] = html.style.transform.match(/scale\\((.+)\\)/) || [];
        const isZoomed = html.hasAttribute("in-zoom");
        return { isZoomed, scale: isZoomed ? +scale : 1, scrollY };
      })()`),
  };
}
