"use strict";
/* The browser that runs this script. The only place that finds out which one it is:
for our own pages, the service worker, websites and zoom.k1k1.dev. */
const thisBrowser = (() => {
    const { userAgent, userAgentData } = navigator;
    // Firefox doesn't have them, and neither do pages without https
    const brands = (userAgentData === null || userAgentData === void 0 ? void 0 : userAgentData.brands) || [];
    const chromium = brands.find(({ brand }) => brand == "Chromium");
    // One of them is made up, e.g. "Not_A Brand", and Yandex has two of its own
    const own = brands.find(({ brand }) => !/^Chromium$|Not.*Brand|Yowser/.test(brand));
    const { brand, version } = own || chromium || readUserAgent();
    const name = brand
        .replace(/^(Google|Microsoft) /, "")
        .replace("YaBrowser", "Yandex");
    return {
        /* E.g. "Edge" or "Opera GX", and empty if it isn't known */
        name,
        version,
        chromiumVersion: chromium === null || chromium === void 0 ? void 0 : chromium.version,
        isOpera: name.startsWith("Opera"),
        /* Its user agent can be changed in about:config. Chrome's service worker has no CSS. */
        isFirefox: typeof CSS != "undefined" && CSS.supports("-moz-appearance", "none"),
    };
    /* Others can't be told apart from Chrome, e.g. Brave */
    function readUserAgent() {
        const names = { Firefox: "Firefox", Edg: "Edge", OPR: "Opera" };
        const [, key, version] = /(Firefox|Edg|OPR)\/(\d+)/.exec(userAgent) || [];
        return { brand: names[key] || "", version: version || "" };
    }
})();

"use strict";
/* Where the money goes. This is the only place to fill in.

- An empty value ("") hides its method. If all of them are empty, the button in
  the popup is hidden too.
- Anything that can't be real, e.g. "TODO", is shown as "Not set up
  yet", and nobody can open, copy or scan it. */
const donation = {
    /* Only the name from the link: ko-fi.com/NAME */
    kofi: "kristijanros",
    /* Everyone can see these two. The name has to be the one that the bank knows,
    because banks compare it with the IBAN before they send anything. */
    iban: "HR1223400093234503425",
    ibanName: "Kristijan Rosandić",
    /* What the transfer says */
    ibanText: "SmoothZoom",
    /* Addresses from your own wallet, not from an exchange: these can change or stop
    accepting deposits. One address can receive all coins of its networks.
    "scheme" is what opens wallet apps on phones. The others have no common one. */
    crypto: [
        {
            name: "Bitcoin",
            scheme: "bitcoin:",
            coins: "Bitcoin (BTC)",
            networks: "the Bitcoin network",
            address: "bc1qg8m6gu3e8veqlsap9a85qj325mljvvm984fc6j",
            format: /^(bc1[02-9ac-hj-np-z]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/,
        },
        {
            name: "Ethereum",
            scheme: "ethereum:",
            coins: "ETH, USDC, USDT, BNB, POL and other tokens",
            networks: "Ethereum, Base, Arbitrum, Polygon or BNB Chain",
            address: "0xaa0bf225982d6514F0Eb9c1E069C6a0AFB143B95",
            format: /^0x[0-9a-fA-F]{40}$/,
        },
        {
            name: "Solana",
            scheme: "solana:",
            coins: "SOL, USDC, USDT and other tokens",
            networks: "Solana",
            address: "8BkXWyGfwHoiGj31jSkPSwbVJfHfvrWKuojqHU8CUgh3",
            format: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
        },
        {
            name: "Tron",
            coins: "USDT and TRX",
            networks: "the Tron network",
            address: "TBjppdnw6Lkd66Cs5R5gci6AFHBFRR4G59",
            format: /^T[1-9A-HJ-NP-Za-km-z]{33}$/,
        },
        {
            // Its other coins only arrive after they are turned on in the wallet
            name: "Stellar",
            coins: "Stellar (XLM)",
            networks: "the Stellar network",
            address: "GBKZRYDT4YB4X7L6AXU62QVYSNM36ORXJS7TWUNY5TKKF5ALFTML5R52",
            format: /^G[A-Z2-7]{55}$/,
        },
    ],
};

"use strict";
/* The sounds of the zoom. They are calculated when they are needed, so there are no
files. Used by the content script and the popup. */
const zoomSounds = (() => {
    const { abs, cos, exp, imul, max, min, PI, random, round, sign, sin, sqrt, tan, tanh } = Math;
    /* Samples per second of the user's file. Most devices play this many. */
    const sampleRate = 48000;
    /* Hits of each sound and direction, so that no two in a row are the same */
    const variants = 6;
    /* Seconds between two hits, if their steps come at once. At this distance, ears still
    hear two. The more of them wait, the closer they get, so none is later than maxLag. */
    const spacing = 0.015;
    const maxLag = 0.06;
    /* It never rises more than this many steps, or a deep zoom would squeak */
    const maxRise = 8;
    const sounds = {
        clock: {
            name: "Clock",
            loudness: 0.41,
            length: 0.08,
            rise: 0.5,
            draw({ isIn, vary, tap, room }) {
                const pitch = isIn ? 1 : 0.8;
                // A wristwatch. Each tick is three touches: a pin unlocks a wheel, gets pushed by it,
                // and stops it.
                const contacts = [
                    [0, 0.3 * vary(0.3), 0.05],
                    [2.6 * vary(0.1), 0.35 * vary(0.3), 0.06],
                    [5.4 * vary(0.05), 1, 0.05],
                    [6.1 * vary(0.05), 0.3 * vary(0.4), 0.05],
                ];
                tap({
                    contacts, pitch, damping: 210, loss: 0.003, click: 0.6, rough: 0.5,
                    modes: [
                        [2450, 0.6], [3180, 0.5], [3720, 0.9], [4480, 0.6], [5260, 0.8], [6410, 0.7],
                        [7350, 0.6], [8620, 0.55], [9900, 0.4], [11800, 0.3], [14100, 0.2],
                    ],
                });
                room(8, 0.25);
            },
        },
        dial: {
            name: "Dial",
            loudness: 0.39,
            length: 0.09,
            rise: 0.5,
            draw({ isIn, vary, tap, room }) {
                const pitch = isIn ? 1 : 0.8;
                // A spring slides up a tooth, and snaps into the next gap
                const snap = 4.2 * vary(0.06);
                const contacts = [
                    [0, 0.1 * vary(0.4), 0.05],
                    [1.2 * vary(0.2), 0.07 * vary(0.5), 0.05],
                    [2.3 * vary(0.1), 0.1 * vary(0.5), 0.05],
                    [snap, 1, 0.055],
                    [snap + 0.7 * vary(0.1), 0.38 * vary(0.3), 0.05],
                    [snap + 2.1 * vary(0.1), 0.14 * vary(0.4), 0.05],
                ];
                tap({
                    contacts, pitch, damping: 150, loss: 0.003, click: 0.7, rough: 0.4,
                    modes: [
                        [2310, 0.45], [2780, 0.55], [3460, 0.7], [4210, 0.5], [5130, 0.85], [6070, 0.5], [7240, 0.6],
                        [8330, 0.4], [9710, 0.5], [11200, 0.35], [13100, 0.25], [15300, 0.15],
                    ],
                });
                // The knob, and the finger that dampens it
                tap({
                    contacts: [[snap, 1, 0.3]], pitch, damping: 190, loss: 0.02,
                    modes: [[560, 0.5], [930, 0.5], [1370, 0.7], [1840, 0.6]],
                });
                room(12, 0.22);
            },
        },
        wood: {
            name: "Wood",
            loudness: 0.48,
            length: 0.15,
            rise: 0.5,
            draw({ isIn, vary, tap, room }) {
                // Bars ring at 1, 2.76 and 5.4 times their lowest note
                tap({
                    contacts: [[0, 1, 0.12 * vary(0.2)], [0.5 * vary(0.2), 0.2 * vary(0.5), 0.1]],
                    pitch: isIn ? 1 : 0.78, damping: 45, loss: 0.007, click: 0.7, rough: 0.5,
                    modes: [
                        [1840, 0.7], [1965, 0.6], [5072, 0.45], [5416, 0.4], [9940, 0.25], [10610, 0.2],
                        [3250, 0.2], [7100, 0.2], [920, 0.35],
                    ],
                });
                room(40, 0.24);
            },
        },
        bubble: {
            name: "Bubble",
            loudness: 0.57,
            length: 0.16,
            rise: 1,
            draw({ isIn, vary, tone, air, room }) {
                const pitch = vary(0.09);
                const [from, to] = isIn ? [400, 1080] : [960, 360];
                // The surface opens
                air({ from: 2600, to: 1500, glide: 3, level: 0.35, attack: 0.4, decay: 2.2, q: 1.2 });
                tone({
                    at: 1.5, from: from * pitch, to: to * pitch, glide: 30, level: 0.8, attack: 4,
                    decay: 24, color: 0.45,
                });
                // Smaller ones that come along
                const small = isIn ? 1.35 : 0.75;
                tone({
                    at: 17 * vary(0.2), from: 1750 * vary(0.12), to: 1750 * small, glide: 8,
                    level: 0.3 * vary(0.3), attack: 1, decay: 7, color: 0.2, side: -0.4,
                });
                tone({
                    at: 31 * vary(0.2), from: 2700 * vary(0.12), to: 2700 * small, glide: 5,
                    level: 0.18 * vary(0.4), attack: 0.7, decay: 4, side: 0.5,
                });
                room(38, 0.24);
            },
        },
        cork: {
            name: "Cork",
            loudness: 0.87,
            length: 0.12,
            rise: 1,
            draw({ isIn, vary, tap, tone, air, room }) {
                const pitch = vary(0.07);
                const [from, to] = isIn ? [270, 980] : [760, 230];
                tone({
                    from: from * pitch, to: to * pitch, glide: 11, level: 0.9, attack: 1.5, decay: 10,
                    color: 0.9,
                });
                // The air that gets out, and the neck of the bottle
                air({ from: 2400, to: 1100, glide: 4, level: 1, attack: 0.3, decay: 3, q: 1 });
                tap({
                    contacts: [[0.3, 1, 0.3]], pitch: isIn ? 1 : 0.8, damping: 150, loss: 0.03,
                    modes: [[610, 0.3], [1480, 0.3], [2700, 0.25], [4300, 0.2]],
                });
                room(26, 0.24);
            },
        },
        hologram: {
            name: "Hologram",
            loudness: 1,
            length: 0.17,
            rise: 1,
            draw({ isIn, vary, tone, air, room }) {
                // Five tiny grains that run up or down, from left to right
                const notes = [990, 1485, 1980, 2640, 3520];
                if (!isIn)
                    notes.reverse();
                notes.forEach((from, i) => {
                    const at = [0, 8, 15, 21, 26][i] * vary(0.05);
                    const level = 0.5 * (1 - 0.13 * i) * (990 / from) ** 0.35;
                    tone({
                        at, from: from * 1.06, to: from, glide: 1.5, level, attack: 0.7, decay: 4.5,
                        color: 0.6, side: 0.35 * (i - 2),
                    });
                    air({ at, from: 3 * from, level: 0.25, attack: 0.3, decay: 1.2, q: 3 });
                });
                tone({ from: 495, to: isIn ? 560 : 440, glide: 15, level: 0.22, attack: 3, decay: 18 });
                room(50, 0.28);
            },
        },
    };
    /* Creating hits */
    function createHit(sound, isIn, seed, rate) {
        const length = round(sound.length * rate);
        const [left, right] = [new Float32Array(length), new Float32Array(length)];
        const toSamples = (ms) => max(1, round((ms * rate) / 1000));
        // The same numbers each time, so a sound never changes
        const random = createRandom(seed);
        const vary = (amount) => 1 + amount * (2 * random() - 1);
        const highest = 0.45 * rate;
        /* Until it's too quiet to hear */
        const getEnvelopes = (attack, decay, start) => {
            const [rise, fall] = [toSamples(attack), toSamples(decay)];
            const count = max(0, min(length - start, rise + 10 * fall));
            return new Float32Array(count).map((_, i) => i < rise ? 0.5 - 0.5 * cos((PI * i) / rise) : exp((rise - i) / fall));
        };
        const hit = {
            isIn,
            vary,
            tap({ contacts, modes, pitch = 1, damping, loss, click = 0, rough = 0 }) {
                const force = new Float32Array(length);
                for (const [at, level, ms] of contacts) {
                    const start = round((at * rate) / 1000);
                    const count = max(2, (ms * rate) / 1000);
                    // As strong as one sample of 1, however long it is
                    for (let i = 0; i < count && start + i < length; i++)
                        force[start + i] +=
                            ((level * PI) / 2 / count) * sin((PI * (i + 0.5)) / count) * vary(rough);
                }
                for (const [j, [mode, level]] of modes.entries()) {
                    const frequency = mode * pitch * vary(0.002);
                    if (frequency > highest)
                        continue;
                    // Each hit is at another place, where some of them ring more than others. They
                    // don't all move the same way at first, which would be a loud peak.
                    const strength = level * vary(0.3) * (j % 4 == 1 || j % 4 == 2 ? -1 : 1);
                    const side = 0.35 * (vary(1) - 1);
                    const angle = (2 * PI * frequency) / rate;
                    const fade = exp(-(damping + PI * loss * frequency) / rate);
                    addRinging(force, angle, fade, strength, [left, right], side);
                }
                for (let i = 1; click && i < length; i++) {
                    const value = click * (force[i] - force[i - 1]);
                    left[i] += value;
                    right[i] += value;
                }
            },
            tone({ at = 0, from, to = from, glide = 1, level, attack, decay, color = 0, side = 0 }) {
                const start = toSamples(at);
                const envelopes = getEnvelopes(attack, decay, start);
                const slide = exp(-1 / toSamples(glide));
                let [angle, distance] = [0, from - to];
                for (let i = 0; i < envelopes.length; i++) {
                    angle += (2 * PI * min(highest, to + distance)) / rate;
                    distance *= slide;
                    const envelope = envelopes[i];
                    const value = level * envelope * sin(angle + color * envelope * sin(angle));
                    left[start + i] += value * (1 - side);
                    right[start + i] += value * (1 + side);
                }
            },
            air({ at = 0, from, to = from, glide = 1, level, attack, decay, q }) {
                const start = toSamples(at);
                const envelopes = getEnvelopes(attack, decay, start);
                const slide = toSamples(glide);
                for (const samples of [left, right]) {
                    let [low, band, g] = [0, 0, 0];
                    for (let i = 0; i < envelopes.length; i++) {
                        // Slow, and often enough
                        if (i % 8 == 0)
                            g = tan((PI * min(highest, to + (from - to) * exp(-i / slide))) / rate);
                        const noise = 2 * random() - 1;
                        const high = (noise - low - (g + 1 / q) * band) / (1 + g * (g + 1 / q));
                        const value = g * high + band;
                        const nextLow = g * value + low;
                        band = g * high + value;
                        low = g * value + nextLow;
                        samples[start + i] += (level * envelopes[i] * value) / q;
                    }
                }
            },
            room(ms, level) {
                // Always the same room, but different for each ear
                const random = createRandom(7);
                for (const samples of [left, right]) {
                    const dry = samples.slice();
                    for (let i = 1; i < length; i++)
                        dry[i] = 0.5 * dry[i] + 0.5 * dry[i - 1];
                    const count = 22;
                    for (let j = 0; j < count; j++) {
                        const part = (j + random()) / count;
                        const delay = toSamples(1.3 + ms * part);
                        const gain = (random() < 0.5 ? -1 : 1) * level * exp(-3.5 * part) * (0.5 + 0.5 * random());
                        addEcho(samples, dry, delay, gain);
                    }
                }
            },
        };
        sound.draw(hit);
        // Whatever is left at the end would be a click
        const end = round(length / 5);
        for (const samples of [left, right])
            for (let i = 0; i < end; i++)
                samples[length - 1 - i] *= i / end;
        return [left, right];
    }
    /* Browsers only speed up functions that run often, so these are on their own */
    function addRinging(force, angle, fade, strength, [left, right], side) {
        const [a, b, gain] = [2 * fade * cos(angle), fade * fade, strength * sin(angle)];
        const [toLeft, toRight] = [1 - side, 1 + side];
        const { length } = force;
        let last = 0;
        let beforeLast = 0;
        for (let i = 0; i < length; i++) {
            const value = a * last - b * beforeLast + gain * force[i];
            beforeLast = last;
            last = value;
            left[i] += toLeft * value;
            right[i] += toRight * value;
        }
    }
    function addEcho(samples, dry, delay, gain) {
        const { length } = samples;
        for (let i = delay; i < length; i++)
            samples[i] += gain * dry[i - delay];
    }
    function vary(amount) {
        return 1 + amount * (2 * random() - 1);
    }
    /* Math.random() can't start from a number. This is Mulberry32. */
    function createRandom(state) {
        return () => {
            state = (state + 0x6d2b79f5) | 0;
            let x = imul(state ^ (state >>> 15), 1 | state);
            x = (x + imul(x ^ (x >>> 7), 61 | x)) ^ x;
            return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
        };
    }
    function createBuffer(channels, sampleRate) {
        const [{ length }] = channels;
        const buffer = new AudioBuffer({ length, sampleRate, numberOfChannels: channels.length });
        channels.forEach((samples, i) => buffer.copyToChannel(samples, i));
        return buffer;
    }
    function createOwnSound(samples) {
        return { buffer: createBuffer([samples], sampleRate) };
    }
    /* Turns the steps of the wheel into sound. Never louder than 0.9, whatever plays. */
    function createPlayer(context) {
        const softer = context.createBiquadFilter();
        const limiter = context.createWaveShaper();
        const volume = context.createGain();
        softer.type = "highshelf";
        softer.frequency.value = 3000;
        limiter.curve = Float32Array.from({ length: 1025 }, (_, i) => {
            const x = i / 512 - 1;
            const [level, soft] = [abs(x), 0.6];
            return level < soft ? x : sign(x) * (soft + 0.3 * tanh((level - soft) / 0.3));
        });
        // The limiter comes last, so it only has something to do at high volumes
        softer.connect(volume).connect(limiter).connect(context.destination);
        let hits = [];
        let hitsOf;
        let turn = 0;
        let isPreparing = false;
        let isWaiting = false;
        let playing = 0;
        /* When the own ones end that are still playing */
        let ends = [];
        let lastTime = -1;
        /* When the next hit can start */
        let nextTime = 0;
        let energy = 0;
        /* Touchpads send many small steps, and only a full one counts */
        let rest = 0;
        /* The amount is 1 for a full step, and negative while zooming out. It's more if the
        browser put several steps into one event, and each of them is heard. The depth is how
        many steps of the default strength the zoom is away from the original size. */
        function step(sound, amount, time, depth = 0) {
            const isIn = amount > 0;
            const passed = time - lastTime;
            if (passed > 1.5)
                energy = rest = 0;
            energy = energy * exp(-passed / 0.25) + abs(amount);
            lastTime = time;
            if (rest * amount < 0)
                rest = 0; // The other direction
            rest += amount;
            for (; abs(rest) >= 0.99; rest -= sign(rest)) {
                const start = max(time, nextTime);
                const gap = spacing * max(0, 1 - (start - time) / maxLag);
                nextTime = start + gap;
                playHit(sound, isIn, start, gap, getRate(sound, depth));
            }
        }
        function playHit(sound, isIn, time, gap, rate) {
            /* How fast the wheel turns, from 0 to 1 */
            const speed = energy / (energy + 2);
            // Many fast ones would be louder than a few, and as even as a machine
            const quieter = min(1, (6 / energy) ** 0.25);
            const level = (1 - 0.7 * speed) * quieter * vary(0.1 + 0.2 * speed);
            const isOwn = "buffer" in sound;
            softer.gain.setTargetAtTime(-20 * max(0, speed - 0.5), time, 0.03);
            // Uneven, but never so late that the next one comes at the same time
            const late = min(0.004 * max(0, speed - 0.5), gap / 4) * vary(1);
            const source = context.createBufferSource();
            const output = context.createGain();
            source.buffer = isOwn ? sound.buffer : getHit(sound, getIndex(isIn));
            source.playbackRate.value = rate;
            turn = (turn + 1) % variants;
            if (isOwn) {
                // It has nothing else to tell the directions apart
                if (!isIn)
                    source.playbackRate.value *= 0.9;
                // It can be long, and many at once would be nothing but noise
                ends = ends.filter((end) => end > time);
                ends.push(time + sound.buffer.duration / source.playbackRate.value);
                output.gain.value = 1 / sqrt(ends.length);
            }
            else
                output.gain.value = level * sound.loudness;
            source.connect(output).connect(isOwn ? volume : softer);
            // Between two samples, the browser would mix them, which dampens high frequencies
            source.start(round((time + late) * context.sampleRate) / context.sampleRate);
            playing++;
            source.onended = () => {
                playing--;
                prepareNext();
            };
        }
        /* The deeper the zoom, the higher the sound. Each step adds a bit less. */
        function getRate(sound, depth) {
            const rise = "buffer" in sound ? 1 : sound.rise;
            return 2 ** ((rise * maxRise * tanh(depth / maxRise)) / 12);
        }
        /* Each is calculated once, which takes a few milliseconds */
        function getHit(sound, index) {
            if (sound != hitsOf) {
                hits = [];
                isPreparing = false;
            }
            hitsOf = sound;
            const { sampleRate } = context;
            return (hits[index] || (hits[index] = createBuffer(createHit(sound, index % 2 == 1, index >> 1, sampleRate), sampleRate)));
        }
        /* A zoom doesn't wait for the next one if another one is ready */
        function getIndex(isIn) {
            const index = 2 * turn + +isIn;
            if (!isPreparing || hits[index])
                return index;
            const ready = hits.findIndex((hit, i) => hit && i % 2 == +isIn);
            return ready < 0 ? index : ready;
        }
        function prepare(sound) {
            if ("buffer" in sound || sound == hitsOf)
                return;
            hits = [];
            hitsOf = sound;
            isPreparing = true;
            prepareNext();
        }
        /* The first ones for both directions. Hidden pages wait long to be idle, so a step
        would otherwise have to calculate its own. */
        function prepareFirst(sound) {
            prepare(sound);
            if (!("buffer" in sound))
                for (const isIn of [true, false])
                    getHit(sound, getIndex(isIn));
        }
        /* One by one, while the browser has nothing else to do. It pauses while the wheel
        turns, and the end of the last hit continues it. */
        function prepareNext() {
            if (!isPreparing || isWaiting || playing)
                return;
            isWaiting = true;
            requestIdleCallback(() => {
                isWaiting = false;
                if (!isPreparing || playing || context.state == "closed")
                    return;
                const index = Array.from({ length: 2 * variants }, (_, i) => i).find((i) => !hits[i]);
                isPreparing = index != undefined;
                if (index != undefined)
                    getHit(hitsOf, index);
                prepareNext();
            });
        }
        return { step, prepare, prepareFirst, volume: volume.gain };
    }
    /* Playing them in this page. The audio device sleeps while nothing plays, because it
    uses power and keeps the computer awake. */
    let context;
    let player;
    let own;
    let awakeUntil = 0;
    let isAwake = false;
    let isBackground = false;
    /* Browsers need a click or a key before that, and Alt, Ctrl and Shift don't count.
    Only the background of the extension can always play. */
    function isAllowed() {
        var _a, _b;
        return isBackground || ((_b = (_a = navigator.userActivation) === null || _a === void 0 ? void 0 : _a.hasBeenActive) !== null && _b !== void 0 ? _b : true);
    }
    /* Only runs in the background, see background/sounds.ts */
    function playForPage(request, tab) {
        var _a;
        // This isn't a part of the tab, so its sound would still be on
        if ((_a = tab === null || tab === void 0 ? void 0 : tab.mutedInfo) === null || _a === void 0 ? void 0 : _a.muted)
            return;
        const { message, sound, steps = 0, volume = 0, depth, seconds } = request;
        isBackground = true;
        if (message == "PREPARE_SOUND")
            prepare(sound, seconds);
        else
            play(steps, sound, volume, depth);
    }
    /* The device takes a while to start, so this runs before the wheel turns */
    async function prepare(id, seconds) {
        if (!isAllowed())
            return;
        try {
            wake(seconds);
            const sound = await getSound(id);
            player.prepareFirst(sound);
        }
        catch (_a) { } // The same happens in play()
    }
    /* Nothing here waits for the device. Its time stands still until it runs, so all steps
    until then are played as soon as it does. */
    async function play(amount, id, volume, depth) {
        if (!isAllowed())
            return;
        try {
            wake();
            const sound = await getSound(id); // Only takes time for a file
            player.volume.value = getGain(volume);
            player.prepare(sound); // If it couldn't before, e.g. after picking another one
            player.step(sound, amount, context.currentTime, depth);
        }
        catch (_a) { } // E.g. there is no audio device, or the extension was updated
    }
    /* Three steps, for the popup */
    async function preview(id, volume) {
        const sound = await getSound(id);
        wake();
        const time = context.currentTime;
        player.volume.setTargetAtTime(0, time, 0.01); // Stops the previous one
        player = createPlayer(context);
        player.volume.value = getGain(volume);
        for (const i of [0, 1, 2])
            player.step(sound, 1, time + 0.15 * i, i + 1);
    }
    function close() {
        context === null || context === void 0 ? void 0 : context.close();
        context = player = own = undefined;
        isAwake = false;
    }
    function createContext() {
        context = new AudioContext();
        player = createPlayer(context);
        awakeUntil = 0;
    }
    /* Half of the slider also sounds like half */
    function getGain(volume) {
        return volume ** 1.5;
    }
    /* Longer than all sounds, and than most pauses between two steps of a zoom */
    function wake(seconds = 12) {
        if (!context)
            createContext();
        awakeUntil = max(awakeUntil, context.currentTime + seconds);
        if (!isAwake)
            stayAwake(context);
        context.resume().catch(() => { }); // E.g. it was closed in the meantime
    }
    /* Ends later than all sounds, which is an event without a timer */
    function stayAwake(current) {
        const silence = current.createConstantSource();
        silence.offset.value = 0;
        silence.connect(current.destination);
        silence.start();
        silence.stop(awakeUntil);
        silence.onended = () => {
            if (current != context)
                return;
            isAwake = current.currentTime < awakeUntil;
            if (isAwake)
                stayAwake(current);
            else
                current.suspend();
        };
        isAwake = true;
    }
    async function getSound(id) {
        if (!id.startsWith("own"))
            return sounds[id] || sounds.bubble;
        if ((own === null || own === void 0 ? void 0 : own.id) != id)
            own = { id, sound: loadOwnSound() };
        return (await own.sound) || sounds.bubble; // The file stays on one computer
    }
    async function loadOwnSound() {
        const { ownSound } = await new Promise((resolve) => {
            if (chrome.storage)
                chrome.storage.local.get("ownSound", resolve);
            // Offscreen documents don't have it
            else
                chrome.runtime.sendMessage({ message: "GET_OWN_SOUND" }, resolve);
        });
        return ownSound && createOwnSound(decode(ownSound));
    }
    /* The opposite of encode() in own-sound.ts */
    function decode(text) {
        const bytes = atob(text);
        const samples = new Float32Array(bytes.length / 2);
        for (let i = 0; i < samples.length; i++) {
            const value = bytes.charCodeAt(2 * i) + 256 * bytes.charCodeAt(2 * i + 1);
            samples[i] = (value < 32768 ? value : value - 65536) / 32768;
        }
        return samples;
    }
    return { sounds, sampleRate, createHit, createOwnSound, createPlayer, playForPage, prepare, play, preview, close };
})();

"use strict";
/* Turns an audio file into a sound that fits next to the others. Only the popup needs
it, because the result is saved. All errors are shown to the user. */
const ownSoundFile = (() => {
    const { abs, ceil, floor, max, min, sqrt } = Math;
    const { sampleRate } = zoomSounds;
    const maxSize = 10; // MB
    const maxLength = 10; // Seconds
    /* Returns 16 bit samples of one channel as text, about 130 KB per second. The
    extension can save 10 MB. */
    async function read(file) {
        const size = file.size / 1e6;
        if (size > maxSize)
            throw new Error(`This file has ${ceil(size)} MB. Choose one up to ${maxSize} MB.`);
        // Reading a whole song would take a lot of memory
        checkLength(await getLength(file));
        const buffer = await decode(file);
        checkLength(buffer.duration);
        const samples = trim(mix(buffer));
        if (!samples.length)
            throw new Error("This file is silent. Choose another one.");
        polish(samples);
        return encode(samples);
    }
    function checkLength(seconds) {
        if (seconds <= maxLength)
            return;
        const text = `${floor(seconds / 60)}:${String(floor(seconds % 60)).padStart(2, "0")}`;
        const length = seconds < 60 ? ceil(seconds) + " seconds" : text;
        throw new Error(`This sound is ${length} long. Choose one up to ${maxLength} seconds.`);
    }
    /* Only reads the start of the file. Some files don't tell their length there. */
    async function getLength(file) {
        const audio = new Audio(URL.createObjectURL(file));
        const { duration } = await new Promise((resolve) => {
            audio.onloadedmetadata = () => resolve(audio);
            audio.onerror = () => resolve({ duration: 0 });
        });
        URL.revokeObjectURL(audio.src);
        return isFinite(duration) ? duration : 0;
    }
    async function decode(file) {
        try {
            const context = new OfflineAudioContext(1, 1, sampleRate);
            return await context.decodeAudioData(await file.arrayBuffer());
        }
        catch (_a) {
            throw new Error("The browser can't play this file. Try an MP3 or a WAV file.");
        }
    }
    function mix(buffer) {
        const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
        return channels[0].map((_, i) => {
            let sum = 0;
            for (const samples of channels)
                sum += samples[i];
            return sum / channels.length;
        });
    }
    /* Silence at the start would be a delay */
    function trim(samples) {
        const isLoud = (sample) => abs(sample) > 0.004;
        let end = samples.length;
        while (end && !isLoud(samples[end - 1]))
            end--;
        return samples.slice(max(0, samples.findIndex(isLoud)), end);
    }
    /* About as loud as the other sounds, and without clicks at its edges */
    function polish(samples) {
        let [peak, loudest] = [0, 0];
        const size = min(samples.length, sampleRate / 10);
        for (let start = 0; start + size <= samples.length; start += size) {
            let sum = 0;
            for (let i = start; i < start + size; i++) {
                peak = max(peak, abs(samples[i]));
                sum += samples[i] ** 2;
            }
            loudest = max(loudest, sqrt(sum / (sampleRate / 10)));
        }
        const level = min(0.1 / loudest, 0.8 / peak);
        const { length } = samples;
        for (let i = 0; i < length; i++)
            samples[i] *= level * min(1, i / 50, (length - 1 - i) / 400);
    }
    function encode(samples) {
        const numbers = Int16Array.from(samples, (sample) => sample * 32767);
        return new Promise((resolve) => {
            const reader = new FileReader();
            // After "data:...;base64,"
            reader.onload = () => resolve(reader.result.split(",")[1]);
            reader.readAsDataURL(new Blob([numbers]));
        });
    }
    return { read };
})();

"use strict";
const { isFirefox } = thisBrowser;
const isPresentation = !chrome.storage;
const extensionID = isPresentation
    ? "nlloamlgdioincflcopfgkbikjgaiihg"
    : chrome.runtime.id;
const webstoreURL = isFirefox
    ? "https://addons.mozilla.org/firefox/addon/smoothzoom-quick-page-zoom/"
    : "https://chromewebstore.google.com/detail/" + extensionID;
// For presentation at zoom.k1k1.dev
if (isPresentation) {
    document.querySelector("#available").style.display = "block";
    // Until the page is closed
    const allListeners = [];
    const createStorage = () => {
        const values = {};
        const listeners = [];
        const change = (keys, pairs, callback) => {
            const changes = {};
            for (const key of keys)
                changes[key] = { newValue: (values[key] = pairs[key]) };
            for (const listener of [...listeners, ...allListeners])
                listener(changes);
            callback === null || callback === void 0 ? void 0 : callback();
        };
        return {
            get: (_keys, callback) => callback(Object.assign({}, values)),
            set: (pairs, callback) => change(Object.keys(pairs), pairs, callback),
            remove: (keys, callback) => change([].concat(keys), {}, callback),
            onChanged: { addListener: (listener) => listeners.push(listener) },
        };
    };
    chrome.storage = {
        sync: createStorage(),
        local: createStorage(),
        onChanged: { addListener: (listener) => allListeners.push(listener) },
    };
}
(() => {
    // In tablet mode, Chrome reports this even if a mouse is connected
    if (window.matchMedia("(any-hover: none)").matches) {
        document.body.classList.add("no-mouse");
        window.addEventListener("pointermove", mouseMoved);
    }
    const titleEl = document.querySelector("#title");
    const reviewEl = document.querySelector("#review");
    const donateEl = document.querySelector("#donate");
    titleEl.onclick = () => isPresentation
        ? location.assign(webstoreURL)
        : chrome.tabs.create({ url: "../index.html" });
    // In Firefox's store, reviews are written on the page of the add-on itself
    reviewEl.href = isFirefox ? webstoreURL : webstoreURL + "/reviews";
    const hasCrypto = donation.crypto.some(({ address }) => address);
    donateEl.hidden = !(donation.kofi || donation.iban || hasCrypto);
    for (const inputEl of document.querySelectorAll("input[key]"))
        if (inputEl.matches("[type='color'], .settings input")) {
            inputEl.addEventListener("input", valuePicked);
            inputEl.addEventListener("change", valueChanged);
        }
        else if (inputEl.type == "range") {
            const isStrength = inputEl.getAttribute("key") == "strength";
            inputEl.addEventListener("input", () => showValue(inputEl, undefined, isStrength));
            inputEl.addEventListener("change", inputClicked); // Includes arrow keys
            if (isStrength)
                inputEl.addEventListener("keydown", strengthKeyPressed);
        }
        else
            inputEl.addEventListener("click", inputClicked);
    if (!/^Win/.test(navigator.platform)) {
        const altKey = /^Mac/.test(navigator.platform) ? "Option" : "Alt";
        for (const el of document.querySelectorAll(".alt-key"))
            el.textContent = altKey;
        document.querySelector("#default-key").textContent = altKey;
    }
    /* Suggested changes on the welcome page. They work through the inputs above,
    and are checked while the option has the suggested value. */
    const stepEls = document.querySelectorAll("[data-key]");
    let previousTransition = "200";
    for (const stepEl of stepEls)
        stepEl.addEventListener("click", stepClicked);
    /* Reset. The second click confirms it, because the list of disabled sites
    can't be brought back. */
    const resetEl = document.querySelector("#reset");
    let isResetConfirmed = false;
    resetEl.onclick = () => {
        if (isResetConfirmed) {
            chrome.storage.sync.remove(Object.keys(storage));
            // The warning of Opera comes back too, see warnings.ts
            chrome.storage.local.remove("isGesturesWarningHidden");
            removeOwnSound();
        }
        confirmReset(!isResetConfirmed);
    };
    resetEl.onmouseleave = () => confirmReset(false);
    const contentEl = document.querySelector("#content");
    /* Firefox closes the popup when the window for picking a color opens, and then the
    color gets lost. The test page has the same options, and stays open.
    https://bugzilla.mozilla.org/show_bug.cgi?id=1292701
    Its new picker (dom.forms.html_color_picker.enabled) keeps the popup open, but
    before it opens, nothing here shows which of the two it will be. */
    if (isFirefox)
        for (const inputEl of document.querySelectorAll("[type='color']"))
            openInTab(inputEl);
    /* Sounds. The file isn't synced, because it's too big. */
    const soundEl = document.querySelector("#sound");
    const ownSoundEl = document.querySelector("#own-sound");
    const ownNameEl = document.querySelector("#own-sound-name");
    const chooseEl = document.querySelector("#choose-sound");
    const removeEl = document.querySelector("#remove-sound");
    const fileEl = document.querySelector("#sound-file");
    const soundErrorEl = document.querySelector("#sound-error");
    const ownOption = new Option("", "own");
    for (const [id, { name }] of Object.entries(zoomSounds.sounds))
        soundEl.add(new Option(name, id));
    soundEl.onchange = () => pickSound(soundEl.value);
    removeEl.onclick = removeOwnSound;
    chooseEl.addEventListener("click", () => fileEl.click());
    // Opera also closes the popup when the window for choosing a file opens
    if (isFirefox || thisBrowser.isOpera)
        openInTab(chooseEl);
    fileEl.onchange = saveOwnSound;
    /* The shortcut can be changed or removed in Chrome's settings. There's no event
    for that, but the user has to come back from there. */
    if (!isPresentation) {
        updateShortcut();
        window.addEventListener("focus", updateShortcut);
        document.addEventListener("visibilitychange", updateShortcut);
    }
    // They are inside of labels, so clicking them would change the option
    for (const infoEl of document.querySelectorAll(".info"))
        infoEl.addEventListener("click", (e) => e.preventDefault());
    /* Current site */
    const siteEl = document.querySelector("#site");
    // Only in the real popup
    const blockedEl = document.querySelector("#blocked");
    let hostname = "";
    let tabId;
    let siteUpdates = 0;
    if (!isPresentation) {
        updateSite();
        // It can still be loading, e.g. while the new tab page is shown
        chrome.tabs.onUpdated.addListener((id, { status }) => {
            if (id == tabId && status)
                updateSite();
        });
    }
    /* Values that are being picked. Chrome fires "input" for each of them, and
    "change" only once the picker closes or the slider is released. */
    const pickedInputs = new Set();
    let port;
    /* Storage */
    const defaultStorage = {
        // Mac and Linux open the menu as soon as the right button is pressed
        activationKey: /^Win/.test(navigator.platform) ? "rightClick" : "altKey",
        holdToZoom: true,
        alwaysFollowCursor: true,
        scrollInZoom: false,
        noZoomOut: false,
        disableInteractivity: false,
        useScreenshot: false,
        showOutline: true,
        outlineColor: "#ff0000",
        customBackground: false,
        backgroundColor: "#000000",
        backgroundOpacity: 1,
        backgroundBlur: 0,
        backgroundGrayscale: 0,
        backgroundCorners: 0,
        backgroundGlow: 0,
        animateIcon: true,
        playSounds: false,
        sound: "bubble",
        soundVolume: 0.5,
        disabledSites: [],
        strength: 0.5,
        transition: 200,
    };
    let storage = Object.assign({}, defaultStorage);
    const loaded = new Promise((resolve) => chrome.storage.sync.get(null, (response) => {
        storage = Object.assign(Object.assign({}, storage), response);
        resolve();
    }));
    // At the same time, because the popup could appear before a second answer
    updateOwnSound(async () => {
        await loaded;
        setInputValues();
        void contentEl.offsetHeight; // Applies the styles without transitions
        contentEl.classList.add("ready");
    });
    chrome.storage.sync.onChanged.addListener((changes) => {
        for (const key of Object.keys(changes))
            updateStorage(key, changes[key].newValue);
        if (changes.sound)
            updateOwnSound();
        setInputValues();
    });
    /* Functions */
    function openInTab(el) {
        if (!document.querySelector("#blocked"))
            return; // Only in the real popup
        const name = isFirefox ? "Firefox" : thisBrowser.name;
        el.title = `Opens in a tab, because ${name} would close this popup`;
        el.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopImmediatePropagation();
            titleEl.click();
            window.close();
        }, { capture: true });
    }
    function mouseMoved({ pointerType }) {
        if (pointerType != "mouse")
            return;
        document.body.classList.remove("no-mouse");
        window.removeEventListener("pointermove", mouseMoved);
    }
    async function updateSite() {
        const update = ++siteUpdates;
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        tabId = tab === null || tab === void 0 ? void 0 : tab.id;
        const isSite = /^https?:/.test((tab === null || tab === void 0 ? void 0 : tab.url) || "");
        hostname = isSite ? new URL(tab.url).hostname : "";
        siteEl.style.display = isSite ? "" : "none";
        setInputValues();
        // Pages that are busy or show an alert answer later
        const blockedBy = await getBlocker(tab);
        if (update != siteUpdates)
            return; // Another page opened in the meantime
        if (blockedEl)
            blockedEl.hidden = blockedBy != "browser";
        if (blockedBy)
            siteEl.style.display = "none";
    }
    /* The browser blocks other extensions, the Chrome Web Store, and its own pages.
    Opera also blocks search engines, e.g. Google, until the user allows them. */
    async function getBlocker(tab) {
        var _a;
        // Until another page opens, the previous one is still shown
        if (!(tab === null || tab === void 0 ? void 0 : tab.id) || tab.pendingUrl || ((_a = tab.url) === null || _a === void 0 ? void 0 : _a.startsWith(location.origin)))
            return;
        const script = {
            target: { tabId: tab.id },
            // Firefox shows XML files without styles
            func: () => document.contentType == "application/pdf" || !document.documentElement.style,
            injectImmediately: true,
        };
        try {
            const [{ result }] = await chrome.scripting.executeScript(script);
            if (result)
                return "browser";
        }
        catch (error) {
            const isPolicy = String(error).includes("ExtensionsSettings");
            const isSearch = thisBrowser.isOpera && isPolicy;
            if (isSearch)
                saveSearchTest(true); // It has its own warning
            return isSearch ? "search setting" : "browser";
        }
    }
    function setInputValues() {
        for (const inputEl of document.querySelectorAll("input[key]")) {
            const key = inputEl.getAttribute("key");
            const { activationKey, strength, transition } = storage;
            const value = storage[key];
            if (key == "disabledSites") {
                inputEl.checked = storage.disabledSites.includes(hostname);
            }
            else if (key == activationKey) {
                inputEl.checked = true;
            }
            else if (key == "holdToZoom") {
                // Scrolling needs the zoom to stay after the key is released
                inputEl.disabled = storage.scrollInZoom;
                inputEl.checked = storage.holdToZoom && !storage.scrollInZoom;
            }
            else if (typeof value == "boolean") {
                inputEl.checked = value;
            }
            else if (inputEl.type == "color") {
                if (!pickedInputs.has(inputEl))
                    inputEl.value = value;
            }
            else if (inputEl.matches(".settings input")) {
                if (!pickedInputs.has(inputEl))
                    showValue(inputEl, value);
            }
            else if (key == "strength") {
                showValue(inputEl, strength);
            }
            else if (key == "transition") {
                showValue(inputEl, transition);
            }
        }
        const { noZoomOut, customBackground, disabledSites } = storage;
        const { sound, playSounds } = storage;
        soundEl.value = sound.startsWith("own") ? "own" : sound;
        // The file is on another computer, so this one plays the default
        if (!soundEl.value)
            soundEl.value = defaultStorage.sound;
        contentEl.classList.toggle("no-zoom-out", noZoomOut);
        contentEl.classList.toggle("has-background", customBackground);
        contentEl.classList.toggle("has-sounds", playSounds);
        // The others can be picked again once it's removed
        const isOwn = soundEl.value == "own" && ownSoundEl.classList.contains("has-file");
        contentEl.classList.toggle("has-own-sound", isOwn);
        contentEl.classList.toggle("disabled", disabledSites.includes(hostname));
        updateSteps();
    }
    function pickSound(id) {
        // Each choice of the own one gets a new name, see types.d.ts
        const sound = id == "own" ? "own-" + Date.now() : id;
        chrome.storage.sync.set({ sound });
        zoomSounds.preview(sound, storage.soundVolume);
        showSoundError("");
    }
    function updateOwnSound(onUpdated) {
        chrome.storage.local.get("ownSoundName", ({ ownSoundName = "" }) => {
            ownOption.text = ownSoundName;
            if (ownSoundName)
                soundEl.add(ownOption);
            else
                ownOption.remove();
            ownSoundEl.classList.toggle("has-file", !!ownSoundName);
            ownNameEl.textContent = ownNameEl.title = ownSoundName || "Your own sound";
            chooseEl.textContent = ownSoundName ? "Replace" : "Choose a file";
            setInputValues();
            onUpdated === null || onUpdated === void 0 ? void 0 : onUpdated();
        });
    }
    async function saveOwnSound() {
        const [file] = fileEl.files;
        fileEl.value = ""; // The same file can be chosen again
        if (!file)
            return;
        try {
            const ownSound = await ownSoundFile.read(file);
            const ownSoundName = file.name.replace(/\.\w+$/, "");
            await new Promise((resolve, reject) => chrome.storage.local.set({ ownSound, ownSoundName }, () => {
                const { lastError } = chrome.runtime || {};
                if (lastError)
                    reject(new Error("There isn't enough space to save this sound."));
                else
                    resolve();
            }));
            pickSound("own");
        }
        catch (error) {
            showSoundError(error.message);
        }
    }
    function removeOwnSound() {
        chrome.storage.local.remove(["ownSound", "ownSoundName"], () => updateOwnSound());
        if (storage.sound.startsWith("own"))
            chrome.storage.sync.remove("sound");
        showSoundError("");
    }
    function showSoundError(text) {
        // The last one stays until it's gone
        if (text)
            soundErrorEl.firstElementChild.textContent = text;
        soundErrorEl.classList.toggle("shown", !!text);
    }
    function updateShortcut() {
        chrome.commands.getAll((commands) => {
            const command = commands.find(({ name }) => name == "toggle-follow-cursor");
            for (const el of document.querySelectorAll(".shortcut"))
                el.textContent = (command === null || command === void 0 ? void 0 : command.shortcut) || el.dataset.unset;
        });
    }
    function confirmReset(isConfirmed) {
        isResetConfirmed = isConfirmed;
        resetEl.textContent = isConfirmed ? "Click again to reset" : "Reset all";
    }
    function getStepInput(stepEl) {
        const selector = `[key="${stepEl.dataset.key}"]`;
        return document.querySelector(selector);
    }
    function updateSteps() {
        for (const stepEl of stepEls) {
            const { type, value, checked } = getStepInput(stepEl);
            const current = type == "range" ? value : String(checked);
            stepEl.checked = current == stepEl.value;
        }
    }
    function stepClicked() {
        const inputEl = getStepInput(this);
        if (inputEl.type == "range") {
            if (this.checked)
                previousTransition = inputEl.value;
            inputEl.value = this.checked ? this.value : previousTransition;
            inputEl.dispatchEvent(new Event("change"));
        }
        else
            inputEl.click();
        updateSteps(); // The option can also refuse to change
    }
    function showValue(inputEl, value = parseFloat(inputEl.value), isRounded = false) {
        const key = inputEl.getAttribute("key");
        // Setting the same value could move a slider that's being dragged
        if (parseFloat(inputEl.value) != value)
            inputEl.value = String(value);
        let text = value + "px";
        if (key == "strength")
            text = `+${getPercent(value, isRounded)}%`;
        else if (key == "transition")
            text = Math.round(value) + "ms";
        else if (inputEl.max == "1")
            text = Math.round(value * 100) + "%";
        inputEl.parentElement.dataset.value = text;
    }
    /* Blur and grayscale can't be seen through an opaque color, so it becomes
    transparent as soon as one of them is used */
    function getChanges(inputEl) {
        const key = inputEl.getAttribute("key");
        if (inputEl.type == "color")
            return { [key]: inputEl.value };
        const value = parseFloat(inputEl.value);
        if (!/Blur|Grayscale/.test(key))
            return { [key]: value };
        let { backgroundOpacity } = storage;
        if (backgroundOpacity == 1 && value && value != storage[key])
            backgroundOpacity = 0.5;
        return { [key]: value, backgroundOpacity };
    }
    /* Not saved here, because Chrome allows only 120 writes per minute */
    function valuePicked() {
        const key = this.getAttribute("key");
        const changes = getChanges(this);
        // Escape brings back the saved color, without a "change" event
        if (changes[key] == storage[key])
            pickedInputs.delete(this);
        else
            pickedInputs.add(this);
        for (const inputEl of document.querySelectorAll(".settings [key]")) {
            const value = changes[inputEl.getAttribute("key")];
            if (value != undefined)
                showValue(inputEl, value);
        }
        previewOptions(changes);
    }
    function previewOptions(detail) {
        // Outside of the real popup, the zoomed page is this one
        if (document.querySelector("#available"))
            window.dispatchEvent(new CustomEvent("preview-options", { detail }));
        else if (tabId != undefined) {
            if (!port) {
                port = chrome.tabs.connect(tabId, { frameId: 0 });
                port.onDisconnect.addListener(() => {
                    void chrome.runtime.lastError; // E.g. pages without a content script
                    port = undefined;
                });
            }
            port.postMessage(detail);
        }
    }
    function valueChanged() {
        pickedInputs.delete(this);
        const changes = getChanges(this);
        chrome.storage.sync.set(changes);
        if (changes.soundVolume != undefined)
            zoomSounds.preview(storage.sound, changes.soundVolume);
    }
    function inputClicked() {
        const key = this.getAttribute("key");
        if (key == "disabledSites") {
            const sites = storage.disabledSites.filter((site) => site != hostname);
            if (this.checked)
                sites.push(hostname);
            chrome.storage.sync.set({ disabledSites: sites });
        }
        else if (this.type == "radio") {
            chrome.storage.sync.set({ activationKey: key });
        }
        else if (key == "strength") {
            saveStrength(this, getPercent(parseFloat(this.value), true));
        }
        else if (key == "transition") {
            chrome.storage.sync.set({ transition: Math.round(parseFloat(this.value)) });
        }
        else {
            if (key == "useScreenshot" && isPresentation) {
                this.checked = false;
                return alert("Install the extension to use this feature.");
            }
            chrome.storage.sync.set({ [key]: this.checked });
            if (key == "playSounds" && this.checked)
                zoomSounds.preview(storage.sound, storage.soundVolume);
        }
    }
    /* The slider has more space for low values, so "step" can't make steps of 10%. Older
    versions didn't have steps, and what they saved stays until the user changes it. */
    function getPercent(value, isRounded = false) {
        const percent = Math.round(getStrength(value) * 100);
        if (!isRounded)
            return percent;
        return percent < 8 ? 5 : Math.round(percent / 10) * 10; // 5% is the lowest one
    }
    function saveStrength(inputEl, percent) {
        const value = percent < 100 ? (percent - 25) / 150 : 0.5 + (percent - 100) / 600;
        const strength = Math.round(value * 1e4) / 1e4;
        showValue(inputEl, strength);
        chrome.storage.sync.set({ strength });
    }
    function strengthKeyPressed(e) {
        const isUp = /^Arrow(Up|Right)$/.test(e.key);
        if (!isUp && !/^Arrow(Down|Left)$/.test(e.key))
            return;
        e.preventDefault();
        const steps = getPercent(parseFloat(this.value)) / 10;
        const next = 10 * (isUp ? Math.floor(steps) + 1 : Math.ceil(steps) - 1);
        saveStrength(this, Math.max(5, Math.min(next, 400)));
    }
    /* Shared functions from content-script */
    function getStrength(percentage) {
        if (percentage < 0.5)
            return 0.25 + 1.5 * percentage;
        return 1 + 6 * (percentage - 0.5);
    }
    function updateStorage(key, value) {
        storage[key] = value !== null && value !== void 0 ? value : defaultStorage[key]; // Empty after a reset
    }
})();

"use strict";
/* Scrolls the options of the popup, one by one. The browser's own scrolling isn't soft:
with CSS scroll snap, a step jumps over three options and then creeps back, and if
animations are off in Windows, it never moves smoothly. So this follows the wheel. */
(() => {
    const popupEl = document.querySelector("#popup");
    const optionsEl = popupEl.querySelector("#options");
    const arrows = popupEl.querySelectorAll(".arrow");
    const fadingEls = popupEl.querySelectorAll("#content > .line, #site-note, #options, .arrow");
    // The welcome page has a copy of the popup, and scrolls on its own next to it
    const isRealPopup = !!document.querySelector("#blocked");
    const areaEl = isRealPopup ? document : popupEl;
    /* The list moves to the goal through three filters in a row. Each one makes it softer,
    so the speed never jumps, also if the goal changes on the way. */
    let goal = 0;
    /* The last place that it can scroll to. The browser rounds the sizes of the list, but
    not this, so it can be a pixel or two further than they say. */
    let end = 0;
    let filters = [0, 0, 0];
    let speed = 0;
    let lastTime = 0;
    let nextFrame;
    /* When fingers on a touchpad moved it for the last time */
    let lastTouch = -1000;
    /* Settings that are opening below their option */
    let openingEl;
    /* Where it was when the popup closed. Unlike the storage of the extension, this can be
    read before the popup appears, and saved until the moment it closes. */
    let lastGoal = 0;
    try {
        if (isRealPopup)
            lastGoal = goal = Number(localStorage.scrollTop) || 0;
    }
    catch (_a) { } // It can be blocked together with cookies
    let isRestoring = !!goal;
    areaEl.addEventListener("wheel", onWheel, { passive: false });
    areaEl.addEventListener("keydown", onKeydown);
    optionsEl.addEventListener("focusin", ({ target }) => {
        // Whatever gets clicked is visible, and a slider shouldn't move away from the mouse
        if (!target.matches(":focus-visible"))
            return;
        // The browser jumps there, but that can't be seen before the next frame
        requestAnimationFrame(() => {
            optionsEl.scrollTop = filters[2];
            const el = target;
            show(el.closest(".settings") || el.closest("label") || el);
        });
    });
    optionsEl.addEventListener("scroll", updateFade);
    const observer = new ResizeObserver(resized);
    observer.observe(optionsEl);
    observer.observe(optionsEl.firstElementChild);
    optionsEl.addEventListener("touchstart", stop, { passive: true });
    // Only after fingers on the screen, because everything else stops at an option
    optionsEl.addEventListener("scrollend", () => {
        if (nextFrame || isRestoring)
            return;
        filters.fill(optionsEl.scrollTop);
        goal = getNearest(optionsEl.scrollTop);
        start();
    });
    optionsEl.addEventListener("transitionrun", ({ target, propertyName }) => {
        if (propertyName != "grid-template-rows")
            return;
        openingEl = target;
        start();
    });
    for (const type of ["transitionend", "transitioncancel"])
        optionsEl.addEventListener(type, ({ target }) => {
            if (target == openingEl)
                openingEl = undefined;
        });
    function onWheel(e) {
        // Has to be read first, or Firefox turns the lines of a wheel into pixels
        const isWheel = !!e.deltaMode;
        const isAtEnd = goal == limit(goal + e.deltaY);
        if (e.defaultPrevented || !e.deltaY || e.ctrlKey)
            return;
        if (isAtEnd && !isRealPopup)
            return; // The welcome page scrolls on
        e.preventDefault();
        const steps = (isWheel || e.timeStamp - lastTouch > 150) && getWheelSteps(e, isWheel);
        if (steps)
            return go(steps * Math.sign(e.deltaY));
        lastTouch = e.timeStamp;
        goal = limit(goal + e.deltaY);
        start();
    }
    /* 0 for touchpads. Wheels send 120 per step, divided by the scale of the display, but
    not in Firefox on every system. */
    function getWheelSteps(e, isWheel) {
        if (!isWheel && Math.abs(e.deltaY) < 20)
            return 0;
        const { wheelDeltaY } = e;
        const steps = [1, devicePixelRatio].map((scale) => (Math.abs(wheelDeltaY) * scale) / 120);
        return Math.round(steps.find((n) => n > 0.9 && Math.abs(n - Math.round(n)) < 0.03) || +isWheel);
    }
    function onKeydown(e) {
        const keys = {
            ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5, Home: -99, End: 99,
        };
        const isUsed = e.target.matches("select, [type=range], [type=radio]");
        if (!keys[e.key] || isUsed)
            return;
        e.preventDefault();
        go(keys[e.key]);
    }
    /* Goes on by this many options, from the one that it's already going to */
    function go(steps) {
        const stops = getStops();
        const ahead = steps > 0
            ? stops.filter((y) => y > goal + 1)
            : stops.filter((y) => y < goal - 1).reverse();
        lastTouch = -1000;
        if (!ahead.length)
            return;
        goal = ahead[Math.min(Math.abs(steps), ahead.length) - 1];
        start();
    }
    /* Where an element is in the list. The welcome page can be scaled and zoomed. */
    function getPlace(el) {
        const { top, height } = optionsEl.getBoundingClientRect();
        const scale = height / optionsEl.offsetHeight || 1;
        const rect = el.getBoundingClientRect();
        return { y: (rect.top - top) / scale + optionsEl.scrollTop, height: rect.height / scale };
    }
    /* Where the list can stop: with an option at the top. Ones that don't fit get more than
    one stop, so that everything in them can be reached. */
    function getStops() {
        const stops = [0];
        for (const el of optionsEl.querySelectorAll("label, .settings, #sound-error, #reset")) {
            const isPart = el.parentElement.closest(".settings");
            if (isPart || !el.checkVisibility({ visibilityProperty: true }))
                continue;
            const { y, height } = getPlace(el);
            for (let i = 0; i < height; i += optionsEl.clientHeight / 2)
                stops.push(y + i);
        }
        // The last hop shouldn't be tiny
        return [...stops.filter((y) => y < end - 12), end].sort((a, b) => a - b);
    }
    function getNearest(y) {
        return getStops().reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));
    }
    function limit(y) {
        return Math.max(0, Math.min(y, end));
    }
    /* As far as it has to, so that the fade doesn't hide it */
    function show(el) {
        const { y, height } = getPlace(el);
        const visible = optionsEl.clientHeight;
        const above = Math.max(y - 32, 0);
        const below = Math.min(y + height - visible + 32, end);
        const stops = getStops();
        if (goal > above)
            goal = Math.max(...stops.filter((y) => y <= above));
        else if (goal < below && height < visible)
            goal = Math.min(...stops.filter((y) => y >= below));
        start();
    }
    function start() {
        isRestoring = false;
        if (nextFrame)
            return;
        lastTime = performance.now();
        speed = 0;
        nextFrame = requestAnimationFrame(move);
    }
    function stop() {
        cancelAnimationFrame(nextFrame);
        nextFrame = undefined;
    }
    /* Only runs until the list is there */
    function move(now) {
        const isTouched = now - lastTouch < 120;
        if (openingEl)
            show(openingEl);
        else if (!isTouched)
            goal = getNearest(goal);
        save();
        // It stays closer to fingers. The change is soft too.
        const time = Math.min(Math.max(now - lastTime, 0), 50) / 1000;
        lastTime = now;
        speed += ((isTouched ? 60 : 17) - speed) * (speed ? 1 - Math.exp(-15 * time) : 1);
        const part = 1 - Math.exp(-speed * time);
        let from = limit(goal);
        filters = filters.map((y) => (from = limit(y + (from - y) * part)));
        const isThere = !openingEl && !isTouched && filters.every((y) => Math.abs(y - goal) < 0.3);
        if (isThere)
            filters.fill(goal);
        optionsEl.scrollTop = filters[2];
        nextFrame = isThere ? undefined : requestAnimationFrame(move);
    }
    /* E.g. a warning appears, and the list gets shorter */
    function resized() {
        const { scrollTop } = optionsEl;
        optionsEl.scrollTop = optionsEl.scrollHeight;
        end = optionsEl.scrollTop;
        optionsEl.scrollTop = scrollTop;
        // Some options only appear after the popup opened
        if (isRestoring)
            filters.fill((optionsEl.scrollTop = goal = limit(lastGoal)));
        updateFade();
        if (goal > end)
            start();
    }
    function save() {
        if (!isRealPopup || goal == lastGoal)
            return;
        lastGoal = goal;
        try {
            localStorage.scrollTop = goal;
        }
        catch (_a) { }
    }
    /* --up and --down go from 0 to 1, as far as there is more to scroll to */
    function updateFade() {
        const { scrollTop } = optionsEl;
        for (const el of arrows) {
            const rest = el.id == "up" ? scrollTop : end - scrollTop;
            const level = Math.sin((Math.min(Math.max(rest, 0) / 48, 1) * Math.PI) / 2);
            for (const fadingEl of fadingEls)
                fadingEl.style.setProperty("--" + el.id, String(level));
            el.style.visibility = level ? "" : "hidden";
        }
    }
})();

"use strict";
/* Shows the warnings of the popup and of the tour after installing, as long as they
are true. They are about features of Opera that get in the way of the zoom. */
if (thisBrowser.isOpera)
    (() => {
        var _a;
        const defaults = {
            // Mac and Linux open the menu as soon as the right button is pressed
            activationKey: /^Win/.test(navigator.platform) ? "rightClick" : "altKey",
            // Nothing tells if the gestures are on. They are off in Opera GX, unless the user
            // turns them on.
            isGesturesWarningHidden: thisBrowser.name != "Opera",
            isSearchBlocked: false,
            // Since the last time that the setting could change, see saveSearchTest()
            isSearchTested: false,
        };
        const state = Object.assign({}, defaults);
        const find = (selector) => document.querySelectorAll(selector);
        chrome.storage.sync.get("activationKey", update);
        chrome.storage.local.get(["isGesturesWarningHidden", "isSearchBlocked"], update);
        // Not at zoom.k1k1.dev
        (_a = chrome.storage.session) === null || _a === void 0 ? void 0 : _a.get("isSearchTested", update);
        chrome.storage.onChanged.addListener((changes) => {
            var _a;
            const saved = {};
            for (const key of Object.keys(defaults))
                if (key in changes)
                    saved[key] = (_a = changes[key].newValue) !== null && _a !== void 0 ? _a : defaults[key];
            update(saved);
        });
        for (const el of find(".gestures-warning > button"))
            el.onclick = () => {
                const saved = { isGesturesWarningHidden: true };
                chrome.storage.local.set(saved);
                update(saved);
            };
        for (const el of find(".gestures-warning span button"))
            // Pages can't link to it, and at zoom.k1k1.dev there's no other way
            if (!chrome.tabs)
                el.parentElement.remove();
            else
                el.onclick = () => chrome.tabs.create({ url: "opera://settings/features" });
        for (const el of find(".search-warning button"))
            el.onclick = () => chrome.tabs.create({ url: "chrome://extensions/?id=" + chrome.runtime.id });
        if (chrome.scripting)
            testSearch();
        function update(saved) {
            Object.assign(state, saved);
            const { activationKey, isGesturesWarningHidden } = state;
            show(".gestures-warning", activationKey == "rightClick" && !isGesturesWarningHidden);
            show(".search-warning", state.isSearchTested && state.isSearchBlocked);
        }
        function show(selector, isShown) {
            for (const el of find(selector)) {
                el.hidden = !isShown;
                // The tour keeps its place then
                if (isShown)
                    el.classList.add("was-shown");
            }
        }
        /* Opera doesn't run extensions on search pages, e.g. Google, unless the user allows
        it. Nothing tells if that's the case, but it's the same for a frame in our own page.
        This one never sends anything, because browsers refuse to use port 1. It shows an
        error instead, and what matters is why we can't run a script in it. */
        async function testSearch() {
            const tab = await chrome.tabs.getCurrent();
            if (!(tab === null || tab === void 0 ? void 0 : tab.id))
                return; // The popup isn't in a tab
            const frameEl = document.createElement("iframe");
            frameEl.hidden = true;
            frameEl.src = "/img/icon.svg"; // Any file of ours, to get the id of the frame
            await load(frameEl, () => document.body.append(frameEl));
            const target = { tabId: tab.id, frameIds: [await getFrameId(frameEl, tab.id)] };
            const { location } = frameEl.contentWindow;
            await load(frameEl, () => location.replace("https://www.google.com:1/"));
            const script = { target, func: () => { } };
            const error = await chrome.scripting.executeScript(script).catch(String);
            frameEl.remove();
            if (/ExtensionsSettings/.test(String(error)))
                saveSearchTest(true);
            else if (/error page/.test(String(error)))
                saveSearchTest(false);
        }
        function load(frameEl, start) {
            return new Promise((resolve) => {
                frameEl.onload = resolve;
                start();
            });
        }
        function getFrameId(frameEl, tabId) {
            return new Promise((resolve) => {
                const { onMessage } = chrome.runtime;
                onMessage.addListener(function listener({ message }, { tab, frameId }) {
                    if (message != "GET_FRAME_ID" || (tab === null || tab === void 0 ? void 0 : tab.id) != tabId)
                        return;
                    onMessage.removeListener(listener);
                    resolve(frameId);
                });
                const { runtime } = frameEl.contentWindow.chrome;
                const ignore = () => void runtime.lastError; // Nobody answers
                runtime.sendMessage({ message: "GET_FRAME_ID" }, ignore);
            });
        }
    })();
/* Changing the setting reloads the extension, and that clears the session. So the
result can't get outdated, and after a reload there's no warning until the next test. */
function saveSearchTest(isSearchBlocked) {
    chrome.storage.local.set({ isSearchBlocked });
    chrome.storage.session.set({ isSearchTested: true });
}
