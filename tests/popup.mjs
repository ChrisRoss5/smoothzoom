// Opens the popup with all combinations of its options, and checks that everything
// that is visible can be used, and nothing else.
// Usage: npm test, or node tests/popup.mjs
import { openZoomer, sleep } from "./zoomer.mjs";

const zoomer = await openZoomer();
let failed = 0;

try {
  const size = { width: 356, height: 600 };
  await run(await zoomer.openPage(`chrome-extension://${zoomer.id}/popup/popup.html`, size));
} finally {
  await zoomer.close();
}
expect("no errors in the extension", zoomer.errors.length, 0);
console.log(failed ? `${failed} failed` : "All passed");
process.exit(failed ? 1 : 0);

function expect(name, value, expected) {
  const isEqual = value === expected;
  if (!isEqual) failed++;
  console.log(isEqual ? `ok      ${name}` : `FAILED  ${name}: ${value} instead of ${expected}`);
}
async function run({ evaluate }) {
  await evaluate(`{
    globalThis.find = (selector) => document.querySelector(selector);
    globalThis.content = find("#content");
    globalThis.finish = async () => {
      // Opening settings can also scroll to them
      for (let i = 0; i < 3; i++) {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        for (const animation of document.getAnimations())
          if (isFinite(animation.effect.getComputedTiming().endTime)) animation.finish();
      }
    };
    /* What a click in the middle of these would miss */
    globalThis.getMissed = (selector) =>
      [...document.querySelectorAll(selector)].filter((el) => {
        if (!el.checkVisibility({ visibilityProperty: true })) return false;
        const scroller = find("#scroller");
        if (scroller.contains(el)) {
          const middle = scroller.getBoundingClientRect().top + scroller.clientHeight / 2;
          scroller.scrollBy({ top: el.getBoundingClientRect().top - middle, behavior: "instant" });
        }
        const { left, top, width, height } = el.getBoundingClientRect();
        if (!width || !height) return false;
        // Only the left edge of a hint is visible
        const x = el.matches(".info") ? 348 : left + width / 2;
        return !el.contains(document.elementFromPoint(x, top + height / 2));
      }).map((el) => el.getAttribute("key") || el.id || el.textContent.trim().slice(0, 20));
  }`);
  const getHeight = () => evaluate("find('#popup').getBoundingClientRect().height");
  const getMissed = (selector) => evaluate(`getMissed("${selector}").join()`);
  const controls = "input[key], select, #own-sound button, .info";

  await evaluate("finish()");
  const height = await getHeight();
  expect("all main options can be used", await getMissed("#keys input, #main input, #main .info"), "");
  const reached = `(() => {
    const found = [];
    for (let y = 0; y < innerHeight; y += 3) for (let x = 0; x < innerWidth; x += 3) {
      const el = document.elementFromPoint(x, y);
      if (el?.closest("#more")) found.push(el.id || el.tagName);
    }
    return [...new Set(found)].join();
  })()`;
  expect("the hidden ones can't be clicked", await evaluate(reached), "");
  await evaluate("find('#more-toggle').click()");
  await sleep(700);
  expect("the choice is saved", await evaluate(
    "chrome.storage.sync.get('showMoreOptions').then((saved) => saved.showMoreOptions)"), true);
  expect("now the main ones can't be clicked", await evaluate(reached.replace("#more", "#main")), "");

  const warnings = await evaluate("document.querySelectorAll('.warning').length");
  let checked = 0;
  const problems = new Set();
  for (const options of combine(["noZoomOut", "customBackground", "playSounds"]))
    for (const { isSite, hasError } of combine(["isSite", "hasError"])) {
      await evaluate(`{
        find("#site").style.display = ${isSite} ? "" : "none";
        find("#sound-error").classList.toggle("shown", ${hasError});
        find("#sound-error").firstElementChild.textContent = "This sound is 3:25 long.";
        chrome.storage.sync.set(${JSON.stringify(options)});
      }`);
      await sleep(80);
      await evaluate("finish()");
      const name = JSON.stringify({ ...options, isSite, hasError });
      if ((await getHeight()) != height) problems.add("other height: " + name);
      const missed = await getMissed(`#keys input, #more-toggle, #reset, #review, #donate, ${controls}`);
      if (missed) problems.add(`${missed}: ${name}`);
      const hint = await evaluate(`(async () => {
        const scroller = find("#scroller");
        const { scrollHeight, clientHeight } = scroller;
        const max = scrollHeight - clientHeight;
        const states = [];
        for (const top of [0, max]) {
          scroller.scrollTo({ top, behavior: "instant" });
          await finish();
          const { classList } = find("#more");
          states.push(classList.contains("has-more-above") == (max > 1 && top > 1) &&
            classList.contains("has-more-below") == (max > 1 && top < max));
        }
        return states.every(Boolean);
      })()`);
      if (!hint) problems.add("wrong hint to scroll: " + name);
      checked++;
    }
  expect(`${checked} combinations of more options`, [...problems].join("; "), "");
  await zoomer.setOptions({ noZoomOut: false, customBackground: true, playSounds: true });
  for (let i = 1; i <= warnings; i++) {
    await evaluate(`document.querySelectorAll(".warning")[${i - 1}].hidden = false`);
    await evaluate("finish()");
    expect(`with ${i} warnings, everything can be used`, await getMissed(controls), "");
  }
  const allWarnings = await getHeight();
  expect("and Chrome doesn't cut it off", allWarnings <= 600 || allWarnings, true);
  await evaluate("find('#reset').click(), find('#reset').click()");
  await sleep(300);
  const saved = "chrome.storage.sync.get(null).then(JSON.stringify)";
  expect("resetting keeps only the open page", await evaluate(saved), '{"showMoreOptions":true}');
  await evaluate("find('#more-toggle').click()");
  await sleep(700);
  expect("back to the main options", await getMissed("#main input, #main .info"), "");
}
function combine(names) {
  return Array.from({ length: 2 ** names.length }, (_, i) =>
    Object.fromEntries(names.map((name, j) => [name, !!(i & (2 ** j))]))
  );
}
