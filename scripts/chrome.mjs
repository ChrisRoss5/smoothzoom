// Starts the installed Chrome (or the one in CHROME) in the background, with the
// extension and a temporary profile. Used by the tests and by store/render.mjs.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export async function openChrome(extension = "dist") {
  const temporary = mkdtempSync(join(tmpdir(), "smoothzoom-"));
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
  async function close() {
    chrome.send("Browser.close");
    await chrome.exited;
    rmSync(temporary, { recursive: true, maxRetries: 5, retryDelay: 200 });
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
