// Starts and ends the zoom in every way, on a local page.
// Usage: npm test, or npm run test:firefox
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, resolve } from "node:path";
import { openZoomer, sleep } from "./zoomer.mjs";

const pages = {
  "/": `<!DOCTYPE html>
    <style>header { position: fixed; top: 0; width: 100%; height: 50px }</style>
    <header>Header</header>
    <div style="height: 3000px; padding: 80px">
      <iframe src="/frame" style="width: 800px; height: 450px"></iframe>
    </div>`,
  "/frame": `<body style="height: 3000px">Frame</body>`,
};
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };
const server = createServer(({ url }, response) => {
  const file = url.startsWith("/dist/") && existsSync(url.slice(1)) && readFileSync(url.slice(1));
  const type = types[extname(url)] || (file ? "" : "text/html");
  response.writeHead(file || pages[url] ? 200 : 404, { "Content-Type": type });
  response.end(file || pages[url]);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

const cursor = { x: 1050, y: 650 };
const inFrame = { x: 400, y: 300 };
const zoomer = await openZoomer();
let failed = 0;

try {
  const url = `http://127.0.0.1:${server.address().port}/`;
  const page = await zoomer.openPage(url);
  await run(page);
  await checkIcon(page, url);
  await checkOwnPages();
  await checkDemo(url);
  if (!zoomer.isFirefox) await checkWebsite(); // It can't answer for the website there
  if (!zoomer.isFirefox) await checkOpenTabs(url); // Firefox does it by itself
} finally {
  await zoomer.close();
  server.close();
}
expect("no errors in the extension", zoomer.errors.length, 0);
console.log(failed ? `${failed} failed` : "All passed");
process.exit(failed ? 1 : 0);

function expect(name, value, expected) {
  const isEqual =
    typeof expected == "number" ? Math.abs(value - expected) < 0.1 : value == expected;
  if (!isEqual) failed++;
  console.log(isEqual ? `ok      ${name}` : `FAILED  ${name}: ${value} instead of ${expected}`);
}
async function run(page) {
  const { press, release, wheel, move, getState } = page;
  const expectScale = async (name, scale) => expect(name, (await getState()).scale, scale);
  const expectEnd = async (name) => expect(name, (await getState()).isZoomed, false);

  for (const key of ["rightClick", "altKey", "ctrlKey", "shiftKey"]) {
    await zoomer.setOptions({ activationKey: key });
    await press(cursor, key);
    await wheel(cursor, -100, key);
    await expectScale(`${key} zooms`, 2);
    await release(cursor, key);
    await expectEnd(`${key} ends the zoom`);
    if (key == "rightClick") continue;
    await press(cursor, key);
    await wheel(cursor, -100, key);
    await wheel(cursor, -100); // The key was released in another window
    await sleep(400);
    await expectEnd(`${key} ends the zoom if its release was missed`);
    await release(cursor, key);
  }

  await press(cursor, "shiftKey");
  await wheel(cursor, 0, "shiftKey", -100);
  await expectScale("shiftKey zooms on Mac, where the wheel turns sideways", 2);
  await release(cursor, "shiftKey");

  await zoomer.setOptions({ activationKey: "rightClick" });
  await press(cursor);
  await wheel(cursor, 0, "rightClick", -100);
  await expectEnd("a sideways wheel doesn't zoom");
  for (let i = 0; i < 20; i++) await wheel(cursor, -5);
  await expectScale("20 small steps of a touchpad are one step", 2);
  await release(cursor);
  await press(cursor);
  await wheel(cursor, -100);
  // The browser puts them into one event then
  const isBusy = page.evaluate(`{
    const end = performance.now() + 500;
    while (performance.now() < end);
  }`);
  await sleep(100);
  await Promise.all([1, 2, 3].map(() => wheel(cursor, -100)));
  await isBusy;
  await sleep(300);
  await expectScale("three steps while the page is busy are three", 5);
  await release(cursor);

  await press(inFrame);
  await wheel(inFrame, -100);
  await expectScale("zooms over an iframe", 2);
  await move({ x: inFrame.x + 20, y: inFrame.y });
  await sleep(600);
  await expectEnd("ends over an iframe if the release was missed");
  await release(inFrame);

  await zoomer.setOptions({ scrollInZoom: true });
  await press(cursor);
  await wheel(cursor, -100);
  await release(cursor);
  await expectScale("stays zoomed with scrollInZoom", 2);
  await wheel(cursor, 300);
  await sleep(300);
  const { scale, scrollY } = await getState();
  expect("the wheel scrolls", scrollY > 0 && scale == 2, true);
  await zoomer.setOptions({ scrollInZoom: false });
  await sleep(600);
  await expectEnd("ends when hold mode gets enabled");

  await press(cursor);
  await wheel(cursor, -100);
  await page.evaluate(`{
    document.body.appendChild(document.createElement("p")).remove();
    const el = document.body.appendChild(document.createElement("p"));
    el.id = "appeared";
    el.style.cssText = "position: fixed; top: 10px; left: 10px; margin: 0";
  }`);
  await sleep(100);
  const getAppeared = "document.querySelector('#appeared').getBoundingClientRect().top";
  expect("a fixed element appears in its place, next to one that's already gone",
    await page.evaluate(getAppeared), 2 * 10 - cursor.y);
  await release(cursor);
  await page.evaluate("document.querySelector('#appeared').remove()");

  await checkShiftScroll(page);
  await checkFollowShortcut(page);
  await checkScreenshot(page);
  await checkBriefScreenshot(page);

  await page.evaluate(`for (const view of [window, frames[0]])
    view.addEventListener("contextmenu", () => (view.hasMenu = true))`);
  for (const transition of [200, 0]) {
    await zoomer.setOptions({ transition });
    await press(cursor);
    await wheel(cursor, -100);
    await release(cursor);
    await expectEnd(`ends with a transition of ${transition} ms`);
    expect("doesn't open the context menu", await page.evaluate("!!window.hasMenu"), false);
  }
  // Its own duration, or the same one
  for (const [transition, exitTransition, isSlow] of [[100, 800, true], [800, 0, false], [800, null, true]]) {
    await zoomer.setOptions({ transition, exitTransition });
    await press(cursor);
    await wheel(cursor, -100);
    await sleep(600);
    await page.mouse("release", cursor, "right");
    await sleep(350);
    const name = `with ${transition} ms and ${exitTransition} ms on exit, it ${isSlow ? "still ends" : "ended"} after 350 ms`;
    expect(name, (await getState()).isZoomed, isSlow);
    await sleep(750);
    await expectEnd("and it ends");
  }
  await zoomer.setOptions({ transition: 200, exitTransition: null });

  await zoomer.setOptions({ noZoomOut: true });
  await press(cursor);
  await wheel(cursor, 100);
  await expectEnd("noZoomOut doesn't start by zooming out");
  await release(cursor);
  await press(inFrame);
  await wheel(inFrame, 100);
  await release(inFrame);
  const hasMenu = "!!window.hasMenu || !!frames[0].hasMenu";
  expect("and doesn't open the context menu", await page.evaluate(hasMenu), false);
  await press(cursor);
  await release(cursor);
  expect("a normal right click opens it", await page.evaluate(hasMenu), true);
  await press(cursor);
  await wheel(cursor, -100);
  await wheel(cursor, 100);
  await wheel(cursor, 100);
  await expectScale("noZoomOut stops at the original size", 1);
  await zoomer.setOptions({ noZoomOut: false });
  await wheel(cursor, 100);
  await expectScale("zooms out without noZoomOut", 0.9);
  await zoomer.setOptions({ noZoomOut: true });
  await wheel(cursor, 100);
  await expectScale("noZoomOut doesn't jump if it's turned on while zoomed out", 0.9);
  await release(cursor);
  await zoomer.setOptions({ noZoomOut: false });

  await page.evaluate("scrollTo(0, 300)");
  await sleep(300);
  await page.evaluate("window.scrolls = 0; onscroll = () => scrolls++");
  await press(cursor);
  await wheel(cursor, -100);
  expect("the page doesn't get a scroll event", await page.evaluate("scrolls"), 0);
  await release(cursor);
  expect("keeps the scroll position", (await getState()).scrollY, 300);
  const top = "document.querySelector('header').getBoundingClientRect().top";
  expect("keeps the fixed header in place", await page.evaluate(top), 0);

  await page.evaluate("scrollTo(0, 0)");
  await press(cursor);
  let scrolled = page.flick(cursor);
  await sleep(500);
  await release(cursor);
  await scrolled;
  expect("a touchpad doesn't scroll after the release", (await getState()).scrollY, 0);
  await sleep(300);
  scrolled = page.flick(cursor);
  await sleep(500);
  await press(cursor);
  await scrolled;
  await expectEnd("a touchpad that already scrolls doesn't start the zoom");
  await release(cursor);

  await page.evaluate(`{
    document.querySelector("iframe").remove();
    const el = document.body.appendChild(document.createElement("closed-element"));
    const root = el.attachShadow({ mode: "closed" });
    root.innerHTML = "<p style='position: fixed; top: 0; margin: 0'>Fixed</p>";
    window.hiddenEl = root.firstChild;
    scrollTo(0, document.documentElement.scrollHeight);
  }`);
  await sleep(300);
  const { scrollY: end } = await getState();
  await press(cursor);
  await wheel(cursor, -100);
  await expectScale("zooms after a frame was removed", 2);
  await wheel(cursor, 100);
  const hiddenTop = "hiddenEl.getBoundingClientRect().top";
  expect("a closed shadow root keeps its place", await page.evaluate(hiddenTop), 0);
  await wheel(cursor, 100);
  await wheel(cursor, 100);
  await release(cursor);
  expect("zooming out keeps the end of the page", (await getState()).scrollY, end);

  // The screen of a headless Chrome is only 800x600, and a fullscreen page gets no
  // wheel events outside of it
  const inScreen = { x: 400, y: 300 };
  const fullscreenScale = "document.fullscreenElement?.style.scale";
  for (const scrollInZoom of [false, true]) {
    await zoomer.setOptions({ scrollInZoom });
    const exit = async () => {
      if (scrollInZoom) await press(inScreen);
      await release(inScreen);
    };
    await press(inScreen);
    await wheel(inScreen, -100);
    if (scrollInZoom) await release(inScreen);
    await exit();
    // Allowed because a button was just pressed
    await page.evaluate("document.querySelector('div').requestFullscreen().then(() => 1)");
    await sleep(500);
    await press(inScreen);
    await wheel(inScreen, -100);
    if (scrollInZoom) await release(inScreen);
    const name = scrollInZoom ? "also with scrollInZoom" : "zooms in fullscreen after the page was zoomed";
    expect(name, await page.evaluate(fullscreenScale), 2);
    await exit();
    expect("and ends there", await page.evaluate(fullscreenScale), "");
    await page.evaluate("document.exitFullscreen().then(() => 1)");
    await sleep(500);
  }
  await zoomer.setOptions({ scrollInZoom: false });

  await zoomer.worker.evaluate("chrome.storage.sync.remove('activationKey')");
  for (const [platform, key] of [["Win32", "rightClick"], ["MacIntel", "altKey"]]) {
    await page.setPlatform(platform);
    await page.open(await page.evaluate("location.href"));
    await sleep(500);
    await press(cursor, key);
    await wheel(cursor, -100, key);
    await expectScale(`${key} is the default on ${platform}`, 2);
    await release(cursor, key);
  }
}
/* With Shift as the activation key, it also has to scroll sideways after its release */
async function checkShiftScroll(page) {
  const { press, release, wheel, getState, evaluate } = page;
  const expectScale = async (name, scale) => expect(name, (await getState()).scale, scale);
  const setWidth = (width) =>
    evaluate(`for (const view of [window, frames[0]]) {
      view.document.body.style.width = "${width}";
      view.scrollTo(0, 0);
      view.addEventListener("keyup", ({ key }) => (window.lastKey = key));
    }`);
  const repeatShift = () =>
    page.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Shift",
      code: "ShiftLeft",
      windowsVirtualKeyCode: 16,
      modifiers: 8,
      autoRepeat: true,
    });
  await zoomer.setOptions({ activationKey: "shiftKey", scrollInZoom: true });
  await setWidth("5000px");
  for (const [place, point, view, focused] of [
    ["", cursor, "window", "window"],
    ["over an iframe, ", inFrame, "frames[0]", "window"],
    ["in a focused iframe, ", inFrame, "frames[0]", "frames[0]"],
    ["next to a focused iframe, ", cursor, "window", "frames[0]"],
  ]) {
    await evaluate(`{ ${focused}.focus(); window.lastKey = ""; }`);
    const getLeft = () => evaluate(`${view}.scrollX`);
    await press(point, "altKey");
    await wheel(point, -100, "altKey");
    await release(point, "altKey");
    await expectScale(`${place}Alt doesn't start the zoom of Shift`, 1);
    expect("and the page gets its release", await evaluate("lastKey"), "Alt");
    await evaluate(`{ ${view}.scrollTo(0, 0); window.lastKey = ""; }`);
    await press(point, "shiftKey");
    await wheel(point, -100, "shiftKey");
    await wheel(point, -100, "shiftKey");
    await expectScale(`${place}Shift zooms until its release`, 3);
    await release(point, "shiftKey");
    await press(point, "shiftKey");
    await wheel(point, 100, "shiftKey");
    if (!zoomer.isFirefox) await repeatShift(); // Like Windows while it's held
    expect(`${place}Shift scrolls sideways after its release`, (await getLeft()) > 0, true);
    await expectScale("and doesn't zoom", 3);
    await release(point, "shiftKey");
    await expectScale("and its release keeps the zoom", 3);
    await evaluate("window.lastKey = ''");
    await press(point, "altKey");
    await wheel(point, 100, "altKey");
    await expectScale(`${place}Alt zooms then`, 2);
    await release(point, "altKey");
    await expectScale("and its release keeps the zoom", 2);
    expect("and can't open the menu of the browser", await evaluate("lastKey"), "");
    const left = await getLeft();
    await press(point, "shiftKey");
    await wheel(point, 100, "shiftKey");
    await release(point, "shiftKey");
    expect("and Shift still scrolls", (await getLeft()) > left, true);
    await press(point, "shiftKey");
    await release(point, "shiftKey");
    expect(`${place}Shift alone ends the zoom`, (await getState()).isZoomed, false);
    await evaluate(`${view}.scrollTo(0, 0)`);
  }
  await setWidth("");
  await evaluate("window.focus()");
  await zoomer.setOptions({ activationKey: "rightClick", scrollInZoom: false });
}
/* Alt + Q toggles "Always follow cursor". The browser does it on its own, except while
the activation key is held too. */
async function checkFollowShortcut(page) {
  const { press, release, wheel, key: sendKey, getState, evaluate } = page;
  const { worker } = zoomer;
  await worker.evaluate(`{
    globalThis.follows = [];
    chrome.storage.sync.onChanged.addListener(({ alwaysFollowCursor: change }) =>
      change && follows.push(change.newValue));
  }`);
  const takeFollows = () => worker.evaluate("follows.splice(0).join()");
  const takeKeys = () => evaluate("keys.splice(0).join()");
  const isOurs = (activationKey) => /ctrl|shift/.test(activationKey);
  /* Like a user who already holds the activation key */
  const pressShortcut = async (activationKey, name = "KeyQ", modifiers = ["altKey"]) => {
    const held = [activationKey];
    for (const key of modifiers) {
      if (key == activationKey) continue;
      await sendKey("press", key, held);
      held.push(key);
    }
    await sleep(100);
    await sendKey("press", name, held);
    if (isOurs(activationKey)) // The browser handles the others
      for (let i = 0; i < 3; i++) await sendKey("press", name, held, true);
    await sendKey("release", name, held);
    while (held.length > 1) {
      const key = held.pop();
      await sendKey("release", key, held);
    }
    await sleep(200);
  };
  /* Chrome only lets users change it */
  const setShortcut = (shortcut) =>
    worker.evaluate(zoomer.isFirefox
      ? `chrome.commands.update({ name: "toggle-follow-cursor", shortcut: "${shortcut}" })`
      : `{
        const commands = [{ name: "toggle-follow-cursor", shortcut: "${shortcut}" }];
        chrome.commands.getAll = (callback) => callback(commands);
      }`);

  await evaluate(`{
    window.keys = [];
    for (const { document } of [window, frames[0]]) {
      document.body.prepend(document.createElement("input"));
      for (const type of ["keydown", "keyup"])
        document.addEventListener(type, ({ code }) => /^Key/.test(code) && keys.push(type));
    }
  }`);
  for (const [place, point, view] of [["", cursor, "window"], ["in an iframe, ", inFrame, "frames[0]"]]) {
    await evaluate(`${view}.focus(); ${view}.document.querySelector("input").focus()`);
    for (const key of ["ctrlKey", "shiftKey", "altKey", "rightClick"]) {
      await zoomer.setOptions({ activationKey: key, alwaysFollowCursor: true });
      await takeFollows();
      if (isOurs(key)) {
        await press(point, key);
        await pressShortcut(key);
        expect(`${place}Alt + Q with ${key} does nothing without zoom`, await takeFollows(), "");
        expect("and the page gets it", (await takeKeys()).startsWith("keydown"), true);
        await release(point, key);
      }
      await press(point, key);
      await wheel(point, -100, key);
      await takeKeys();
      await pressShortcut(key);
      expect(`${place}Alt + Q stops following once with ${key}`, await takeFollows(), "false");
      if (isOurs(key)) expect("and the page doesn't get it", await takeKeys(), "");
      await pressShortcut(key);
      expect("and starts it again", await takeFollows(), "true");
      expect("and the zoom stays", (await getState()).scale, 2);
      await release(point, key);
      // Chrome hides it from the page after its own shortcuts, until the mouse moves
      if (key == "altKey" && !zoomer.isFirefox) await page.move(point);
      await sleep(300);
      expect("until the key is released", (await getState()).isZoomed, false);
    }
  }
  await evaluate("window.focus(); document.querySelector('input').focus()");

  await zoomer.setOptions({ activationKey: "ctrlKey", scrollInZoom: true });
  await press(cursor, "ctrlKey");
  await wheel(cursor, -100, "ctrlKey");
  await release(cursor, "ctrlKey");
  await pressShortcut();
  expect("Alt + Q works with scrollInZoom", await takeFollows(), "false");
  await press(cursor, "ctrlKey");
  await pressShortcut("ctrlKey");
  expect("also while the activation key is held", await takeFollows(), "true");
  await release(cursor, "ctrlKey");
  expect("and its release keeps the zoom", (await getState()).isZoomed, true);
  await press(cursor, "ctrlKey");
  await release(cursor, "ctrlKey");
  expect("but ends it if nothing else was pressed", (await getState()).isZoomed, false);
  await zoomer.setOptions({ scrollInZoom: false });

  await press(cursor, "ctrlKey");
  await wheel(cursor, -100, "ctrlKey");
  if (!zoomer.isFirefox) {
    await pressShortcut("ctrlKey", "Backslash");
    expect("works if the keys type something", await takeFollows(), "false");
    const typed = await evaluate("document.querySelector('input').value");
    expect("which isn't typed", typed, "");
    await zoomer.setOptions({ alwaysFollowCursor: true });
    await takeFollows();
  }
  await evaluate(`document.dispatchEvent(new KeyboardEvent("keydown",
    { key: "q", code: "KeyQ", keyCode: 81, altKey: true, ctrlKey: true }))`);
  await sleep(100);
  expect("pages can't press it", await takeFollows(), "");
  await setShortcut("Alt+E");
  await pressShortcut("ctrlKey");
  expect("the old shortcut stops after a change while zoomed", await takeFollows(), "");
  await pressShortcut("ctrlKey", "KeyE");
  expect("and the new one works", await takeFollows(), "false");
  await setShortcut("");
  await pressShortcut("ctrlKey", "KeyE");
  expect("a removed shortcut does nothing", await takeFollows(), "");
  await release(cursor, "ctrlKey");
  await setShortcut("Ctrl+Shift+E");
  await zoomer.setOptions({ activationKey: "altKey" });
  await press(cursor, "altKey");
  await wheel(cursor, -100, "altKey");
  await pressShortcut("altKey", "KeyE", ["ctrlKey", "shiftKey"]);
  expect("works with two other keys", await takeFollows(), "true");
  await release(cursor, "altKey");
  await setShortcut("Alt+Q");
  if (!zoomer.isFirefox) await checkShortcutNames(worker);

  await evaluate(`for (const { document } of [window, frames[0]])
    document.querySelector("input").remove()`);
  await zoomer.setOptions({ activationKey: "rightClick", alwaysFollowCursor: true });
}
/* Chrome translates them and has symbols on Mac. Firefox always has the English ones. */
async function checkShortcutNames(worker) {
  for (const [shortcut, expected] of [
    ["Alt+Q", "altKey 81"],
    ["Ctrl+Shift+Y", "ctrlKey shiftKey 89"],
    ["Strg+Umschalttaste+Y", "ctrlKey shiftKey 89"],
    ["Alt+ÜstKrktr+1", "altKey shiftKey 49"],
    ["⌥⇧Q", "altKey shiftKey 81"],
    ["⇧⌘Y", "shiftKey metaKey 89"],
    ["⌃Q", "ctrlKey 81"],
    ["Ctrl+Alt+F2", "altKey ctrlKey 113"],
    ["F2", "113"],
    ["Alt+Komma", "null"],
    ["Medien – Stopp", "null"],
    ["", "null"],
  ]) {
    const parsed = await worker.evaluate(`(() => {
      const { keyCode = null, ...keys } = utils.parseShortcut("${shortcut}") || {};
      return [...Object.keys(keys).filter((key) => keys[key]), String(keyCode)].join(" ");
    })()`);
    expect(`understands "${shortcut}"`, parsed, expected);
  }
}
/* When the wheel scrolls, the page replaces the picture */
async function checkScreenshot(page) {
  const { press, release, wheel, sendWheel, getState, evaluate } = page;
  const getPicture = () =>
    evaluate(`document.querySelector("smoothzoom-screenshot")?.style.transform || ""`);
  const getHeader = () =>
    evaluate(`(() => {
      const { left, top } = document.querySelector("header").getBoundingClientRect();
      return Math.round(left) + " " + Math.round(top);
    })()`);
  const start = async (point, key) => {
    await press(point, key);
    await wheel(point, -100, key);
    await sleep(300); // The browser takes a while for the picture
  };
  const step = zoomer.isFirefox ? 102 : 100; // Three lines
  const end = async (point, key) => {
    await press(point, key);
    await release(point, key);
  };
  const expectEnd = async (name) => {
    const { isZoomed } = await getState();
    expect(name, `${isZoomed} ${await getPicture()}`, "false ");
  };
  await evaluate("scrollTo(0, 100)");
  await zoomer.setOptions({ useScreenshot: true });
  for (const holdToZoom of [true, false]) {
    await zoomer.setOptions({ holdToZoom });
    await start(cursor);
    expect("zooms into a screenshot", await getPicture(), "scale(2)");
    await release(cursor);
    if (!holdToZoom) await wheel(cursor, -100);
    if (!holdToZoom) expect("which the wheel zooms further", await getPicture(), "scale(3)");
    if (!holdToZoom) await end(cursor);
    await expectEnd(`and ends, ${holdToZoom ? "with" : "without"} holdToZoom`);
  }
  await zoomer.setOptions({ holdToZoom: true, scrollInZoom: true });
  // Where the zoom puts the header, which doesn't scroll
  const header = await getHeader();
  const [left, top] = header.split(" ");
  const zoomedHeader = `${2 * left - cursor.x} ${2 * top - cursor.y}`;
  for (const key of ["rightClick", "altKey", "ctrlKey", "shiftKey"]) {
    await zoomer.setOptions({ activationKey: key });
    await evaluate("scrollTo(0, 100)");
    await start(cursor, key);
    await release(cursor, key);
    expect(`${key} shows a screenshot with scrollInZoom`, await getPicture(), "scale(2)");
    await wheel(cursor, 100);
    await sleep(300);
    const { scale, scrollY } = await getState();
    expect("the wheel scrolls the page instead", `${await getPicture()} ${scale} ${scrollY}`, ` 2 ${100 + step}`);
    expect("which is in the same place", await getHeader(), zoomedHeader);
    const zoomKey = key == "shiftKey" ? "altKey" : key; // See checkShiftScroll()
    await press(cursor, zoomKey);
    await wheel(cursor, -100, zoomKey);
    await release(cursor, zoomKey);
    expect("the key zooms further", (await getState()).scale, 3);
    await end(cursor, key);
    await expectEnd("and ends the zoom");
    expect("the page stays there", (await getState()).scrollY, 100 + step);
    expect("and the header too", await getHeader(), header);
  }
  await evaluate("document.body.style.width = '5000px'");
  await start(cursor, "shiftKey");
  await release(cursor, "shiftKey");
  await press(cursor, "shiftKey");
  await wheel(cursor, 100, "shiftKey");
  await release(cursor, "shiftKey");
  expect("Shift scrolls sideways from a screenshot", (await evaluate("scrollX")) > 0, true);
  expect("and its release keeps the zoom", (await getState()).scale, 2);
  await end(cursor, "shiftKey");
  await expectEnd("Shift alone ends it");
  await evaluate("document.body.style.width = ''; scrollTo(0, 0)");
  await zoomer.setOptions({ activationKey: "rightClick" });

  await start(inFrame);
  await release(inFrame);
  expect("shows a screenshot over an iframe", await getPicture(), "scale(2)");
  for (let i = 0; i < 2; i++) await wheel(inFrame, 100);
  expect("the wheel scrolls the iframe", (await evaluate("frames[0].scrollY")) > 0, true);
  await end(inFrame);
  await expectEnd("ends over an iframe");

  await evaluate(`{
    scrollTo(0, 0);
    const el = document.body.appendChild(document.createElement("dialog"));
    el.innerHTML = "<div style='height: 200px; overflow: auto'><p style='height: 900px'>Dialog";
    el.showModal();
  }`);
  const inDialog = { x: 600, y: 375 };
  await start(inDialog);
  await release(inDialog);
  await wheel(inDialog, 100);
  await sleep(300);
  const getDialog = `document.querySelector("dialog").style.scale + " " +
    document.querySelector("dialog div").scrollTop + " " + scrollY`;
  expect("the wheel scrolls inside of a dialog", await evaluate(getDialog), `2 ${step} 0`);
  await end(inDialog);
  await expectEnd("ends over a dialog");
  await evaluate("document.querySelector('dialog').remove()");

  await evaluate("document.querySelector('div').style.height = '100px'");
  await evaluate("document.querySelector('iframe').style.display = 'none'");
  await start(cursor);
  await release(cursor);
  await wheel(cursor, 100);
  const [, movedTop] = (await getHeader()).split(" ");
  expect("the wheel moves the view of a page that fits", movedTop < -cursor.y, true);
  await end(cursor);
  await expectEnd("and it ends");
  await evaluate("document.querySelector('div').style.height = '3000px'");
  await evaluate("document.querySelector('iframe').style.display = ''");

  // Before the picture is there, and while the last step still moves it
  for (const isMoving of [false, true]) {
    if (isMoving) await start(cursor);
    else await press(cursor);
    await sendWheel(cursor, 0, -100, "rightClick");
    await page.mouse("release", cursor, "right");
    await sendWheel(cursor, 0, 100);
    if (isMoving) await end(cursor);
    else {
      await sleep(1000);
      // The picture could already be there. Then the wheel replaces it.
      const expected = (await getPicture()) ? 0 : step;
      expect("the page never scrolls behind the screenshot", (await getState()).scrollY, expected);
      await evaluate("scrollTo(0, 0)");
      await end(cursor);
    }
    await sleep(500);
    await expectEnd(`ends if the key was released ${isMoving ? "while it moves" : "too early"}`);
  }

  await evaluate("document.querySelector('div').requestFullscreen().then(() => 1)");
  await sleep(500);
  const inScreen = { x: 400, y: 300 };
  await start(inScreen);
  await release(inScreen);
  await wheel(inScreen, -100);
  expect("the wheel zooms a screenshot in fullscreen", await getPicture(), "scale(3)");
  await end(inScreen);
  await expectEnd("and it ends there");
  await evaluate("document.exitFullscreen().then(() => 1)");
  await sleep(500);
  await zoomer.setOptions({ useScreenshot: false, scrollInZoom: false });
}
/* "Only on start": the page replaces the picture as soon as it stands still */
async function checkBriefScreenshot(page) {
  const { press, release, wheel, sendWheel, getState, evaluate } = page;
  // The picture and the page in each frame, and what they do with the header
  await evaluate(`{
    window.record = () => {
      window.frameStates = [];
      const id = (window.recording = {});
      const next = () => {
        if (window.recording != id) return;
        const el = document.querySelector("smoothzoom-screenshot");
        const { style } = document.documentElement;
        const { left, top } = document.querySelector("header").getBoundingClientRect();
        frameStates.push({
          picture: el ? new DOMMatrix(getComputedStyle(el).transform).a : 0,
          page: style.transform ? new DOMMatrix(getComputedStyle(document.documentElement).transform).a : 0,
          left, top, scrollY,
        });
        requestAnimationFrame(next);
      };
      next();
    };
    window.getPicture = () => document.querySelector("smoothzoom-screenshot")?.style.transform || "";
    window.addEventListener("scroll", () => (window.scrolls = (window.scrolls || 0) + 1));
  }`);
  const getPicture = () => evaluate("getPicture()");
  const expectPage = async (name, scale) =>
    expect(name, `${await getPicture()} ${(await getState()).scale}`, " " + scale);
  const expectEnd = async (name) =>
    expect(name, `${(await getState()).isZoomed} ${await getPicture()}`, "false ");
  const start = async (point, ...deltas) => {
    await press(point);
    for (const delta of deltas) await sendWheel(point, 0, delta, "rightClick");
    await sleep(900); // The browser takes a while for the picture
  };
  const getHeader = () => evaluate(`(() => {
    const { left, top } = document.querySelector("header").getBoundingClientRect();
    return Math.round(left) + " " + Math.round(top);
  })()`);
  await evaluate("scrollTo(0, 100)");
  await sleep(100);
  const header = await getHeader();
  const [left, top] = header.split(" ");
  await zoomer.setOptions({ useScreenshot: true, screenshotOnlyMoving: true });
  for (const alwaysFollowCursor of [true, false]) {
    await zoomer.setOptions({ alwaysFollowCursor });
    await evaluate("window.scrolls = 0; record()");
    await start(cursor, -100);
    const states = await evaluate("window.recording = null, frameStates");
    const last = states.map(({ picture }) => picture > 0).lastIndexOf(true);
    expect("a picture moves first", states.some(({ picture }) => picture > 1 && picture < 2), true);
    expect("until it's there", states[last].picture > 1.9 || states[last].picture, true);
    const after = states.slice(last + 1);
    expect("then the page is at the same zoom in all frames",
      after.length > 0 && after.every(({ page }) => page == 2), true);
    expect("and in the same place", after.every(({ left: x, top: y, scrollY }) =>
      Math.abs(x - (2 * left - cursor.x)) < 1 && Math.abs(y - (2 * top - cursor.y)) < 1 && scrollY == 100), true);
    expect("the page doesn't get a scroll event", await evaluate("scrolls"), 0);
    await wheel(cursor, -100);
    await expectPage("the wheel zooms the page further", 3);
    await wheel(cursor, 100);
    await expectPage("and back", 2);
    const point = { x: cursor.x - 100, y: cursor.y };
    await page.send?.("Input.dispatchMouseEvent", { type: "mouseMoved", ...point, button: "right", buttons: 2 });
    await sleep(100);
    if (!zoomer.isFirefox) {
      const movedLeft = +(await getHeader()).split(" ")[0];
      expect(alwaysFollowCursor ? "the page follows the mouse" : "the page doesn't follow the mouse",
        movedLeft, 2 * left - (alwaysFollowCursor ? point.x : cursor.x));
    }
    for (let i = 0; i < 3; i++) await wheel(cursor, 100);
    await expectPage("the wheel zooms out", 0.8);
    await release(cursor);
    await expectEnd("and it ends");
    expect("the header is where it was", await getHeader(), header);
    expect("and the page too", (await getState()).scrollY, 100);
  }
  await zoomer.setOptions({ alwaysFollowCursor: true });

  await start(cursor, 100);
  await expectPage("zooming out from the original size", 0.9);
  await release(cursor);
  await evaluate("record()");
  await start(cursor, 100);
  expect("never shows a picture", await evaluate("window.recording = null, frameStates.every(({ picture }) => !picture)"), true);
  await release(cursor);

  // More steps while it moves
  await zoomer.setOptions({ transition: 600 });
  await press(cursor);
  await wheel(cursor, -100);
  await wheel(cursor, -100);
  expect("the picture stays until the last step ends", await getPicture(), "scale(3)");
  await sleep(800);
  await expectPage("and then the page is there", 3);
  await release(cursor);
  await sleep(300);
  await expectEnd("and it ends");
  await press(cursor);
  await wheel(cursor, -100);
  await release(cursor);
  await sleep(300);
  await expectEnd("ends if the key is released while the picture moves");
  expect("and nothing stays", await getHeader(), header);

  await press(cursor);
  await wheel(cursor, -100);
  await zoomer.setOptions({ screenshotOnlyMoving: false });
  await sleep(800);
  expect("the picture stays if the option is turned off in the meantime", await getPicture(), "scale(2)");
  await zoomer.setOptions({ screenshotOnlyMoving: true });
  await expectPage("and the page comes if it's turned on", 2);
  await release(cursor);
  await sleep(300);
  await expectEnd("and it ends");

  await zoomer.setOptions({ transition: 0 });
  await evaluate("record()");
  await start(cursor, -100);
  const states = await evaluate("window.recording = null, frameStates");
  expect("without a transition, the picture is shown at once",
    states.some(({ picture }) => picture == 2) && !states.some(({ picture }) => picture > 1 && picture < 2), true);
  expect("and never the page without zoom after it",
    states.slice(states.findIndex(({ picture }) => picture == 2)).every(({ picture, page }) => picture == 2 || page == 2), true);
  await expectPage("then the page replaces it", 2);
  await release(cursor);
  await expectEnd("and it ends");
  await zoomer.setOptions({ transition: 200, holdToZoom: false });
  await start(cursor, -100);
  await release(cursor);
  await expectPage("the page stays zoomed without holdToZoom", 2);
  await press(cursor);
  await release(cursor);
  await expectEnd("until the key is pressed again");

  // The wheel already scrolls while the picture moves
  await zoomer.setOptions({ holdToZoom: true, scrollInZoom: true, transition: 600 });
  const step = zoomer.isFirefox ? 102 : 100; // Three lines
  await press(cursor);
  await wheel(cursor, -100);
  await page.mouse("release", cursor, "right");
  await sendWheel(cursor, 0, 100);
  await sleep(1600);
  await expectPage("the page replaces it with scrollInZoom", 2);
  expect("and scrolls once", (await getState()).scrollY, 100 + step);
  await press(cursor);
  await release(cursor);
  await sleep(300);
  await expectEnd("and it ends");
  await zoomer.setOptions({ transition: 200, scrollInZoom: false });
  await evaluate("scrollTo(0, 0)");

  await start(inFrame, -100);
  await expectPage("the page replaces it over an iframe", 2);
  await wheel(inFrame, -100);
  await expectPage("where the wheel zooms further", 3);
  await release(inFrame);
  await expectEnd("and it ends");

  await evaluate(`{
    const el = document.body.appendChild(document.createElement("dialog"));
    el.textContent = "Dialog";
    el.showModal();
  }`);
  await start({ x: 600, y: 375 }, -100);
  expect("a dialog is zoomed too", await evaluate("getPicture() + document.querySelector('dialog').style.scale"), "2");
  await release({ x: 600, y: 375 });
  await expectEnd("and it ends");
  await evaluate("document.querySelector('dialog').remove()");

  await press(cursor); // Allowed because a button was just pressed
  await release(cursor);
  await evaluate("document.querySelector('div').requestFullscreen().then(() => 1)");
  await sleep(500);
  const inScreen = { x: 400, y: 300 };
  const getFullscreen = () =>
    evaluate("getPicture() + ' ' + document.fullscreenElement.style.scale");
  await start(inScreen, -100);
  expect("the element in fullscreen replaces it", await getFullscreen(), " 2");
  await wheel(inScreen, -100);
  expect("and zooms further", await getFullscreen(), " 3");
  await release(inScreen);
  expect("and ends", await getFullscreen(), " ");
  await evaluate("document.exitFullscreen().then(() => 1)");
  await sleep(500);
  await zoomer.setOptions({ useScreenshot: false, screenshotOnlyMoving: false });
}
/* They load the scripts on their own, and one of them could be missing */
async function checkOwnPages() {
  const root = await zoomer.worker.evaluate("chrome.runtime.getURL('')");
  await zoomer.setOptions({ holdToZoom: true });
  for (const path of ["index.html", "updated/2.0/updated.html", "updated/2.1/updated.html", "donate/index.html"]) {
    const { press, wheel, release, getState, evaluate } = await zoomer.openPage(root + path);
    await zoomer.setOptions({ scrollInZoom: true });
    await press(cursor);
    await wheel(cursor, -100);
    await release(cursor);
    expect(`${path} zooms`, (await getState()).isZoomed, true);
    await zoomer.setOptions({ scrollInZoom: false });
    await sleep(600);
    expect("and follows the options", (await getState()).isZoomed, false);
    if (!path.startsWith("updated/2.0")) continue;
    // It has its own copy of some options, and makes these buttons on its own
    await evaluate("document.querySelector('#sounds [value=wood]').click()");
    await sleep(300);
    const getSound = "chrome.storage.sync.get('sound').then(({ sound }) => sound)";
    expect("it saves the sound that gets picked", await evaluate(getSound), "wood");
    await zoomer.setOptions({ sound: "cork" });
    const shown = await evaluate("document.querySelector('#sounds :checked').value");
    expect("and shows the one from the popup", shown, "cork");
    await zoomer.setOptions({ sound: "bubble" });
    // An old value without steps, then the same steps as in the popup
    await zoomer.setOptions({ strength: 0.42 });
    const getStrength = `chrome.storage.sync.get("strength").then(({ strength }) =>
      document.querySelector("#strength").textContent + " " + strength)`;
    expect("an old strength stays", await evaluate(getStrength), "+88% 0.42");
    for (const [name, change, expected] of [
      ["an arrow key", `new KeyboardEvent("keydown", { key: "ArrowRight" })`, "+90% 0.4333"],
      ["the slider", `(el.value = -0.12, new Event("change"))`, "+5% -0.1333"],
    ]) {
      await evaluate(`(() => {
        const el = document.querySelector("[data-key=strength]");
        el.dispatchEvent(${change});
      })()`);
      await sleep(300);
      expect(`${name} goes to a step`, await evaluate(getStrength), expected);
    }
    await zoomer.setOptions({ strength: 0.5 });
  }
}
/* Without the extension, like most visitors of zoom.k1k1.dev. There's no chrome.storage. */
async function checkDemo(url) {
  for (const [path, isReady] of [
    ["index.html", `document.querySelector("#content.ready")`],
    ["updated/2.0/updated.html", `document.querySelector("#freeze[aria-pressed]")`],
    ["updated/2.1/updated.html", `document.querySelector(".language .flag")`],
  ]) {
    const page = await zoomer.openPage(`${url}dist/${path}`);
    expect(`${path} works on the website`, await page.evaluate(`!!${isReady}`), true);
  }
}
/* It opens the same page of the extension instead. The answers don't come from the real
website, so that this works offline and before a new page is online. */
async function checkWebsite() {
  const website = "https://zoom.k1k1.dev";
  const root = await zoomer.worker.evaluate("chrome.runtime.getURL('')");
  const page = await zoomer.createPage({ width: 1200, height: 750 });
  await page.activate();
  for (const [path, expected] of [
    ["/", "index.html"],
    ["/donate/", "donate/index.html"],
    ["/updated/2.0/updated", "updated/2.0/updated.html"],
    ["/updated/2.1/updated", "updated/2.1/updated.html"],
    ["/updated/99.0/updated", "index.html"],
  ]) {
    await page.send("Fetch.enable", { patterns: [{ urlPattern: website + "/*" }] });
    const paused = page.waitFor(({ method }) => method == "Fetch.requestPaused");
    const opened = page.waitFor(
      ({ method, params }) =>
        method == "Page.frameNavigated" && params.frame.url.startsWith(root)
    );
    page.send("Page.navigate", { url: website + path }).catch(() => {});
    const { requestId } = (await paused).params;
    await page.send("Fetch.fulfillRequest", {
      requestId,
      responseCode: 200,
      responseHeaders: [{ name: "Content-Type", value: "text/html" }],
      body: Buffer.from("<p>Website</p>").toString("base64"),
    });
    const isTimeout = Symbol();
    const result = await Promise.race([opened, sleep(3000).then(() => isTimeout)]);
    const url = result == isTimeout ? "the website" : result.params.frame.url.replace(root, "");
    expect(`zoom.k1k1.dev${path} opens our own page`, url, expected);
    await sleep(300);
  }
}
/* Tabs that aren't reloaded after the extension was updated, or removed and installed
again. The old scripts still run in them. */
async function checkOpenTabs(url) {
  const page = await zoomer.openPage(url);
  const { press, release, wheel, evaluate, activate } = page;
  const getScale = async (point) => {
    await press(point);
    await wheel(point, -100);
    const { scale } = await page.getState();
    await release(point);
    return scale;
  };
  const load = async () => {
    await zoomer.send("Extensions.loadUnpacked", { path: resolve("dist") });
    await sleep(1500);
    const { targetInfos } = await zoomer.send("Target.getTargets");
    const { targetId } = targetInfos.find(
      ({ type, url }) => type == "service_worker" && url.includes(zoomer.id)
    );
    await activate(); // It could have opened a page
    return zoomer.attach(targetId);
  };
  const check = async (name, worker) => {
    await worker.evaluate("chrome.storage.sync.set({ strength: 0.75 })");
    await sleep(150);
    expect(`${name}, open tabs use the new options`, await getScale(cursor), 3.5);
    expect("also in frames", await getScale(inFrame), 3.5);
    await worker.evaluate("chrome.storage.sync.set({ activationKey: 'altKey' })");
    await sleep(150);
    expect("and nothing else zooms", await getScale(cursor), 1);
    await worker.evaluate("chrome.storage.sync.clear()");
    await sleep(150);
  };
  await evaluate("scrollTo(0, 0)");
  const updated = await load();
  await check("after an update", updated);
  // Its form would open and cover the page
  await updated.evaluate("chrome.runtime.setUninstallURL('')");
  await zoomer.send("Extensions.uninstall", { id: zoomer.id });
  await sleep(300);
  expect("without the extension, open tabs don't zoom", await getScale(cursor), 1);
  const worker = await load();
  await check("after installing it again", worker);
  // E.g. if the page was still loading, it gets the scripts twice
  await worker.evaluate("control.injectIntoOpenTabs()");
  await sleep(500);
  expect("scripts that start twice zoom once, also in frames", await getScale(inFrame), 2);
  // Harmless, the browser refuses the shared scripts then
  const others = zoomer.errors.filter((text) => !/has already been declared/.test(text));
  zoomer.errors.splice(0, Infinity, ...others);
}
/* The one in the toolbar. It should only change while the zoom is active. */
async function checkIcon({ press, release, wheel, activate, reload }, url) {
  const { worker } = zoomer;
  await sleep(1500); // The icon is still returning from the last zoom
  await worker.evaluate(`{
    globalThis.icons = [];
    // Another page in Firefox, where the background can't be reached from outside
    const { action } = (chrome.extension?.getBackgroundPage?.() || globalThis).chrome;
    const { setIcon } = action;
    action.setIcon = (details, callback) => {
      const { tabId, path } = details;
      icons.push({ tabId, isNormal: !!path, file: path && Object.values(path)[0] });
      setIcon.call(action, details, callback);
    };
  }`);
  const takeIcons = () => worker.evaluate("icons.splice(0)");
  const expectActive = async (name) => {
    const icons = await takeIcons();
    expect(name, icons.length > 1 && !icons.at(-1).isNormal, true);
    expect("only in one tab", new Set(icons.map(({ tabId }) => tabId)).size, 1);
  };
  const expectNormal = async (name) => {
    await sleep(1500); // It returns smoothly
    const { isNormal, file } = (await takeIcons()).at(-1) || {};
    expect(name, isNormal, true);
    // Firefox also reports missing files as ok
    const load = `fetch("${file}").then((response) => response.blob())`;
    const canShow = await worker.evaluate(
      `${load}.then(createImageBitmap).then(() => true, () => false)`
    );
    expect("and its picture exists", canShow, true);
    await sleep(500);
    expect("and then it doesn't change anymore", (await takeIcons()).length, 0);
  };

  if (!zoomer.isFirefox) await checkDrawing(worker);

  await zoomer.setOptions({ activationKey: "rightClick" });
  await sleep(1000); // It could still return from the last zoom
  await takeIcons();
  await press(cursor);
  await release(cursor);
  expect("a right click doesn't change the icon", (await takeIcons()).length, 0);
  await press(cursor);
  await wheel(cursor, -100);
  await sleep(500);
  await expectActive("the icon moves while zoomed");
  await release(cursor);
  await expectNormal("the icon is normal after the zoom");

  await zoomer.setOptions({ animateIcon: false });
  await press(cursor);
  await wheel(cursor, -100);
  await sleep(500);
  expect("without animateIcon, it doesn't change", (await takeIcons()).length, 0);
  await zoomer.setOptions({ animateIcon: true });
  await sleep(500);
  await expectActive("animateIcon can be turned on while zoomed");
  await zoomer.setOptions({ animateIcon: false });
  await expectNormal("and off");
  await release(cursor);
  await zoomer.setOptions({ animateIcon: true });
  await sleep(500);
  expect("it doesn't start without the zoom", (await takeIcons()).length, 0);

  await zoomer.setOptions({ holdToZoom: false });
  await press(cursor);
  await wheel(cursor, -100);
  await release(cursor);
  await zoomer.openPage(url); // Covers the first one
  await expectNormal("the icon is normal in the background");
  await activate();
  await sleep(1000);
  await expectActive("the icon moves again when the tab is shown");
  await reload();
  await expectNormal("the icon is normal after a reload");
}
/* Otherwise, the icon would jump when the zoom starts and ends. The code that draws it
is the same in Firefox, but it can't be reached there. */
async function checkDrawing(worker) {
  const difference = await worker.evaluate(`(async () => {
    const { icons, action } = chrome.runtime.getManifest();
    const drawn = toolbarIcon.drawStill();
    let difference = Object.keys(drawn).join() == Object.keys(icons).join() ? 0 : 255;
    for (const [size, file] of Object.entries({ ...icons, ...action.default_icon })) {
      const response = await fetch("/" + file);
      const image = await createImageBitmap(await response.blob());
      const ctx = new OffscreenCanvas(size, size).getContext("2d");
      ctx.drawImage(image, 0, 0);
      ctx.getImageData(0, 0, size, size).data.forEach((value, i) => {
        if (i % 4 == 3) // Colors of transparent pixels get lost
          difference = Math.max(difference, Math.abs(value - drawn[size].data[i]));
      });
    }
    return difference;
  })()`);
  expect("the files of the icon look like its drawing", difference, 0);
}
