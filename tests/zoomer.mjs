// Zooms pages like a user, with real mouse and key events. Shared by the tests.
import { openChrome } from "../scripts/chrome.mjs";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const keys = {
  altKey: { key: "Alt", code: "AltLeft", windowsVirtualKeyCode: 18, modifiers: 1 },
  ctrlKey: { key: "Control", code: "ControlLeft", windowsVirtualKeyCode: 17, modifiers: 2 },
  shiftKey: { key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16, modifiers: 8 },
};

export async function openZoomer() {
  const chrome = await openChrome();
  const errors = [];

  return { ...chrome, errors, setOptions, openPage };

  async function setOptions(options) {
    await chrome.worker.evaluate(`chrome.storage.sync.set(${JSON.stringify(options)})`);
    await sleep(150); // Until the pages know it too
  }
  async function openPage(url, metrics = { width: 1200, height: 750 }) {
    const page = await chrome.createPage(metrics);
    await page.send("Runtime.enable");
    collectErrors(page);
    await page.activate();
    await page.open(url);
    await sleep(1500); // Many sites still change after loading
    return { ...page, ...getActions(page) };
  }
  async function collectErrors(page) {
    while (true) {
      const { params } = await page.waitFor(({ method }) => method == "Runtime.exceptionThrown");
      const text = JSON.stringify(params.exceptionDetails);
      if (text.includes("chrome-extension://")) errors.push(text.slice(0, 500));
    }
  }
}
function getActions({ send, evaluate }) {
  const mouse = (type, { x, y }, options) =>
    send("Input.dispatchMouseEvent", { type, x, y, ...options });
  return {
    /* activationKey is "rightClick" or one of the keys above */
    press: (point, activationKey = "rightClick") =>
      activationKey == "rightClick"
        ? mouse("mousePressed", point, { button: "right", buttons: 2, clickCount: 1 })
        : send("Input.dispatchKeyEvent", { type: "keyDown", ...keys[activationKey] }),
    async release(point, activationKey = "rightClick") {
      if (activationKey == "rightClick")
        await mouse("mouseReleased", point, { button: "right", clickCount: 1 });
      else
        await send("Input.dispatchKeyEvent", {
          type: "keyUp",
          ...keys[activationKey],
          modifiers: 0,
        });
      await sleep(600); // The zoom takes 200 ms to end
    },
    /* Without a button, as if it was released somewhere else */
    move: (point) => mouse("mouseMoved", point),
    /* A step of a regular wheel is 100. Up is negative. */
    async wheel(point, deltaY, activationKey = "rightClick", deltaX = 0) {
      const modifiers = keys[activationKey]?.modifiers || 0;
      await mouse("mouseWheel", point, { deltaX, deltaY, modifiers });
      await sleep(350);
    },
    getState: () =>
      evaluate(`(() => {
        const html = document.documentElement;
        const [, scale] = html.style.transform.match(/scale\\((.+)\\)/) || [];
        const isZoomed = html.hasAttribute("in-zoom");
        return { isZoomed, scale: isZoomed ? +scale : 1, scrollY };
      })()`),
  };
}
