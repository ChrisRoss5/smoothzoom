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

  await checkShiftScroll(page);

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
  await zoomer.setOptions({ transition: 200 });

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
