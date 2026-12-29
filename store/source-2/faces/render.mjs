// Renders the tiles for the store into store/images/. The page gets zoomed by the real
// extension from dist/, like in store/render-2.mjs. With other colors and a font, it's a
// folder with their names.
// Usage: node store/source-2/faces/render.mjs [theme font]
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { openChrome } from "../../../scripts/chrome.mjs";
import { createStage, startServer } from "../../stage.mjs";

const size = { width: 1280, height: 720 };
const zoom = 8.8;
const images = "store/images/";
const [theme = "navy", font = "rubik"] = process.argv.slice(2);
const isOther = process.argv.length > 2;

const chrome = await openChrome();
const captures = join(chrome.temporary, "captures");
const server = await startServer({ captures });
const source = server.url + "store/source-2/";
mkdirSync(captures);

try {
  const portrait = await chrome.createPage({ width: 560, height: 400, deviceScaleFactor: 3 });
  await portrait.activate();
  await portrait.open(source + "portrait.html?version=angler");
  await portrait.evaluate("ready");
  await portrait.capture(join(captures, "portrait.png"));

  const stage = await createStage(chrome, { ...size, deviceScaleFactor: 2 });
  await stage.activate();
  await stage.open(source + "portraits.html?version=angler");
  await stage.evaluate("ready");
  await stage.setOptions({ transition: 0 });
  await stage.capture(join(captures, "portraits.png"));
  const area = await stage.evaluate(
    `document.querySelector("[data-view=closer]").getBoundingClientRect().toJSON()`
  );
  const target = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
  const getView = (zoom) => ({
    x: target.x - size.width / zoom / 2,
    y: target.y - size.height / zoom / 2,
  });
  await stage.sendMouse("mousePressed", target, { clickCount: 1 });
  const cursor = await stage.zoomTo(zoom, getView);
  const views = { "portraits-closer": { ...getView(zoom), zoom, cursor, target } };
  await stage.capture(join(captures, "portraits-closer.png"));

  const page = await chrome.createPage({ width: 1400, height: 7000 });
  await page.activate();
  await page.open(source + "faces/images.html");
  const areas = await page.evaluate(
    `composeFaces(${JSON.stringify(views)}, "${theme}", "${font}")`
  );
  for (const [name, area] of Object.entries(areas)) {
    const file = `${images}${isOther ? `${theme}-${font}/` : ""}${name}.png`;
    mkdirSync(dirname(file), { recursive: true });
    await page.capture(file, area);
  }
} finally {
  await chrome.close();
  server.close();
}
