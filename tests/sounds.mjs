// Renders all sounds without playing them, and checks when the hidden page plays them.
// In Firefox, the background plays them, and only that is checked.
// Usage: npm test, or node tests/sounds.mjs [--firefox]
import { createServer } from "node:http";
import { openZoomer, sleep } from "./zoomer.mjs";

const page = `<!DOCTYPE html><body style="height: 3000px"><a href="#">Link</a>`;
const server = createServer(({ url }, response) => {
  const headers = { "Content-Type": "text/html" };
  if (url == "/strict") {
    headers["Content-Security-Policy"] = "default-src 'none'; sandbox";
    headers["Permissions-Policy"] = "autoplay=()";
  }
  response.writeHead(200, headers).end(url == "/frame" ? `${page}<iframe src="/"></iframe>` : page);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
const cursor = { x: 600, y: 400 };
const zoomer = await openZoomer();
let failed = 0;

try {
  if (zoomer.isFirefox) await checkFirefox();
  else {
    await checkRendered();
    await checkHits();
    const player = await watchPlayer();
    await checkPages(player);
    await checkHiddenPage(player);
    await checkPopup(player);
  }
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
/* Each hit alone, at all sample rates that audio devices have */
async function checkHits() {
  const { evaluate } = await zoomer.openPage(`chrome-extension://${zoomer.id}/popup/popup.html`);
  const results = await evaluate(`Object.entries(zoomSounds.sounds).map(([id, sound]) => {
    const problems = new Set();
    for (const rate of [8000, 16000, 44100, 48000, 96000, 192000])
      for (const isIn of [true, false]) {
        const hits = [1, 2, 3].map((seed) => zoomSounds.createHit(sound, isIn, seed, rate));
        for (const samples of hits.flat()) {
          const peak = samples.reduce((peak, x) => Math.max(peak, Math.abs(x)), 0);
          if (!(peak * sound.loudness > 0.05 && peak * sound.loudness < 2)) problems.add("level at " + rate);
          // At lower rates, one sample is as long as a touch
          const start = rate > 40000 ? Math.abs(samples[0]) : 0;
          if (start > peak / 4 || samples[samples.length - 1]) problems.add("click at " + rate);
          // An error in a filter would grow
          const last = samples.slice(-samples.length / 5);
          if (last.some((x) => Math.abs(x) > peak / 20)) problems.add("too long at " + rate);
        }
        const isSame = (a, b) => a.every((x, i) => x == b[i]);
        const [[left, right], [next]] = hits;
        if (isSame(left, next)) problems.add("no variants");
        if (isSame(left, right)) problems.add("not stereo");
        if (!isSame(left, zoomSounds.createHit(sound, isIn, 1, rate)[0])) problems.add("changes");
      }
    return [id, [...problems].join()];
  })`);
  expect("there are 6 sounds", results.length, 6);
  for (const [id, problems] of results) expect(`all hits of ${id}`, problems, "");
  const prepared = await evaluate(`(async () => {
    const created = [];
    const { AudioBuffer } = globalThis;
    globalThis.AudioBuffer = class extends AudioBuffer {
      constructor(options) {
        super(options);
        created.push(this);
      }
    };
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const context = new AudioContext();
    const player = zoomSounds.createPlayer(context);
    const { bubble } = zoomSounds.sounds;
    player.prepare(bubble);
    player.step(bubble, 1, context.currentTime); // Needs one now
    const counts = [];
    for (let i = 0; i < 6; i++) {
      await wait(90);
      player.step(bubble, 1, context.currentTime);
      counts.push(created.length);
    }
    await wait(2500);
    context.close();
    globalThis.AudioBuffer = AudioBuffer;
    return [...new Set(counts), created.length].join();
  })()`);
  expect("other hits aren't prepared while the wheel turns, but after that", prepared, "1,12");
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
      "several at once": [30, 30, 4],
      "zooming out": [8, 16, -1],
      touchpad: [60, 120, 0.1],
    };
    const results = [];
    for (const [id, sound] of Object.entries(sounds))
      for (const [speed, [rate, count, amount]] of Object.entries(speeds)) {
        const context = new OfflineAudioContext(1, (id == "long file" ? 12 : 6) * 48000, 48000);
        const player = zoomSounds.createPlayer(context);
        let plays = 0;
        let [lastStart, closest, latest] = [0, 1, 0];
        const { createBufferSource } = context;
        context.createBufferSource = () => {
          const source = createBufferSource.call(context);
          const { start } = source;
          source.start = (time) => {
            plays++;
            closest = Math.min(closest, time - lastStart);
            latest = Math.max(latest, time - stepTime);
            lastStart = time;
            start.call(source, time);
          };
          return source;
        };
        let stepTime;
        for (let i = 0; i < count; i++) {
          stepTime = 0.1 + i / rate;
          player.step(sound, amount, stepTime);
        }
        const samples = (await context.startRendering()).getChannelData(0);
        const isHeard = (sample) => Math.abs(sample) > 0.001;
        let end = samples.length;
        while (end && !isHeard(samples[end - 1])) end--;
        const start = samples.findIndex(isHeard);
        const last = (count - 1) / rate;
        const jumps = [start, end].map((i) => Math.abs((samples[i] || 0) - (samples[i - 1] || 0)));
        const windows = Array.from({ length: 60 }, (_, i) =>
          Math.sqrt(samples.slice(i * 4800, (i + 1) * 4800).reduce((sum, x) => sum + x * x, 0) / 4800));
        results.push({ id, speed, plays, closest, latest,
          steps: Math.round(count * Math.abs(amount)),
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
    const [one, fast] = [get("one step"), get("very fast")];
    const lost = all.filter(({ plays, steps }) => plays != steps);
    const problems = [
      highest("peak") > 0.87 && "too loud",
      Math.min(...all.map(({ peak }) => peak)) < 0.03 && "silent",
      fast.loudness - one.loudness > 10 && "gets loud with many steps",
      highest("jump") > 0.05 && "clicks at the start or end",
      // Ours are short, and the file has 4 seconds
      highest("tail") > (id == "long file" ? 4.6 : 2.4) && "too long",
      one.delay > 0.02 && "late",
      get("several at once").loudness - one.loudness > 12 && "gets loud with several at once",
      ...lost.map(({ speed, plays, steps }) => `${speed} plays ${plays} of ${steps}`),
      Math.min(...all.map(({ closest }) => closest)) < 0.002 && "two at the same time",
      highest("latest") > 0.065 && "lags behind",
    ].filter(Boolean);
    expect(`${id} at all speeds`, problems.join(), "");
  }
  const all = await evaluate(`Promise.all(Object.values(zoomSounds.sounds).map(async (sound) => {
    const context = new OfflineAudioContext(2, 5 * 48000, 48000);
    const player = zoomSounds.createPlayer(context);
    for (let i = 0; i < 40; i++) player.step(sound, i < 20 ? 1 : -1, 0.1 + i / 8);
    // Ears hear high frequencies better (like in ITU-R BS.1770)
    const weighted = new OfflineAudioContext(2, 5 * 48000, 48000);
    const source = new AudioBufferSourceNode(weighted, { buffer: await context.startRendering() });
    source.connect(new BiquadFilterNode(weighted, { type: "highshelf", frequency: 1500, gain: 4 }))
      .connect(weighted.destination);
    source.start();
    const samples = (await weighted.startRendering()).getChannelData(0);
    return 10 * Math.log10(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
  }))`);
  const difference = Math.max(...all) - Math.min(...all);
  // Usually 1.5, but each step is a bit different at random
  expect("all are about equally loud", difference < 2.5 || difference, true);
}
/* Counts the sounds in the page that plays them */
function countPlays() {
  globalThis.plays = [];
  globalThis.semitones = [];
  for (const { prototype } of [AudioScheduledSourceNode, AudioBufferSourceNode]) {
    const { start } = prototype;
    prototype.start = function (...args) {
      globalThis.context = this.context;
      // The silence that keeps it awake doesn't count
      if (!(this instanceof ConstantSourceNode)) {
        plays.push(this.buffer?.duration || 0);
        semitones.push(Math.round(12 * Math.log2(this.playbackRate.value)));
      }
      return start.apply(this, args);
    };
  }
  const { connect } = AudioNode.prototype;
  AudioNode.prototype.connect = function (to, ...args) {
    if (to instanceof WaveShaperNode) globalThis.volume = this.gain;
    return connect.call(this, to, ...args);
  };
}
/* The browser opens the hidden page when it's needed, and it has to wait here until it's
being watched. Otherwise, the first sound could be missed. */
async function watchPlayer() {
  const isHiddenPage = ({ url }) => url.endsWith("/offscreen.html");
  let page;
  let isHeld = false;
  await zoomer.worker.evaluate(`{
    globalThis.create = chrome.offscreen.createDocument;
    chrome.offscreen.createDocument = async (options) => {
      // Before that, because the page can be found while it's still being created
      const watched = new Promise((resolve) => (globalThis.goOn = resolve));
      await create(options);
      await watched;
    };
  }`);
  const goOn = () => zoomer.worker.evaluate("goOn()");
  watch();
  return {
    evaluate: (code) => page.evaluate(code),
    // A bubble is a single tone
    takePlays: () => page.evaluate("plays.splice(0).length"),
    async isOpen() {
      const { targetInfos } = await zoomer.send("Target.getTargets");
      return targetInfos.some(isHiddenPage);
    },
    hold: () => (isHeld = true),
    goOn: () => ((isHeld = false), goOn()),
  };
  async function watch() {
    const known = new Set();
    while (true) {
      const { params } = await zoomer.waitFor(
        ({ method, params }) =>
          /targetCreated|targetInfoChanged/.test(method) &&
          isHiddenPage(params.targetInfo) &&
          !known.has(params.targetInfo.targetId)
      );
      known.add(params.targetInfo.targetId);
      page = await zoomer.attach(params.targetInfo.targetId);
      await page.evaluate(
        `document.readyState == "complete" || new Promise((resolve) => (onload = () => resolve(1)))`
      );
      await page.evaluate(`(${countPlays})()`);
      if (!isHeld) await goOn();
    }
  }
}
async function checkPages({ evaluate, takePlays, isOpen }) {
  const getState = () => evaluate("context.state");
  const getVolume = async () => Math.round(100 * (await evaluate("volume.value")) ** (2 / 3));

  await zoomer.setOptions({ activationKey: "rightClick" });
  let page = await zoomer.openPage(url);
  await page.press(cursor);
  await page.wheel(cursor, -100);
  await page.release(cursor);
  expect("without sounds, there's no hidden page", await isOpen(), false);

  await zoomer.setOptions({ playSounds: true, sound: "bubble" });
  await page.press(cursor);
  await sleep(600);
  expect("it's ready before the wheel turns", await getState(), "running");
  expect("and still silent", await takePlays(), 0);
  await page.wheel(cursor, -100);
  expect("a step plays a sound", await takePlays(), 1);
  expect("at half volume", await getVolume(), 50);
  await page.wheel(cursor, 0, "rightClick", -100);
  expect("a sideways wheel doesn't", await takePlays(), 0);
  for (let i = 0; i < 20; i++) await page.wheel(cursor, -5);
  expect("20 small steps of a touchpad are one", await takePlays(), 1);
  // Without waiting for each, and slower computers also merge some of them
  const steps = Array.from({ length: 60 }, (_, i) =>
    sleep(16 * i).then(() => page.wheel(cursor, i % 20 < 10 ? -100 : 100)));
  await Promise.all(steps);
  expect("60 steps in a second are all heard", await takePlays(), 60);
  const isBusy = page.evaluate(`{
    const end = performance.now() + 400;
    while (performance.now() < end);
  }`);
  await sleep(100);
  await Promise.all(Array.from({ length: 5 }, () => page.wheel(cursor, -100)));
  await isBusy;
  expect("and 5 while the page is busy", await takePlays(), 5);

  await sleep(12500);
  expect("the audio device sleeps after a while", await getState(), "suspended");
  await page.move(cursor);
  await sleep(200);
  expect("and wakes up when the cursor moves in the zoom", await getState(), "running");
  await page.release(cursor);
  expect("the end of the zoom plays one", await takePlays(), 1);
  await sleep(12500);
  await page.press(cursor);
  await sleep(200);
  expect("or with the key", (await getState()) + (await takePlays()), "running0");
  await page.wheel(cursor, -100);
  expect("so it's ready for the next step", await takePlays(), 1);
  await zoomer.setOptions({ sound: "wood", soundVolume: 0.2 });
  await page.wheel(cursor, -100);
  expect("another sound can be picked while zoomed", await takePlays(), 1);
  expect("and another volume", await getVolume(), 20);
  await page.wheel(cursor, 100);
  await page.wheel(cursor, 100);
  await takePlays();
  await page.release(cursor);
  expect("the end is silent if the wheel already went back", await takePlays(), 0);
  await zoomer.setOptions({ sound: "bubble", noZoomOut: true });
  await page.press(cursor);
  await page.wheel(cursor, 100);
  expect("it's silent if nothing zooms", await takePlays(), 0);
  await page.release(cursor);
  await zoomer.setOptions({ playSounds: false, noZoomOut: false });
  expect("turning sounds off closes the hidden page", await isOpen(), false);

  await zoomer.setOptions({ playSounds: true });
  for (const [direction, expected] of [[-1, "1,2,3,2,0"], [1, "-1,-2,-3,-2,0"]]) {
    await page.press(cursor);
    await sleep(600);
    await evaluate("semitones.splice(0), 1");
    for (const delta of [100, 100, 100, -100]) await page.wheel(cursor, delta * direction);
    await page.release(cursor);
    expect(`the pitch follows the zoom ${direction < 0 ? "in" : "out"}`,
      await evaluate("semitones.join()"), expected);
  }
  await takePlays();

  // Nobody clicks these pages, so they couldn't play anything on their own
  for (const path of ["", "strict"])
    for (const key of ["altKey", "ctrlKey", "shiftKey"]) {
      await zoomer.setOptions({ activationKey: key });
      page = await zoomer.openPage(url + path);
      await page.press(cursor, key);
      await page.wheel(cursor, -100, key);
      const isClicked = await page.evaluate("navigator.userActivation.hasBeenActive");
      expect(`${key} plays without a click ${path && "and with a strict CSP"}`,
        (await takePlays()) + String(isClicked), "1false");
      await page.release(cursor, key);
      await takePlays();
    }
  page = await zoomer.openPage(url + "frame");
  await zoomer.setOptions({ playSounds: false });
  await zoomer.setOptions({ playSounds: true });
  await page.evaluate("frames[0].focus()");
  await page.press(cursor, "shiftKey");
  await sleep(600);
  expect("the key also prepares it in a frame", await isOpen(), true);
  await page.release(cursor, "shiftKey");
  await zoomer.setOptions({ activationKey: "rightClick" });

  const mute = (muted) =>
    zoomer.worker.evaluate(`chrome.tabs.query({ active: true }).then(([{ id }]) =>
      chrome.tabs.update(id, { muted: ${muted} })).then(() => 1)`);
  await mute(true);
  await page.press(cursor);
  await page.wheel(cursor, -100);
  expect("a muted tab stays silent", await takePlays(), 0);
  await mute(false);
  await page.wheel(cursor, -100);
  expect("until it's not muted anymore", await takePlays(), 1);
  await page.release(cursor);
}
async function checkHiddenPage({ takePlays, isOpen, hold, goOn }) {
  const close = () => zoomer.worker.evaluate("chrome.offscreen.closeDocument().then(() => 1)");
  const page = await zoomer.openPage(url);
  await page.press(cursor);
  await page.wheel(cursor, -100);
  await close(); // Like the browser does after 30 seconds
  expect("the hidden page can close while zoomed", await isOpen(), false);
  hold();
  for (let i = 0; i < 3; i++) await page.wheel(cursor, -100);
  await goOn();
  await sleep(300);
  expect("steps while it opens again are played after that", await takePlays(), 3);
  await page.wheel(cursor, -100);
  expect("and the next one is another", await takePlays(), 1);
  await page.release(cursor);

  // Without it, websites play on their own
  await close();
  await zoomer.worker.evaluate(`{
    globalThis.watched = chrome.offscreen.createDocument;
    chrome.offscreen.createDocument = async () => { throw new Error("No"); };
  }`);
  const created = page.waitFor(
    ({ method, params }) =>
      method == "Runtime.executionContextCreated" && params.context.origin.endsWith(zoomer.id)
  );
  await page.open(url);
  const contentScript = (await created).params.context.id;
  await page.evaluate(`(${countPlays})()`, contentScript);
  await sleep(500);
  const getPlays = () => page.evaluate("plays.length", contentScript);
  await page.press(cursor);
  await page.wheel(cursor, -100);
  expect("if it can't open, the website plays", await getPlays(), 1);
  await page.release(cursor);
  expect("also the end", await getPlays(), 2);
  await zoomer.worker.evaluate("chrome.offscreen.createDocument = watched, 1");
  await page.press(cursor);
  await sleep(600); // Until it's open
  await page.wheel(cursor, -100);
  expect("and as soon as it can, only the hidden page", (await getPlays()) + "" + (await takePlays()), "21");
  await page.release(cursor);
}
async function checkFirefox() {
  // Other pages of the extension can use the one of the background
  const evaluate = (code) =>
    zoomer.worker.evaluate(`chrome.runtime.getBackgroundPage().then((page) => ${code})`);
  await evaluate(`{
    page.plays = 0;
    const { prototype } = page.AudioBufferSourceNode;
    const { start } = prototype;
    prototype.start = function (...args) {
      page.plays++;
      page.context = this.context;
      return start.apply(this, args);
    };
  }`);
  const takePlays = () => evaluate("[page.plays, (page.plays = 0)][0]");
  await zoomer.setOptions({ activationKey: "altKey", sound: "bubble" });
  for (const path of ["", "strict"]) {
    const page = await zoomer.openPage(url + path);
    const zoom = async () => {
      await page.press(cursor, "altKey");
      await page.wheel(cursor, -100, "altKey");
      await page.release(cursor, "altKey");
      return takePlays();
    };
    const suffix = path && " with a strict CSP";
    await zoomer.setOptions({ playSounds: false });
    expect("without sounds, it's silent" + suffix, await zoom(), 0);
    await zoomer.setOptions({ playSounds: true });
    expect("the background plays a step and the end" + suffix, await zoom(), 2);
    expect("and it's running" + suffix, await evaluate("page.context.state"), "running");
    await page.press(cursor, "altKey");
    await Promise.all(Array.from({ length: 20 }, () => page.wheel(cursor, -100, "altKey")));
    await page.wheel(cursor, -300, "altKey"); // Three steps in one event
    await sleep(300);
    expect("fast steps are all played" + suffix, await takePlays(), 23);
    await page.release(cursor, "altKey");
    await takePlays();
  }
  await zoomer.setOptions({ playSounds: false });
  expect("turning sounds off ends the audio", await evaluate("page.context.state"), "closed");
}
/* The file goes through the popup, and then gets played by the hidden page */
async function checkPopup({ evaluate }) {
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
  const isPickerShown = `document.querySelector("#sound").checkVisibility({ visibilityProperty: true })`;
  expect("the others can't be picked then", await popup.evaluate(isPickerShown), false);
  await checkOwnSound(1);
  await choose(10);
  await checkOwnSound(10);
  await zoomer.worker.evaluate("chrome.storage.local.remove(['ownSound', 'ownSoundName'])");
  await popup.evaluate("location.reload()");
  await sleep(800);
  expect("without the file, it's the default", await getState(), "Bubble,own-,0,");
  expect("and others can be picked again", await popup.evaluate(isPickerShown), true);
  await choose(1);
  await popup.evaluate(`{
    const reset = document.querySelector("#reset");
    reset.click();
    reset.click();
  }`);
  await sleep(500);
  expect("resetting deletes the file", await getState(), "Bubble,,0,");

  async function checkOwnSound(seconds) {
    const page = await zoomer.openPage(url);
    await page.press(cursor);
    await page.wheel(cursor, -100);
    expect(`it plays all ${seconds} seconds`, Math.round(await evaluate("plays.at(-1)")), seconds);
    await page.release(cursor);
    await popup.activate();
  }
}
