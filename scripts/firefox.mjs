// Starts Firefox (the installed one, or the one in FIREFOX) in the background, with
// the extension and a temporary profile. The counterpart of chrome.mjs, for the tests.
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, watch, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createTemporary, remove } from "./temporary.mjs";

export async function openFirefox(extension = "dist-firefox") {
  const temporary = createTemporary();
  const firefox = await startFirefox(temporary);

  const [{ context: windowId }] = await getContexts({ "moz:scope": "chrome" });
  const browser = createPage(windowId);
  const started = firefox.waitFor(
    ({ method, params }) =>
      method == "browsingContext.navigationCommitted" &&
      params.url.startsWith("moz-extension:")
  );
  await firefox.send("webExtension.install", {
    extensionData: { type: "path", path: resolve(extension) },
  });
  // Its welcome page stays open, because the background page can't be reached
  const { params } = await started;
  const worker = createPage(params.context);
  const id = new URL(params.url).hostname;
  await worker.evaluate(
    `document.readyState == "complete" || new Promise((resolve) => (onload = () => resolve(1)))`
  );
  return { ...firefox, id, worker, browser, temporary, attach, createPage: openPage, close };

  async function getContexts(options) {
    return (await firefox.send("browsingContext.getTree", options)).contexts;
  }
  function createPage(context) {
    const page = {
      context,
      async evaluate(expression) {
        const { type, result, exceptionDetails } = await firefox.send("script.evaluate", {
          expression,
          target: { context },
          awaitPromise: true,
          userActivation: true,
        });
        if (type == "exception") throw new Error(exceptionDetails.text);
        return getValue(result);
      },
      async open(url) {
        await firefox.send("browsingContext.navigate", { context, url, wait: "complete" });
        await page.evaluate("document.fonts.ready.then(() => 1)");
      },
      reload: () => firefox.send("browsingContext.reload", { context }),
      activate: () => firefox.send("browsingContext.activate", { context }),
      async capture(path, clip) {
        const { data } = await firefox.send("browsingContext.captureScreenshot", {
          context,
          clip: clip && { type: "box", ...clip },
        });
        writeFileSync(path, Buffer.from(data, "base64"));
      },
      /* The same methods as in chrome.mjs. The events start in the window of the
      browser, so they take the same way as real ones, and can also open menus. */
      mouse(type, point, name) {
        const types = { press: "mousedown", release: "mouseup", move: "mousemove" };
        const button = name == "right" ? 2 : 0;
        const buttons = type == "release" ? 0 : { left: 1, right: 2 }[name] || 0;
        const events = [{ type: types[type], button, buttons }];
        // Usually comes from the system, at the same moment: on Windows with the
        // release, and on others with the press
        const isMenuTime = type == (process.platform == "win32" ? "release" : "press");
        if (name == "right" && isMenuTime)
          events.push({ type: "contextmenu", button, buttons });
        return input("synthesizeMouseAtPoint", point, events);
      },
      /* A wheel sends lines, and a touchpad pixels. One step is three lines. */
      wheel(point, deltaX, deltaY, modifier) {
        const isWheel = (deltaX + deltaY) % 100 == 0;
        const unit = isWheel ? 3 / 100 : 1;
        const event = {
          deltaX: deltaX * unit,
          deltaY: deltaY * unit,
          deltaMode: isWheel ? 1 : 0,
          [modifier]: true,
        };
        return input("synthesizeWheelAtPoint", point, [event]);
      },
      flick(point) {
        const events = Array(75).fill({ deltaY: 12, deltaMode: 0 });
        return input("synthesizeWheelAtPoint", point, events, 16);
      },
      key: (type, name, _held, repeat = false) =>
        browser.evaluate(`{
          const { event } = ${importEvents};
          const key = ${JSON.stringify({ ...keys[name], repeat })};
          event.sendSingleKey(key, window, "${type == "press" ? "keydown" : "keyup"}");
        }`),
      setPlatform: (platform) =>
        browser.evaluate(
          `Services.prefs.setStringPref("general.platform.override", "${platform}")`
        ),
    };
    return page;
  }
  /* All in one call, because calls take too long for events that belong together */
  function input(method, { x, y }, events, pause = 0) {
    return browser.evaluate(`(async () => {
      const { event } = ${importEvents};
      const { left, top } = gBrowser.selectedBrowser.getBoundingClientRect();
      const sent = [];
      for (const details of ${JSON.stringify(events)}) {
        if (${pause}) await new Promise((resolve) => setTimeout(resolve, ${pause}));
        details.asyncEnabled = true;
        sent.push(event.${method}(left + ${x}, top + ${y}, details, window));
      }
      await Promise.all(sent);
    })()`);
  }
  async function attach(context, metrics) {
    const page = createPage(context);
    if (metrics) {
      const { width, height, deviceScaleFactor: devicePixelRatio = 1 } = metrics;
      const viewport = { width, height };
      await firefox.send("browsingContext.setViewport", { context, viewport, devicePixelRatio });
    }
    return page;
  }
  async function openPage(metrics) {
    const { context } = await firefox.send("browsingContext.create", { type: "tab" });
    return attach(context, metrics);
  }
  async function close() {
    firefox.send("browser.close").catch(() => {});
    await firefox.exited;
    for (const path of [temporary, copy]) remove(path);
  }
}
const keys = {
  altKey: { key: "Alt", code: "AltLeft" },
  ctrlKey: { key: "Control", code: "ControlLeft" },
  shiftKey: { key: "Shift", code: "ShiftLeft" },
  KeyE: { key: "e", code: "KeyE", printable: true },
  KeyQ: { key: "q", code: "KeyQ", printable: true },
  ArrowLeft: { key: "ArrowLeft", code: "ArrowLeft" },
  ArrowRight: { key: "ArrowRight", code: "ArrowRight" },
  Tab: { key: "Tab", code: "Tab" },
  Enter: { key: "Enter", code: "Enter" },
  Escape: { key: "Escape", code: "Escape" },
};
/* What its own tests use */
const importEvents = `ChromeUtils.importESModule("chrome://remote/content/shared/webdriver/Event.sys.mjs")`;

function getValue({ type, value }) {
  if (type == "array") return value.map(getValue);
  if (type == "object") return Object.fromEntries(value.map(([key, item]) => [key, getValue(item)]));
  return type == "null" ? null : value;
}
function findFirefox() {
  const { FIREFOX, PROGRAMFILES, LOCALAPPDATA } = process.env;
  const path = [
    FIREFOX,
    PROGRAMFILES + "/Mozilla Firefox/firefox.exe",
    LOCALAPPDATA + "/Mozilla Firefox/firefox.exe",
    "/Applications/Firefox.app/Contents/MacOS/firefox",
    "/usr/bin/firefox",
  ].find((path) => path && existsSync(path));
  if (!path) throw new Error("Firefox not found. Set its path in FIREFOX.");
  return path;
}
/* On Windows, starting the installed one can apply an update that is waiting, also
while its windows are open. A copy without updates can't do that. Its path is always
the same, because Firefox adds it to the registry. */
function copyFirefox(path) {
  if (process.platform != "win32") return path;
  try {
    cpSync(dirname(path), copy, { recursive: true });
  } catch (error) {
    throw new Error("Is another test running? Only one can use " + copy, { cause: error });
  }
  mkdirSync(join(copy, "distribution"), { recursive: true });
  writeFileSync(join(copy, "distribution/policies.json"), JSON.stringify({ policies }));
  process.once("exit", () => remove(copy));
  return join(copy, "firefox.exe");
}
const copy = join(tmpdir(), "smoothzoom-firefox");
/* Every start looks like a new installation. Those would otherwise start with Windows,
because Mozilla turns that on from outside, and add shortcuts to the start menu.
https://mozilla.github.io/policy-templates */
const policies = {
  DisableAppUpdate: true,
  DisableDefaultBrowserAgent: true,
  DisableFirefoxStudies: true,
  DisableLaunchOnLogin: true,
  DisableRemoteImprovements: true,
  DisableTelemetry: true,
  DontCheckDefaultBrowser: true,
};
const preferences = {
  "app.normandy.enabled": false,
  "browser.aboutwelcome.enabled": false,
  "browser.privacySegmentation.createdShortcut": true,
  "browser.shell.checkDefaultBrowser": false,
  "browser.shell.customIcon.enabled": false,
  "browser.startup.page": 0,
  "browser.startup.windowsLaunchOnLogin.alreadyApplied": true,
  "browser.startup.windowsLaunchOnLogin.defaultEnabled": false,
  "default-browser-agent.enabled": false,
  "nimbus.rollouts.enabled": false,
  // Pressing Alt alone would open the menu bar, which then gets the next keys
  "ui.key.menuAccessKeyFocuses": false,
};
/* https://w3c.github.io/webdriver-bidi/ */
async function startFirefox(temporary) {
  const profile = join(temporary, "profile");
  mkdirSync(profile);
  const lines = Object.entries(preferences).map(
    ([name, value]) => `user_pref("${name}", ${JSON.stringify(value)});`
  );
  writeFileSync(join(profile, "user.js"), lines.join("\n"));
  const child = spawn(
    copyFirefox(findFirefox()),
    ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", "0"],
    {
      stdio: "ignore",
      env: {
        ...process.env,
        MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1",
        // It would pin itself to the taskbar, and replace its shortcuts for that
        MOZ_AUTOMATION: "1",
        MOZ_CRASHREPORTER_DISABLE: "1",
        // Bigger than the pages, because only the visible part gets drawn
        MOZ_HEADLESS_WIDTH: "1700",
        MOZ_HEADLESS_HEIGHT: "1200",
      },
    }
  );
  process.prependOnceListener("exit", () => child.kill());
  const exited = new Promise((resolve) => child.once("exit", resolve));
  // It writes the address into the profile
  const address = await new Promise((resolve, reject) => {
    const read = () => {
      try {
        const file = readFileSync(join(profile, "WebDriverBiDiServer.json"), "utf8");
        const { ws_host, ws_port } = JSON.parse(file);
        watcher.close();
        resolve(`ws://${ws_host}:${ws_port}/session`);
      } catch {} // Not there yet
    };
    const watcher = watch(profile, read);
    exited.then(() => reject(new Error("Firefox didn't start")));
  });
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const requests = new Map();
  const listeners = new Set();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.type == "event") for (const listener of [...listeners]) listener(message);
    else {
      const { resolve, reject } = requests.get(message.id);
      requests.delete(message.id);
      if (message.type == "error") reject(new Error(message.message));
      else resolve(message.result);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      requests.set(++id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  await send("session.new", { capabilities: {} });
  await send("session.subscribe", { events: ["browsingContext", "log.entryAdded"] });
  return {
    exited,
    send,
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
