// Checks on real sites that nothing moves by itself: at 1x while zoomed, at 2x,
// and after the zoom. Animated pages can give false alarms, so look at the names.
// Usage: npm run check [url...], or npm run check:firefox [url...]
import { openZoomer, sleep } from "./zoomer.mjs";

const defaultUrls = [
  "https://github.com/ChrisRoss5/smoothzoom",
  "https://en.wikipedia.org/wiki/Zoom",
  "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe",
];
const ownUrls = process.argv.slice(2).filter((arg) => arg != "--firefox");
const urls = ownUrls.length ? ownUrls : defaultUrls;
const cursor = { x: 600, y: 400 };
const zoomer = await openZoomer();
let hasFailed = false;

try {
  for (const url of urls) {
    try {
      await checkSite(url);
    } catch (error) {
      hasFailed = true;
      console.log(url + "\n  " + error.message);
    }
  }
} finally {
  await zoomer.close();
}
if (zoomer.errors.length) console.log("Errors in the extension:", zoomer.errors);
process.exit(hasFailed || zoomer.errors.length ? 1 : 0);

async function checkSite(url) {
  const page = await zoomer.openPage(url);
  await page.evaluate(`(${addSnapshot})()`);
  await page.evaluate("scrollTo(0, 300)");
  await sleep(800);
  await page.evaluate("snapshot.take()");
  await sleep(900);
  const count = await page.evaluate("snapshot.removeMoving()");
  const results = [];
  const compare = async (name, scale) => {
    const moved = await page.evaluate(
      `snapshot.compare(${scale}, ${cursor.x}, ${cursor.y})`
    );
    results.push({ name, moved });
  };

  await page.press(cursor);
  await page.wheel(cursor, -100);
  const { scale } = await page.getState();
  if (scale != 2) throw new Error(`Expected a zoom of 2x, but it's ${scale}x`);
  await compare("at 2x", 2);
  await page.wheel(cursor, 100);
  await compare("at 1x", 1);
  await page.release(cursor);
  if ((await page.getState()).isZoomed) throw new Error("The zoom didn't end");
  await compare("after", 1);

  console.log(`${url} (${count} elements)`);
  for (const { name, moved } of results) {
    if (moved.length) hasFailed = true;
    console.log(`  ${name}: ${moved.length} moved ${moved.slice(0, 5).join(", ")}`);
  }
}

/* Runs in the page */
function addSnapshot() {
  let elements = [];
  const getRect = (el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return [x, y, width, height];
  };
  const findAll = (root) =>
    [...root.querySelectorAll("*")].flatMap((el) =>
      el.shadowRoot ? [el, ...findAll(el.shadowRoot)] : [el]
    );
  const isVisible = ([x, y, width, height]) =>
    width && height && x < innerWidth && y < innerHeight && x + width > 0 && y + height > 0;
  window.snapshot = {
    take() {
      elements = findAll(document.body)
        .map((el) => ({ el, rect: getRect(el) }))
        .filter(({ rect }) => isVisible(rect));
    },
    /* E.g. animations. Returns how many elements are left. */
    removeMoving() {
      elements = elements.filter(({ el, rect }) =>
        getRect(el).every((value, i) => Math.abs(value - rect[i]) < 0.1)
      );
      return elements.length;
    },
    compare(scale, originX, originY) {
      return elements
        .filter(({ el, rect: [x, y, width, height] }) => {
          const expected = [
            originX + (x - originX) * scale,
            originY + (y - originY) * scale,
            width * scale,
            height * scale,
          ];
          const rect = getRect(el);
          return el.isConnected && rect.some((value, i) => Math.abs(value - expected[i]) > scale);
        })
        .map(({ el }) => el.localName + (el.id && "#" + el.id));
    },
  };
}
