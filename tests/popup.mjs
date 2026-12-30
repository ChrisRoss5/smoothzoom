// Opens the popup with all combinations of its options, and checks that everything
// that is visible can be used, and nothing else.
// Usage: npm test, npm run test:firefox, or node tests/popup.mjs [--firefox] [--update]
// With --update, it only copies the markup of the popup into more-options.html.
import { readFileSync, writeFileSync } from "node:fs";
import { openZoomer, sleep } from "./zoomer.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const copy = read("more-options.html");
const [, body] = read("../src/popup/popup.html").split(/<body[^>]*>\n|  <\/body>/);
const updated = copy.replace(
  /(<template id="popup-markup">\n)[^]*?(\n    <\/template>)/,
  (_, start, end) => start + body.trimEnd().replace(/^(?=.)/gm, "  ") + end
);
if (process.argv.includes("--update")) {
  writeFileSync(new URL("more-options.html", import.meta.url), updated);
  process.exit();
}

const zoomer = await openZoomer();
let failed = 0;
let page;

try {
  const size = { width: 356, height: 600 };
  page = await zoomer.worker.evaluate("chrome.runtime.getURL('popup/popup.html')");
  await run(await zoomer.openPage(page, size));
} finally {
  await zoomer.close();
}
expect("no errors in the extension", zoomer.errors.length, 0);
expect("more-options.html has the same markup", copy === updated, true);
console.log(failed ? `${failed} failed` : "All passed");
process.exit(failed ? 1 : 0);

function expect(name, value, expected) {
  const isEqual = value === expected;
  if (!isEqual) failed++;
  console.log(isEqual ? `ok      ${name}` : `FAILED  ${name}: ${value} instead of ${expected}`);
}
async function run(actions) {
  const { evaluate } = actions;
  const prepare = () => evaluate(`{
    globalThis.find = (selector) => document.querySelector(selector);
    globalThis.list = find("#options");
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    globalThis.finish = async () => {
      for (let i = 0; i < 3; i++) {
        await nextFrame();
        await nextFrame();
        for (const animation of document.getAnimations())
          if (isFinite(animation.effect.getComputedTiming().endTime)) animation.finish();
      }
    };
    /* Until the list stops. The number of frames is far more than it needs. */
    globalThis.settle = async () => {
      const places = [];
      let still = 0;
      while (still < 8 && places.length < 600) {
        places.push(list.scrollTop);
        await nextFrame();
        still = list.scrollTop == places.at(-1) ? still + 1 : 0;
      }
      return places;
    };
    /* Goes to the end and back, one option at a time. Each step has to move the list.
    The frames follow each other without waiting, or this would take minutes. */
    globalThis.getStuck = () => {
      const original = window.requestAnimationFrame;
      let frames = [];
      const step = (key) => {
        const before = list.scrollTop;
        document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
        let time = performance.now();
        for (let i = 0; frames.length && i < 600; i++) frames.shift()((time += 16));
        return list.scrollTop - before;
      };
      window.requestAnimationFrame = (callback) => frames.push(callback);
      try {
        step("Home");
        if (list.scrollTop) return "not at the start";
        let steps = 0;
        while (steps < 30 && step("ArrowDown") > 0) steps++;
        const { scrollTop } = list;
        if (list.scrollHeight - list.clientHeight - scrollTop > 1) return "stuck at " + scrollTop;
        for (; steps; steps--) if (step("ArrowUp") >= 0) return "stuck at " + list.scrollTop;
        return list.scrollTop ? "not back at the start" : "";
      } finally {
        window.requestAnimationFrame = original;
      }
    };
    /* What a click in the middle of these would miss */
    globalThis.getMissed = (selector) =>
      [...document.querySelectorAll(selector)].filter((el) => {
        if (!el.checkVisibility({ visibilityProperty: true })) return false;
        if (list.contains(el)) {
          const middle = list.getBoundingClientRect().top + list.clientHeight / 2;
          list.scrollBy({ top: el.getBoundingClientRect().top - middle, behavior: "instant" });
        }
        const { left, top, width, height } = el.getBoundingClientRect();
        if (!width || !height) return false;
        // Only the left edge of a hint is visible
        const x = el.matches(".info") ? 348 : left + width / 2;
        return !el.contains(document.elementFromPoint(x, top + height / 2));
      }).map((el) => el.getAttribute("key") || el.id || el.textContent.trim().slice(0, 20));
  }`);
  const getHeight = () => evaluate("Math.round(find('#popup').getBoundingClientRect().height)");
  const getMissed = (selector) => evaluate(`getMissed("${selector}").join()`);
  await prepare();
  const controls = "input[key], select, #own-sound button, #theme, #reset, #changelog, #review, #share, #donate, .info";

  await evaluate("finish()");
  await checkScrolling(actions, prepare);
  await checkSharing(actions, getMissed);
  await checkLanguages(actions);

  const warnings = await evaluate("document.querySelectorAll('.warning').length");
  let checked = 0;
  const problems = new Set();
  for (const options of combine(["useScreenshot", "noZoomOut", "customBackground", "playSounds"]))
    for (const { isSite, hasError } of combine(["isSite", "hasError"])) {
      await evaluate(`{
        find("#site").style.display = ${isSite} ? "" : "none";
        find("#sound-error").classList.toggle("shown", ${hasError});
        find("#sound-error").firstElementChild.textContent = "This sound is 3:25 long.";
        chrome.storage.sync.set(${JSON.stringify(options)});
      }`);
      await sleep(80);
      await evaluate("finish().then(settle)");
      const name = JSON.stringify({ ...options, isSite, hasError });
      const height = await getHeight();
      if (height != 487) problems.add(`${height}px high: ${name}`);
      const missed = await getMissed(controls);
      if (missed) problems.add(`${missed}: ${name}`);
      const isHintRight = await evaluate(`(async () => {
        await settle();
        list.scrollTo({ top: list.scrollHeight, behavior: "instant" });
        const max = list.scrollTop; // Can be further than the rounded sizes say
        const states = [];
        for (const top of [0, max]) {
          list.scrollTo({ top, behavior: "instant" });
          await finish();
          const isShown = (id) => find(id).checkVisibility({ visibilityProperty: true });
          states.push(isShown("#up") == (top > 0) && isShown("#down") == (top < max));
        }
        return states.every(Boolean);
      })()`);
      if (!isHintRight) problems.add("wrong arrows: " + name);
      const stuck = await evaluate("getStuck()");
      if (stuck) problems.add(`${stuck}: ${name}`);
      checked++;
    }
  expect(`${checked} combinations of options`, [...problems].join("; "), "");

  await zoomer.setOptions({ useScreenshot: true, noZoomOut: false, customBackground: true, playSounds: true });
  for (let i = 1; i <= warnings; i++) {
    await evaluate(`document.querySelectorAll(".warning")[${i - 1}].hidden = false`);
    await evaluate("finish()");
    expect(`with ${i} warnings, everything can be used`, await getMissed(controls), "");
    const height = await getHeight();
    expect("and no browser cuts it off", height <= 600 || height, true);
  }
  // With all warnings, because these are the highest
  for (const language of await evaluate("Object.keys(languages)")) {
    await evaluate(`chrome.storage.local.set({ language: "${language}" })`);
    await evaluate(`new Promise((resolve) => {
      const wait = () => document.documentElement.lang == "${language}" ? resolve(1) : requestAnimationFrame(wait);
      wait();
    })`);
    await evaluate("finish()");
    expect("texts that don't fit in " + language, await evaluate(`(${getCutTexts})()`), "");
    expect("and the height is right", (await getHeight()) <= 600, true);
    await evaluate("find('#share').click()");
    expect("and in the window for sharing", await evaluate(`[...find("#copy").querySelectorAll("span, small")]
      .filter((el) => el.scrollWidth > el.clientWidth)
      .map((el) => el.textContent).join()`), "");
    await evaluate("find('#ways').hidePopover()");
  }
  await evaluate("chrome.storage.local.set({ isGesturesWarningHidden: true })");
  await evaluate("find('#reset').click(), find('#reset').click()");
  await sleep(300);
  const saved = `Promise.all([chrome.storage.sync.get(null), chrome.storage.local.get(null)])
    .then(JSON.stringify)`;
  const kept = '[{},{"language":"zh-CN"}]';
  expect("resetting deletes everything except the language", await evaluate(saved), kept);
  await evaluate("chrome.storage.local.remove('language')");
  await checkReadme(evaluate);
}
/* Runs in the popup. The infos have to fit into their tabs, and everything else has to stay next
to what's on its right. */
function getCutTexts() {
  const range = document.createRange();
  const getBox = (el) => {
    range.selectNodeContents(el);
    return range.getBoundingClientRect();
  };
  const isCut = (el) => {
    const { left, right, height } = getBox(el);
    const infoEl = el.closest(".info");
    if (infoEl) return height > infoEl.offsetHeight;
    const nextEl = el.nextElementSibling || el.parentElement.nextElementSibling;
    const next = nextEl?.getBoundingClientRect();
    const own = el.getBoundingClientRect();
    const isInRow = next?.width && next.left > own.left && next.top < own.bottom && next.bottom > own.top;
    return left < 0 || right > (isInRow ? next.left : el.closest("#support") ? 350 : 341) || (el.closest("label, #end, #support") && height > (el.closest("#support") ? 36 : 30));
  };
  const isShown = (el) => el.checkVisibility() || el.closest(".info");
  return [...document.querySelectorAll("#popup [data-text]")]
    .filter((el) => isShown(el) && isCut(el))
    .map((el) => el.dataset.text)
    .join();
}
/* The readme has the same texts, so that they can be found there */
async function checkReadme(evaluate) {
  const clean = (text) => text.replace(/<[^>]+>|\*/g, " ").replace(/\s+/g, " ").trim();
  const texts = await evaluate(`(() => {
    const popup = new DOMParser().parseFromString(${JSON.stringify(body)}, "text/html");
    for (const el of popup.querySelectorAll(".gestures-warning > button")) el.remove();
    const names = [...popup.querySelectorAll("#options label")].map((el) =>
      [...el.childNodes].map((node) => (node.nodeType == 3 || !node.matches(".info") ? node.textContent : "")).join(""));
    return [...popup.querySelectorAll(".info, .warning")].map((el) => el.textContent)
      .concat(names.map((name) => name.trim().replace(/:$/, "")));
  })()`);
  const readme = clean(read("../README.md"));
  const missing = texts.map(clean).filter((text) => !readme.includes(text));
  expect("the readme has the same texts", missing.join(" | "), "");
}
/* Values from older versions stay until the user changes them */
async function checkSteps({ evaluate, mouse, key }) {
  const getValue = (id) => evaluate(`find("#${id}").dataset.value`);
  const get = async () => (await getValue("strength")) + " " + (await getValue("transition"));
  const save = (values) =>
    evaluate(`chrome.storage.sync.set(${JSON.stringify(values)}).then(() => new Promise((resolve) => setTimeout(resolve, 100)))`);
  const getSaved = () =>
    evaluate(`chrome.storage.sync.get(["strength", "transition"]).then(({ strength, transition }) => strength + " " + transition)`);
  await save({ strength: 0.5213, transition: 133 });
  expect("old values stay", (await get()) + ", " + (await getSaved()), "+113% 133ms, 0.5213 133");
  const press = async (id, name) => {
    await evaluate(`find("#${id} input").focus()`);
    for (const type of ["press", "release"]) await key(type, name);
    await sleep(100);
  };
  await press("strength", "ArrowRight");
  await press("transition", "ArrowRight");
  expect("the arrow keys go to the next step", await get(), "+120% 160ms");
  const values = { strength: new Set(), transition: new Set() };
  for (const id of ["strength", "transition"]) {
    const { left, y, width } = await evaluate(`(() => {
      const { left, top, height, width } = find("#${id} input").getBoundingClientRect();
      return { left, y: top + height / 2, width };
    })()`);
    const drag = (type, x) => mouse(type, { x, y }, "left");
    await drag("press", left + width / 2);
    for (let x = 0; x <= width; x++) {
      await drag("move", left + x);
      values[id].add(parseInt(await getValue(id)));
    }
    await drag("move", left + width * 0.3);
    await drag("release", left + width * 0.3);
    await sleep(100);
  }
  const wrong = [
    ...[...values.strength].filter((x) => x % 10 && x != 5),
    ...[...values.transition].filter((x) => x % 20),
  ];
  expect("sliders go in steps of 10 and 20", wrong.join(), "");
  const range = ({ strength, transition }) =>
    [strength, transition].map((all) => Math.min(...all) + "-" + Math.max(...all)).join();
  expect("from the lowest to the highest value", range(values), "5-400,0-800");
  const [strength, transition] = (await getSaved()).split(" ").map(Number);
  expect("and that's what gets saved", (await get()),
    `+${Math.round((strength < 0.5 ? 0.25 + 1.5 * strength : 6 * strength - 2) * 100)}% ${transition}ms`);
  await press("strength", "ArrowLeft");
  expect("also with the keys", parseInt(await getValue("strength")) % 10, 0);
  const getBoth = async () => (await getValue("transition")) + " " + (await getValue("exit-transition"));
  const getExit = () => evaluate("chrome.storage.sync.get('exitTransition').then((saved) => String(saved.exitTransition ?? null))");
  await save({ transition: 200 });
  await evaluate(`(() => {
    const el = find("#transition input");
    el.value = 300;
    el.dispatchEvent(new Event("input"));
  })()`);
  expect("On exit moves along while Smoothness is dragged", await getBoth(), "300ms 300ms");
  await save({ transition: 220 });
  expect("and when it's saved", await getBoth(), "220ms 220ms");
  await press("exit-transition", "ArrowLeft");
  expect("it can have its own value", (await getBoth()) + " " + (await getExit()), "220ms 200ms 200");
  await press("transition", "ArrowRight");
  expect("which stays", await getBoth(), "240ms 200ms");
  await press("exit-transition", "ArrowRight");
  await press("exit-transition", "ArrowRight");
  expect("until both are the same", (await getBoth()) + " " + (await getExit()), "240ms 240ms null");
  await press("transition", "ArrowRight");
  expect("then it moves along again", await getBoth(), "260ms 260ms");
}
async function checkDisabled({ evaluate }) {
  const save = (values) =>
    evaluate(`chrome.storage.sync.set(${JSON.stringify(values)}).then(() => new Promise((resolve) => setTimeout(resolve, 100)))`);
  const get = (key = "disableInteractivity") => evaluate(`(() => {
    const { checked, disabled } = find("[key=${key}]");
    return (checked ? "on" : "off") + (disabled ? " and gray" : "");
  })()`);
  const states = [];
  for (const [useScreenshot, scrollInZoom] of [[false, false], [true, false], [true, true], [false, false]]) {
    await save({ useScreenshot, scrollInZoom });
    states.push(await get());
  }
  expect("a screenshot turns interactivity off, unless it can scroll", states.join(), "off,on and gray,off,off");
  expect("without changing the option",
    await evaluate("chrome.storage.sync.get('disableInteractivity').then((saved) => !saved.disableInteractivity)"), true);
  const isShown = () =>
    evaluate(`finish().then(() => find("[key=screenshotOnlyMoving]").checkVisibility({ visibilityProperty: true }))`);
  expect("the option for the transition is hidden without a screenshot", await isShown(), false);
  await save({ useScreenshot: true });
  expect("and appears with it", await isShown(), true);
  expect("it's off at first", await get("screenshotOnlyMoving"), "off");
  await evaluate("find('[key=screenshotOnlyMoving]').click(), new Promise((resolve) => setTimeout(resolve, 100))");
  expect("a click saves it",
    await evaluate("chrome.storage.sync.get('screenshotOnlyMoving').then((saved) => saved.screenshotOnlyMoving)"), true);
  expect("then interactivity stays available", await get(), "off");
  await save({ transition: 0 });
  expect("also without a transition", (await get("screenshotOnlyMoving")) + " " + (await get()), "on off");
  await save({ transition: 200 });
  await save({ useScreenshot: false, screenshotOnlyMoving: false });
}
async function checkSharing({ evaluate, mouse, key }, getMissed) {
  const press = async (name) => {
    for (const type of ["press", "release"]) await key(type, name);
    await sleep(50);
  };
  const click = async (selector) => {
    const point = await evaluate(`(() => {
      const { left, top, width, height } = find("${selector}").getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    })()`);
    for (const type of ["move", "press", "release"]) await mouse(type, point, "left");
    await sleep(50);
    await evaluate("finish()");
  };
  const isOpen = () => evaluate("!!find('#ways')?.matches(':popover-open')");
  const getFocused = () => evaluate("document.activeElement.dataset.way || document.activeElement.id");
  expect("the ways to share aren't there before the first click", await evaluate("find('#ways')"), null);
  await click("#share");
  expect("the first click opens them", await isOpen(), true);
  // Firefox sends this in the real popup as soon as they open
  await evaluate("window.dispatchEvent(new Event('resize'))");
  expect("and they stay open", await isOpen(), true);
  expect("above the button, and inside of the popup", await evaluate(`(() => {
    const { left, right, top, bottom } = find("#ways").getBoundingClientRect();
    return left >= 8 && right <= 348 && top >= 0 && bottom <= find("#share").getBoundingClientRect().top;
  })()`), true);
  expect("all of them can be clicked", await getMissed("#ways > *"), "");
  const links = await evaluate(`[...document.querySelectorAll("#ways a")].map((el) => {
    const text = decodeURIComponent(el.href);
    const isRight = text.includes(sharing.url) && text.includes(sharing.getMessage()) && el.target == "_blank";
    return el.protocol + el.host + (isRight ? "" : " is wrong");
  }).join(" ")`);
  expect("the links are right", links, "mailto: https:wa.me https:t.me https:www.reddit.com https:x.com");
  await click("#copy");
  expect("copying says that it worked", await evaluate("find('#copy.copied [role=status]')?.textContent"), "Copied");
  await click("#share");
  expect("the second click on the button closes them", await isOpen(), false);
  await evaluate("find('#share').focus()");
  await press("Enter");
  expect("Enter opens them", (await isOpen()) && (await getFocused()), "copy");
  await press("Tab");
  expect("Tab goes to the next one", await getFocused(), "email");
  await press("Escape");
  expect("Escape closes them", await isOpen(), false);
  expect("and goes back to the button", await getFocused(), "share");
  await press("Enter");
  for (let i = 0; i < 6; i++) await press("Tab");
  expect("Tab leaves them at the end", await getFocused(), "review");
  await evaluate("find('#ways').hidePopover(), document.activeElement.blur()");
}
async function checkLanguages({ evaluate }) {
  const isOpen = () => evaluate("find('#languages').matches(':popover-open')");
  const open = "find('button.language').click()";
  await evaluate(open);
  expect("the languages open", await isOpen(), true);
  // Firefox sends this in the real popup as soon as they open
  await evaluate("window.dispatchEvent(new Event('resize'))");
  expect("and they stay open", await isOpen(), true);
  if (!(await isOpen())) await evaluate(open);
  await evaluate("find('#languages [lang=de]').click()");
  await sleep(300);
  expect("one of them can be picked", await evaluate("document.documentElement.lang"), "de");
  expect("which closes them", await isOpen(), false);
  await evaluate("chrome.storage.local.remove('language')");
  await sleep(300);
}
async function checkScrolling(actions, prepare) {
  const { evaluate, mouse, open } = actions;
  await evaluate(`find("#site").style.display = ""`);
  const middles = await evaluate(`[...document.querySelectorAll(".line, .arrow, #end")].map((el) => {
    const { left, right } = el.getBoundingClientRect();
    return Math.round((left + right) / 2);
  }).join()`);
  expect("lines, arrows and reset are in the middle", middles.replace(/178,?/g, ""), "");

  const wheel = async (deltaY, count = 1) => {
    const settled = evaluate("new Promise((resolve) => setTimeout(resolve, 30)).then(settle)");
    for (let i = 0; i < count; i++) await actions.sendWheel({ x: 100, y: 300 }, 0, deltaY);
    await evaluate("settle().then(() => 1)"); // The last ones can arrive later
    return settled;
  };
  const getFirst = () =>
    evaluate(`(() => {
      const { top } = list.getBoundingClientRect();
      const isFirst = (el) => Math.abs(el.getBoundingClientRect().top - top) < 1;
      const label = [...list.querySelectorAll(".options > label, #site label")].find(isFirst);
      return label?.querySelector("[key]").getAttribute("key");
    })()`);
  expect("it starts with the first option", await getFirst(), "holdToZoom");
  const places = await wheel(100);
  expect("a step of the wheel goes to the next one", await getFirst(), "alwaysFollowCursor");
  const steps = places.slice(1).map((y, i) => y - places[i]);
  expect("softly", steps.every((y) => y >= 0 && y < 9) || Math.max(...steps), true);
  await wheel(-100);
  expect("and another one back", await getFirst(), "holdToZoom");
  await wheel(7, 3);
  expect("a touchpad settles at the nearest one", await getFirst(), "alwaysFollowCursor");
  await wheel(100, 12);
  expect("many steps end at the end",
    await evaluate("list.scrollHeight - list.clientHeight - list.scrollTop < 1"), true);
  await wheel(-100, 4);
  const place = await evaluate("list.scrollTop");
  await open(page);
  await prepare();
  await sleep(300);
  expect("it's still there when the popup opens again", await evaluate("list.scrollTop"), place);
  expect("and not at the start", place > 0, true);
  await wheel(-100, 12);
  expect("many steps go back to the start", await evaluate("list.scrollTop"), 0);
  // Like a display at 125%, where the browser scrolls further than its rounded sizes say
  await evaluate(`document.documentElement.style.zoom = 1.25`);
  await wheel(100, 14);
  await evaluate(`{
    const places = (window.places = new Set([list.scrollTop]));
    list.addEventListener("scroll", () => places.add(list.scrollTop));
  }`);
  await wheel(100, 2);
  expect("it stays at the end if the wheel goes on", await evaluate("places.size"), 1);
  await evaluate(`document.documentElement.style.zoom = ""`);
  await wheel(-100, 14);
  const middle = await evaluate(`(() => {
    const { left, top, width, height } = find("#transition input").getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  })()`);
  const drag = (type, x) => mouse(type, { x, y: middle.y }, "left");
  await drag("press", middle.x);
  await drag("move", middle.x + 200);
  await sleep(100);
  const getValue = `getComputedStyle(find("#transition"), "::after").content + list.scrollTop`;
  expect("the value changes while a slider is dragged", await evaluate(getValue), '"800ms"0');
  await drag("release", middle.x + 200);
  await checkSteps(actions);
  await checkDisabled(actions);
  const clickArrow = async (id) => {
    const point = await evaluate(`(() => {
      const { left, top } = find("#${id}").getBoundingClientRect();
      return { x: left + 18, y: top + 9 };
    })()`);
    await mouse("move", point);
    for (const type of ["press", "release"]) await mouse(type, point, "left");
    await evaluate("settle()");
    return evaluate("Math.round(list.scrollTop)");
  };
  const getOptions = () => evaluate("chrome.storage.sync.get().then(JSON.stringify)");
  const optionsBefore = await getOptions();
  await wheel(-100, 14);
  const down = await clickArrow("down");
  expect("the arrow down goes one option on", down > 0 && down < 60, true);
  expect("and the arrow up goes back", await clickArrow("up"), 0);
  let last = 0;
  for (let i = 0; i < 30; i++) last = await clickArrow("down");
  const end = await evaluate("list.scrollHeight - list.clientHeight");
  expect("the arrow goes to the end", Math.abs(last - end) <= 1, true);
  expect("and more clicks there don't change an option", await getOptions(), optionsBefore);
  await mouse("move", { x: 5, y: 5 });
  await wheel(-100, 30);
  await evaluate("find('[key=playSounds]').click(), new Promise((resolve) => setTimeout(resolve, 100)).then(settle)");
  const isVisible = `find("#sound-settings").getBoundingClientRect().bottom <= list.getBoundingClientRect().bottom`;
  expect("settings scroll into view when they open", await evaluate(isVisible), true);
}
function combine(names) {
  return Array.from({ length: 2 ** names.length }, (_, i) =>
    Object.fromEntries(names.map((name, j) => [name, !!(i & (2 ** j))]))
  );
}
