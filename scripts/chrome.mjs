// Starts the installed Chrome (or the one in CHROME) in the background, with the
// extension and a temporary profile. Used by the tests and by store/render-readme.mjs.
import { spawn } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createTemporary, remove } from "./temporary.mjs";

const keys = {
  altKey: { key: "Alt", code: "AltLeft", windowsVirtualKeyCode: 18, modifiers: 1 },
  ctrlKey: { key: "Control", code: "ControlLeft", windowsVirtualKeyCode: 17, modifiers: 2 },
  shiftKey: { key: "Shift", code: "ShiftLeft", windowsVirtualKeyCode: 16, modifiers: 8 },
  KeyE: { key: "e", code: "KeyE", windowsVirtualKeyCode: 69, nativeVirtualKeyCode: 69 },
  KeyQ: { key: "q", code: "KeyQ", windowsVirtualKeyCode: 81, nativeVirtualKeyCode: 81 },
  // Ctrl + Alt + Q in Croatia, where it types this
  Backslash: { key: "\\", code: "KeyQ", windowsVirtualKeyCode: 81, nativeVirtualKeyCode: 81, text: "\\" },
  ArrowLeft: { key: "ArrowLeft", code: "ArrowLeft", windowsVirtualKeyCode: 37 },
  ArrowRight: { key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 },
  Tab: { key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 },
  Enter: { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" },
  Escape: { key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 },
};

export async function openChrome(extension = "dist") {
  const temporary = createTemporary();
  const chrome = startChrome(join(temporary, "profile"));

  await chrome.send("Target.setDiscoverTargets", { discover: true });
  // It opens its welcome page as soon as it runs. This has to happen before other
  // pages open, because it would cover them, and Chrome stops drawing them then.
  const started = chrome.waitFor(({ params }) =>
    params?.targetInfo?.url.endsWith("index.html#installed")
  );
  const { id } = await chrome.send("Extensions.loadUnpacked", { path: resolve(extension) });
  await started;
  const { targetInfos } = await chrome.send("Target.getTargets");
  const { targetId } = targetInfos.find(
    ({ type, url }) => type == "service_worker" && url.includes(id)
  );
  const worker = await attach(targetId);
  return { ...chrome, id, worker, temporary, attach, createPage, close };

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
          format: path.endsWith(".jpg") ? "jpeg" : "png",
          clip: clip && { ...clip, scale: 1 },
          captureBeyondViewport: !!clip,
        });
        writeFileSync(path, Buffer.from(data, "base64"));
      },
      /* The same methods as in firefox.mjs. type is "press", "release" or "move", and
      names of keys are the ones above. */
      mouse: (type, { x, y }, button = "none") =>
        send("Input.dispatchMouseEvent", {
          type: { press: "mousePressed", release: "mouseReleased", move: "mouseMoved" }[type],
          x,
          y,
          button,
          buttons: type == "release" ? 0 : { left: 1, right: 2 }[button] || 0,
          clickCount: type == "move" ? 0 : 1,
        }),
      /* A step of a regular wheel is 100. Up is negative. */
      wheel: ({ x, y }, deltaX, deltaY, modifier) =>
        send("Input.dispatchMouseEvent", {
          type: "mouseWheel",
          x,
          y,
          deltaX,
          deltaY,
          modifiers: keys[modifier]?.modifiers || 0,
        }),
      /* Moves two fingers on a touchpad and lets them go */
      flick: (point) =>
        send("Input.synthesizeScrollGesture", {
          ...point,
          yDistance: -900,
          speed: 700,
          gestureSourceType: "mouse",
        }),
      /* The held ones are only needed here, because Firefox remembers them */
      key: (type, name, held = [], autoRepeat = false) =>
        send("Input.dispatchKeyEvent", {
          // Shortcuts of extensions only work with the raw one and the native code
          type: type == "release" ? "keyUp" : keys[name].text ? "keyDown" : "rawKeyDown",
          ...keys[name],
          autoRepeat,
          modifiers: [...held, type == "press" && name].reduce(
            (all, key) => all | (keys[key]?.modifiers || 0),
            0
          ),
        }),
      reload: () => send("Page.reload"),
      async setPlatform(platform) {
        const { userAgent } = await chrome.send("Browser.getVersion");
        await send("Emulation.setUserAgentOverride", { userAgent, platform });
      },
    };
    if (metrics) {
      await send("Page.enable");
      await send("Runtime.enable"); // Reports errors
      await send("Log.enable"); // And the ones in listeners of the extension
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
  async function close() {
    chrome.send("Browser.close");
    await chrome.exited;
    remove(temporary);
  }
}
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
function startChrome(profile) {
  const child = spawn(
    findChrome(),
    [
      "--headless=new",
      "--remote-debugging-pipe",
      "--enable-unsafe-extension-debugging",
      "--user-data-dir=" + profile,
      "--no-first-run",
      "--mute-audio",
      "--lang=en-US",
      "--window-size=1300,900",
    ],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] }
  );
  process.prependOnceListener("exit", () => child.kill());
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
