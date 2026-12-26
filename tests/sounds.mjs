// Renders all sounds without playing them, and checks when the page and the popup play them.
// Usage: npm test, or node tests/sounds.mjs
import { createServer } from "node:http";
import { openZoomer, sleep } from "./zoomer.mjs";

const page = `<!DOCTYPE html><body style="height: 3000px"><a href="#">Link</a>`;
const server = createServer(({ url }, response) => {
  const headers = { "Content-Type": "text/html" };
  if (url == "/strict") {
    headers["Content-Security-Policy"] = "default-src 'none'; sandbox";
    headers["Permissions-Policy"] = "autoplay=()";
  }
  response.writeHead(200, headers).end(page);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
const cursor = { x: 600, y: 400 };
const zoomer = await openZoomer();
let failed = 0;

try {
  await checkRendered();
  await checkPage();
  await checkPopup();
} finally {
  await zoomer.close();
  server.close();
}
expect("no errors in the extension", zoomer.errors.length, 0);
console.log(failed ? `${failed} failed` : "All passed");
process.exit(failed ? 1 : 0);

function expect(name, value, expected) {
  const isEqual = value === expected;
  if (!isEqual) failed++;
  console.log(isEqual ? `ok      ${name}` : `FAILED  ${name}: ${value} instead of ${expected}`);
}
/* Everything at full volume. How it sounds can only be checked with tests/sounds.html. */
async function checkRendered() {
  const { evaluate } = await zoomer.openPage(`chrome-extension://${zoomer.id}/popup/popup.html`);
  const results = await evaluate(`(async () => {
    const tone = (seconds) => Float32Array.from({ length: seconds * zoomSounds.sampleRate },
      (_, i) =>
        0.5 * Math.sin(i / 10) * Math.min(1, i / 50, (seconds * zoomSounds.sampleRate - i) / 400));
    const sounds = {
      ...zoomSounds.sounds,
      "short file": zoomSounds.createOwnSound(tone(0.2)),
      "long file": zoomSounds.createOwnSound(tone(4)),
    };
    const speeds = {
      "one step": [1, 1, 1],
      slow: [3, 6, 1],
      normal: [8, 16, 1],
      "very fast": [50, 100, 1],
      "zooming out": [8, 16, -1],
      touchpad: [60, 120, 0.1],
    };
    const results = [];
    for (const [id, sound] of Object.entries(sounds))
      for (const [speed, [rate, count, amount]] of Object.entries(speeds)) {
        const context = new OfflineAudioContext(1, 6 * 48000, 48000);
        const player = zoomSounds.createPlayer(context);
        let plays = 0;
        const counted = { ...sound, play: (voice) => (plays++, sound.play(voice)) };
        for (let i = 0; i < count; i++) player.step(counted, amount, 0.1 + i / rate);
        const samples = (await context.startRendering()).getChannelData(0);
        const isHeard = (sample) => Math.abs(sample) > 0.001;
        let end = samples.length;
        while (end && !isHeard(samples[end - 1])) end--;
        const start = samples.findIndex(isHeard);
        const last = (count - 1) / rate;
        const jumps = [start, end].map((i) => Math.abs((samples[i] || 0) - (samples[i - 1] || 0)));
        const windows = Array.from({ length: 60 }, (_, i) =>
          Math.sqrt(samples.slice(i * 4800, (i + 1) * 4800).reduce((sum, x) => sum + x * x, 0) / 4800));
        results.push({ id, speed, plays, count, isOneVoice: sound.gap == undefined,
          peak: samples.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0),
          loudness: 20 * Math.log10(Math.max(...windows)),
          tail: end / 48000 - 0.1 - last, delay: start / 48000 - 0.1, jump: Math.max(...jumps) });
      }
    return results;
  })()`);
  for (const id of new Set(results.map(({ id }) => id))) {
    const all = results.filter((result) => result.id == id);
    const get = (speed) => all.find((result) => result.speed == speed);
    const highest = (key) => Math.max(...all.map((result) => result[key]));
    const [one, fast, touchpad] = [get("one step"), get("very fast"), get("touchpad")];
    const problems = [
      highest("peak") > 0.87 && "too loud",
      Math.min(...all.map(({ peak }) => peak)) < 0.03 && "silent",
      fast.loudness - one.loudness > 10 && "gets loud with many steps",
      highest("jump") > 0.05 && "clicks at the start or end",
      highest("tail") > 2.4 && "longer than the audio device stays awake",
      one.delay > 0.02 && "late",
      !one.isOneVoice && fast.plays > 40 && "too many in 2 seconds: " + fast.plays,
      !one.isOneVoice && touchpad.plays != 12 && "small steps count as " + touchpad.plays,
    ].filter(Boolean);
    expect(`${id} at all speeds`, problems.join(), "");
  }
}
async function checkPage() {
  let contentScript;
  const open = async (path) => {
    const page = await zoomer.openPage("about:blank");
    const created = page.waitFor(
      ({ method, params }) =>
        method == "Runtime.executionContextCreated" && params.context.origin.endsWith(zoomer.id)
    );
    await page.open(url + path);
    contentScript = (await created).params.context.id;
    await page.evaluate(
      `{
        globalThis.contexts = [];
        globalThis.AudioContext = class extends AudioContext {
          constructor() {
            contexts.push(super());
          }
        };
        globalThis.plays = 0;
        const { createWaveShaper, createOscillator } = BaseAudioContext.prototype;
        BaseAudioContext.prototype.createOscillator = function () {
          plays++;
          return createOscillator.call(this);
        };
      }`,
      contentScript
    );
    await sleep(500);
    return page;
  };
  const states = () => page.evaluate("contexts.map(({ state }) => state).join()", contentScript);
  // A bubble is a single tone
  const takePlays = () => page.evaluate("[plays, (plays = 0)][0]", contentScript);

  await zoomer.setOptions({ activationKey: "rightClick" });
  let page = await open("");
  await page.press(cursor);
  await page.wheel(cursor, -100);
  await page.release(cursor);
  expect("without sounds, there's no audio", await states(), "");

  await zoomer.setOptions({ playSounds: true, sound: "bubble" });
  await page.press(cursor);
  await sleep(300);
  expect("it's ready before the wheel turns", await states(), "running");
  expect("and still silent", await takePlays(), 0);
  await page.wheel(cursor, -100);
  expect("a step plays a sound", await takePlays(), 1);
  await page.wheel(cursor, 0, "rightClick", -100);
  expect("a sideways wheel doesn't", await takePlays(), 0);
  for (let i = 0; i < 20; i++) await page.wheel(cursor, -5);
  expect("20 small steps of a touchpad are one", await takePlays(), 1);
  await page.release(cursor);
  await sleep(3000);
  expect("the audio device sleeps after that", await states(), "suspended");
  await page.press(cursor);
  await page.wheel(cursor, -100);
  expect("and wakes up", (await states()) + (await takePlays()), "running1");
  await zoomer.setOptions({ sound: "wood" });
  await page.wheel(cursor, -100);
  expect("another sound can be picked while zoomed", await takePlays(), 2);
  await page.release(cursor);
  await zoomer.setOptions({ sound: "bubble", noZoomOut: true });
  await page.press(cursor);
  await page.wheel(cursor, 100);
  expect("it's silent if nothing zooms", await takePlays(), 0);
  await page.release(cursor);
  await zoomer.setOptions({ playSounds: false, noZoomOut: false });
  expect("turning sounds off ends the audio", await states(), "closed");

  await zoomer.setOptions({ playSounds: true });
  page = await open("strict");
  await page.press(cursor);
  await page.wheel(cursor, -100);
  expect("plays on pages with a strict CSP", await takePlays(), 1);
  await page.release(cursor);

  await zoomer.setOptions({ activationKey: "altKey" });
  page = await open("");
  await page.press(cursor, "altKey");
  await page.wheel(cursor, -100, "altKey");
  expect("Alt alone isn't allowed to play", await states(), "");
  await page.release(cursor, "altKey");
  for (const type of ["mousePressed", "mouseReleased"])
    await page.send("Input.dispatchMouseEvent", { type, ...cursor, button: "left", clickCount: 1 });
  await page.press(cursor, "altKey");
  await page.wheel(cursor, -100, "altKey");
  expect("but after a click", await takePlays(), 1);
  await page.release(cursor, "altKey");
  await zoomer.setOptions({ activationKey: "rightClick" });
}
/* The file goes through the popup, and then gets played by the page */
async function checkPopup() {
  const popup = await zoomer.openPage(`chrome-extension://${zoomer.id}/popup/popup.html`);
  const choose = async (seconds, type = "wav") => {
    await popup.evaluate(`{
      const rate = 8000;
      const samples = Int16Array.from({ length: ${seconds} * rate }, (_, i) => 9000 * Math.sin(i / 3));
      const header = new Uint32Array([0x46464952, 36 + samples.byteLength, 0x45564157, 0x20746d66,
        16, 0x10001, rate, 2 * rate, 0x100002, 0x61746164, samples.byteLength]);
      const files = new DataTransfer();
      files.items.add(new File("${type}" == "wav" ? [header, samples] : ["text"], "My sound.${type}"));
      const input = document.querySelector("#sound-file");
      input.files = files.files;
      input.dispatchEvent(new Event("change"));
    }`);
    await sleep(800);
  };
  const getState = () =>
    popup.evaluate(`(async () => {
      const { ownSound = "" } = await chrome.storage.local.get("ownSound");
      const { sound } = await chrome.storage.sync.get("sound");
      const error = document.querySelector("#sound-error.shown")?.textContent;
      const picked = document.querySelector("#sound").selectedOptions[0].text;
      return [picked, sound?.slice(0, 4), ownSound.length, error].join();
    })()`);
  await zoomer.setOptions({ playSounds: true, sound: "bubble" });
  await choose(12);
  expect("a long file is refused", await getState(),
    "Bubble,bubb,0,This sound is 12 seconds long. Choose one up to 10 seconds.");
  await choose(1, "txt");
  expect("and one without sound", await getState(),
    "Bubble,bubb,0,The browser can't play this file. Try an MP3 or a WAV file.");
  await choose(1);
  const state = await getState();
  expect("a short one is saved and picked", /^My sound,own-,1\d{5},$/.test(state) || state, true);
  await zoomer.worker.evaluate("chrome.storage.local.remove(['ownSound', 'ownSoundName'])");
  await popup.evaluate("location.reload()");
  await sleep(800);
  expect("without the file, it's the default", await getState(), "Clock,own-,0,");
  await choose(1);
  await popup.evaluate(`{
    const reset = document.querySelector("#reset");
    reset.click();
    reset.click();
  }`);
  await sleep(500);
  expect("resetting deletes the file", await getState(), "Clock,,0,");
}
