// Renders the screenshots for the store into store/images/: situations in which people use
// the extension. Each one is a page in store/source-2/, before and
// after the real extension from dist/ zooms into its element with data-zoom.
// The tiles have their own script, store/source-2/faces/render.mjs.
// Other colors and fonts from store/source-2/images.css go into a folder with their
// names. The fonts have to be installed.
// Usage: node store/render-2.mjs [theme font], e.g. node store/render-2.mjs peach sitka
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openChrome } from "../scripts/chrome.mjs";
import { createStage, openPopup, startServer } from "./stage.mjs";

const size = { width: 1280, height: 720 };
const names = process.argv.slice(2);
const [theme, font] = names.length ? names : ["navy", "rubik"];
const folder = `store/images/${names.length ? `${theme}-${font}/` : ""}`;

const chrome = await openChrome();
const captures = join(chrome.temporary, "captures");
const server = await startServer({ captures });
const source = server.url + "store/source-2/";
const getUrl = (name) => `${source}${name}.html`;
mkdirSync(captures);

try {
  const portrait = await chrome.createPage({ width: 560, height: 400, deviceScaleFactor: 3 });
  await portrait.activate();
  await portrait.open(getUrl("portrait"));
  await portrait.evaluate("ready");
  await portrait.capture(join(captures, "portrait.png"));

  // The video of the lesson has 1920 x 1080 pixels
  const slide = await chrome.createPage({ ...size, deviceScaleFactor: 1.5 });
  await slide.activate();
  await slide.open(source + "slide.html");
  await slide.capture(join(captures, "slide.png"));

  const stage = await createStage(chrome, { ...size, deviceScaleFactor: 2 });
  await stage.activate();
  await stage.open(source + "dashboard.html");
  const popup = await openPopup(chrome, source, {}, 3);
  await popup.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "light" }],
  });
  // The logo and the arrow below the list move at the start
  await popup.evaluate(`document.getAnimations()
    .filter(({ effect }) => effect.getComputedTiming().endTime < Infinity)
    .forEach((animation) => animation.finish())`);
  await popup.capture(join(captures, "popup.png"), popup.area);
  await popup.close();
  await stage.activate();
  await stage.setOptions({ transition: 0 });

  const views = {};
  for (const name of ["dashboard", "portraits", "offer", "lesson"]) {
    await openPage(stage, name);
    await stage.capture(join(captures, name + ".png"));
    for (const target of await getTargets(stage)) {
      const file = `${name}-${target.view}`;
      views[file] = await zoomIn(stage, target);
      await stage.capture(join(captures, file + ".png"));
      await openPage(stage, name);
    }
  }

  const page = await chrome.createPage({ width: 1400, height: 5000 });
  await page.activate();
  await page.open(getUrl("images"));
  const areas = await page.evaluate(`compose(${JSON.stringify(views)}, "${theme}", "${font}")`);
  mkdirSync(folder, { recursive: true });
  for (const [name, area] of Object.entries(areas)) await page.capture(`${folder}${name}.png`, area);
} finally {
  await chrome.close();
  server.close();
}

async function openPage(stage, name) {
  await stage.open(getUrl(name));
  await stage.evaluate("globalThis.ready"); // Only the ones with photos
}
/* The elements that have to be in the middle, and how much bigger */
function getTargets(stage) {
  return stage.evaluate(`[...document.querySelectorAll("[data-zoom]")].map((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const { view = "zoomed", zoom } = element.dataset;
    return { x: x + width / 2, y: y + height / 2, view, zoom: +zoom };
  })`);
}
/* Returns what is in view, and where the cursor is */
async function zoomIn(stage, { x, y, zoom }) {
  const getView = (zoom) => ({
    x: x - size.width / zoom / 2,
    y: y - size.height / zoom / 2,
  });
  await stage.sendMouse("mousePressed", { x, y }, { clickCount: 1 });
  const cursor = await stage.zoomTo(zoom, getView);
  return { ...getView(zoom), zoom, cursor };
}
