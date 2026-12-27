interface Sound {
  name: string;
  /* Evens out the differences between them */
  loudness: number;
  /* Seconds that have to pass until a step can play it again */
  gap: number;
  /* Seconds until it's silent */
  length: number;
  /* Adds all parts of one hit */
  draw(hit: Hit): void;
}
/* A file of the user */
interface OwnSound {
  buffer: AudioBuffer;
}
/* One of the variants that a sound plays in turn. All times in it are in milliseconds,
and all frequencies in Hz. */
interface Hit {
  isIn: boolean;
  /* About 1, and different in each hit: vary(0.1) is between 0.9 and 1.1 */
  vary(amount: number): number;
  tap(part: Tap): void;
  tone(part: Tone): void;
  air(part: Air): void;
  /* Reflections inside of something small, of all parts that were added before */
  room(length: number, level: number): void;
}
/* Something solid that gets touched, and rings with many frequencies at once */
interface Tap {
  /* When, how strongly and for how long. Harder things touch each other shorter. */
  contacts: [at: number, level: number, length: number][];
  /* Frequencies and their levels */
  modes: [frequency: number, level: number][];
  pitch?: number;
  /* How fast all of them fade (1/s), and how much faster the high ones do: about 0.002
  is metal or glass, and 0.02 or more is wood */
  damping: number;
  loss: number;
  /* The touch itself, without the ringing */
  click?: number;
  /* How uneven the surfaces are, from 0 to 1 */
  rough?: number;
}
interface Tone {
  at?: number;
  from: number;
  to?: number;
  /* The time until it's most of the way there */
  glide?: number;
  level: number;
  attack: number;
  /* The time until it's 2.7 times quieter */
  decay: number;
  /* Overtones, which fade twice as fast */
  color?: number;
  /* -1 is left, and 1 is right */
  side?: number;
}
interface Air extends Omit<Tone, "color" | "side"> {
  /* Higher is narrower */
  q: number;
}
/* A long file that is playing */
interface Voice {
  source: AudioBufferSourceNode;
  level: AudioParam;
  start: number;
  end: number;
}

/* The sounds of the zoom. They are calculated when they are needed, so there are no
files. Used by the content script and the popup. */
const zoomSounds = (() => {
  const { abs, cos, exp, imul, max, min, PI, random, round, sign, sin, tan, tanh } = Math;
  /* Samples per second of the user's file. Most devices play this many. */
  const sampleRate = 48000;
  /* Hits of each sound and direction, so that no two in a row are the same */
  const variants = 6;

  const sounds: { [id: string]: Sound } = {
    clock: {
      name: "Clock",
      loudness: 0.36,
      gap: 0.055,
      length: 0.11,
      draw({ isIn, vary, tap, room }) {
        const pitch = isIn ? 1 : 0.8;
        // Each tick is three touches: a pin unlocks a wheel, gets pushed by it, and stops it
        const [push, stop] = isIn ? [3.6, 7.2] : [4.4, 9];
        const contacts: Tap["contacts"] = [
          [0, 0.24 * vary(0.3), 0.07],
          [push * vary(0.08), 0.32 * vary(0.3), 0.1],
          [stop * vary(0.04), 1, 0.08],
          [(stop + 0.9) * vary(0.03), 0.3 * vary(0.4), 0.06],
        ];
        tap({
          contacts, pitch, damping: 130, loss: 0.007, click: 0.5, rough: 0.5,
          modes: [
            [1560, 0.35], [2150, 0.9], [2540, 0.45], [3120, 0.5], [3890, 0.6], [4630, 1],
            [5420, 0.6], [6350, 0.7], [7480, 0.55], [8900, 0.5], [10600, 0.4], [12900, 0.2],
          ],
        });
        // The wooden case around it
        tap({
          contacts: contacts.map(([at, level]) => [at, level, 0.35]),
          pitch, damping: 70, loss: 0.03,
          modes: [[410, 0.2], [690, 0.35], [1020, 0.6], [1380, 0.3], [1790, 0.25]],
        });
        room(24, 0.3);
      },
    },
    dial: {
      name: "Dial",
      loudness: 0.39,
      gap: 0.05,
      length: 0.09,
      draw({ isIn, vary, tap, room }) {
        const pitch = isIn ? 1 : 0.8;
        // A spring slides up a tooth, and snaps into the next gap
        const snap = 4.2 * vary(0.06);
        const contacts: Tap["contacts"] = [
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
      loudness: 0.43,
      gap: 0.06,
      length: 0.14,
      draw({ isIn, vary, tap, tone, room }) {
        const pitch = isIn ? 1 : 0.75;
        tap({
          contacts: [[0, 1, 0.17 * vary(0.2)], [0.9 * vary(0.2), 0.16 * vary(0.5), 0.2]],
          pitch, damping: 38, loss: 0.013, click: 0.6, rough: 0.6,
          modes: [
            [830, 1.3], [1190, 0.35], [1540, 0.3], [2010, 0.6], [2290, 0.5], [2870, 0.5],
            [3560, 0.5], [4480, 0.5], [5900, 0.45], [7600, 0.35], [9400, 0.25],
          ],
        });
        // The air inside, and the hand that holds it
        tone({ from: 430 * pitch, level: 0.22, attack: 2, decay: 13 });
        tone({ from: 260 * pitch, to: 190 * pitch, glide: 8, level: 0.2, attack: 1.5, decay: 9 });
        room(32, 0.2);
      },
    },
    bubble: {
      name: "Bubble",
      loudness: 0.57,
      gap: 0.07,
      length: 0.16,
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
    hologram: {
      name: "Hologram",
      loudness: 0.75,
      gap: 0.07,
      length: 0.22,
      draw({ isIn, vary, tap, tone, air, room }) {
        const pitch = isIn ? 1 : 0.75;
        // Light glass. Its modes come in pairs that are nearly the same, and shimmer.
        tap({
          contacts: [[2, 1, 0.22 * vary(0.15)]], pitch, damping: 32, loss: 0.0022, click: 0.15,
          modes: [
            [1480, 0.28], [1494, 0.22], [3434, 0.36], [3461, 0.3], [6290, 0.3], [6338, 0.28],
            [9812, 0.22], [9890, 0.2],
          ],
        });
        // Slides to the next value
        const [from, to] = isIn ? [560, 740] : [740, 560];
        tone({ from, to, glide: 9, level: 0.4, attack: 3, decay: 22, color: 0.5 });
        tone({ at: 9, from: 2 * from, to: 2 * to, glide: 9, level: 0.13, attack: 4, decay: 18, side: 0.6 });
        tone({ at: 15, from: 3 * from, to: 3 * to, glide: 9, level: 0.08, attack: 4, decay: 15, side: -0.6 });
        air({
          from: isIn ? 4200 : 8500, to: isIn ? 8500 : 4200, glide: 14, level: 0.55, attack: 5,
          decay: 11, q: 1.6,
        });
        room(55, 0.26);
      },
    },
    warp: {
      name: "Warp",
      loudness: 0.56,
      gap: 0.07,
      length: 0.2,
      draw({ isIn, vary, tap, tone, air, room }) {
        // A soft push that can be felt more than heard
        tone({
          from: isIn ? 440 : 520, to: isIn ? 270 : 180, glide: 9, level: 0.6, attack: 1.2,
          decay: 20, color: 0.9,
        });
        tap({
          contacts: [[0, 1, 0.5 * vary(0.2)], [1.6 * vary(0.1), 0.3, 0.3]],
          pitch: isIn ? 1 : 0.8, damping: 110, loss: 0.02, click: 0.5,
          modes: [[620, 0.5], [1130, 0.4], [1870, 0.3], [2950, 0.25], [4600, 0.2]],
        });
        // Sound that bends through space, like the cracks in the ice of a lake
        const [low, high] = [480 * vary(0.05), 3300 * vary(0.05)];
        const [from, to] = isIn ? [low, high] : [high, low];
        for (const [ratio, at, level, side] of [[1, 2, 0.42, 0], [1.5, 4, 0.24, -0.6], [2.03, 6, 0.17, 0.6]])
          tone({ at, from: from * ratio, to: to * ratio, glide: 12, level, attack: 3, decay: 13, side });
        air({ at: 2, from: from * 2, to: to * 2, glide: 12, level: 0.5, attack: 5, decay: 10, q: 2.5 });
        room(60, 0.3);
      },
    },
  };

  /* Creating hits */

  function createHit(sound: Sound, isIn: boolean, seed: number, rate: number) {
    const length = round(sound.length * rate);
    const [left, right] = [new Float32Array(length), new Float32Array(length)];
    const toSamples = (ms: number) => max(1, round((ms * rate) / 1000));
    // The same numbers each time, so a sound never changes
    const random = createRandom(seed);
    const vary = (amount: number) => 1 + amount * (2 * random() - 1);
    const highest = 0.45 * rate;
    /* Until it's too quiet to hear */
    const getEnvelopes = (attack: number, decay: number, start: number) => {
      const [rise, fall] = [toSamples(attack), toSamples(decay)];
      const count = max(0, min(length - start, rise + 10 * fall));
      return new Float32Array(count).map((_, i) =>
        i < rise ? 0.5 - 0.5 * cos((PI * i) / rise) : exp((rise - i) / fall)
      );
    };

    const hit: Hit = {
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
          if (frequency > highest) continue;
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
          for (let i = 1; i < length; i++) dry[i] = 0.5 * dry[i] + 0.5 * dry[i - 1];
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
      for (let i = 0; i < end; i++) samples[length - 1 - i] *= i / end;
    return [left, right];
  }
  /* Browsers only speed up functions that run often, so these are on their own */
  function addRinging(
    force: Float32Array,
    angle: number,
    fade: number,
    strength: number,
    [left, right]: Float32Array[],
    side: number
  ) {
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
  function addEcho(samples: Float32Array, dry: Float32Array, delay: number, gain: number) {
    const { length } = samples;
    for (let i = delay; i < length; i++) samples[i] += gain * dry[i - delay];
  }
  function vary(amount: number) {
    return 1 + amount * (2 * random() - 1);
  }
  /* Math.random() can't start from a number. This is Mulberry32. */
  function createRandom(state: number) {
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let x = imul(state ^ (state >>> 15), 1 | state);
      x = (x + imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
    };
  }
  function createBuffer(channels: Float32Array[], sampleRate: number) {
    const [{ length }] = channels;
    const buffer = new AudioBuffer({ length, sampleRate, numberOfChannels: channels.length });
    channels.forEach((samples, i) => buffer.copyToChannel(samples, i));
    return buffer;
  }
  function createOwnSound(samples: Float32Array): OwnSound {
    return { buffer: createBuffer([samples], sampleRate) };
  }

  /* Turns the steps of the wheel into sound. Never louder than 0.9, whatever plays. */
  function createPlayer(context: BaseAudioContext) {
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
    let hits: AudioBuffer[] = [];
    let hitsOf: Sound | undefined;
    let turn = 0;
    let isPreparing = false;
    let isWaiting = false;
    let playing = 0;
    let voice: Voice | undefined;
    let lastTime = -1;
    let lastPlayed = -1;
    let energy = 0;
    /* Touchpads send many small steps, and only a full one counts */
    let rest = 0;

    /* The amount is 1 for a full step, and negative while zooming out */
    function step(sound: Sound | OwnSound, amount: number, time: number) {
      const isIn = amount > 0;
      const passed = time - lastTime;
      if (passed > 1.5) energy = rest = 0;
      energy = energy * exp(-passed / 0.25) + abs(amount);
      lastTime = time;
      /* How fast the wheel turns, from 0 to 1 */
      const speed = energy / (energy + 2);
      const isOwn = "buffer" in sound;
      const length = isOwn ? sound.buffer.duration : sound.length;
      if (isOwn && length >= 0.5) return playOn(sound.buffer, isIn, time);

      if (rest * amount < 0) rest = 0; // The other direction
      rest += amount;
      // The last one of a preview can still be ahead
      const gap = isOwn ? max(0.06, length / 3) : sound.gap;
      if (abs(rest) < 0.99 || abs(time - lastPlayed) < gap) return;
      rest = 0;
      lastPlayed = time;
      // Many fast ones would be louder than a few, and as even as a machine
      const level = (1 - 0.7 * speed) * vary(0.1 + 0.2 * speed);
      if (isOwn) {
        voice?.level.setTargetAtTime(0, time, 0.04);
        voice = createVoice(sound.buffer, isIn, level, time);
        return;
      }
      softer.gain.setTargetAtTime(-20 * max(0, speed - 0.5), time, 0.03);
      const late = 0.012 * max(0, speed - 0.5) * vary(1);
      const source = context.createBufferSource();
      const output = context.createGain();
      source.buffer = getHit(sound, getIndex(isIn));
      turn = (turn + 1) % variants;
      output.gain.value = level * sound.loudness;
      source.connect(output).connect(softer);
      // Between two samples, the browser would mix them, which dampens high frequencies
      source.start(round((time + late) * context.sampleRate) / context.sampleRate);
      playing++;
      source.onended = () => {
        playing--;
        prepareNext();
      };
    }
    /* Each is calculated once, which takes a few milliseconds */
    function getHit(sound: Sound, index: number) {
      if (sound != hitsOf) {
        hits = [];
        isPreparing = false;
      }
      hitsOf = sound;
      const { sampleRate } = context;
      return (hits[index] ||= createBuffer(
        createHit(sound, index % 2 == 1, index >> 1, sampleRate),
        sampleRate
      ));
    }
    /* A zoom doesn't wait for the next one if another one is ready */
    function getIndex(isIn: boolean) {
      const index = 2 * turn + +isIn;
      if (!isPreparing || hits[index]) return index;
      const ready = hits.findIndex((hit, i) => hit && i % 2 == +isIn);
      return ready < 0 ? index : ready;
    }
    function prepare(sound: Sound | OwnSound) {
      if ("buffer" in sound || sound == hitsOf) return;
      hits = [];
      hitsOf = sound;
      isPreparing = true;
      prepareNext();
    }
    /* One by one, while the browser has nothing else to do. It pauses while the wheel
    turns, and the end of the last hit continues it. */
    function prepareNext() {
      if (!isPreparing || isWaiting || playing) return;
      isWaiting = true;
      requestIdleCallback(() => {
        isWaiting = false;
        if (!isPreparing || playing || context.state == "closed") return;
        const index = Array.from({ length: 2 * variants }, (_, i) => i).find((i) => !hits[i]);
        isPreparing = index != undefined;
        if (index != undefined) getHit(hitsOf!, index);
        prepareNext();
      });
    }
    /* Each step continues the same one, or starts it again after its end */
    function playOn(buffer: AudioBuffer, isIn: boolean, time: number) {
      if (!voice || time > voice.end) voice = createVoice(buffer, isIn, 0, time);
      const { source, level, start } = voice;
      const end = time + min(buffer.duration, 1);
      // Fades out if no other step comes in time
      level.cancelScheduledValues(time);
      level.setTargetAtTime(1, time, 0.002);
      level.setTargetAtTime(0, end, 0.12);
      voice.end = min(end + 0.84, start + buffer.duration / source.playbackRate.value);
      source.stop(voice.end);
    }
    function createVoice(buffer: AudioBuffer, isIn: boolean, level: number, start: number): Voice {
      const source = context.createBufferSource();
      const output = context.createGain();
      source.buffer = buffer;
      source.playbackRate.value = isIn ? 1 : 0.9;
      output.gain.value = level;
      source.connect(output).connect(volume);
      source.start(start);
      return { source, level: output.gain, start, end: start + buffer.duration };
    }
    return { step, prepare, volume: volume.gain };
  }

  /* Playing them in this page. The audio device sleeps while nothing plays, because it
  uses power and keeps the computer awake. */

  let context: AudioContext | undefined;
  let player: ReturnType<typeof createPlayer> | undefined;
  let own: { id: string; sound: Promise<OwnSound | undefined> } | undefined;
  let awakeUntil = 0;
  let isAwake = false;
  let isStarting = false;
  let waiting = 0;
  let isBackground = false;

  /* Browsers need a click or a key before that, and Alt, Ctrl and Shift don't count.
  Only the background of the extension can always play. */
  function isAllowed() {
    return isBackground || ((navigator as any).userActivation?.hasBeenActive ?? true);
  }
  /* Only runs in the background, see background/sounds.ts */
  function playForPage({ message, sound, steps = 0, volume = 0 }: SoundRequest) {
    isBackground = true;
    if (message == "PREPARE_SOUND") prepare(sound);
    else play(steps, sound, volume);
  }
  /* Creating it can take 100 ms, so this runs before the wheel turns */
  async function prepare(id: string) {
    if (!isAllowed()) return;
    try {
      if (!context) {
        createContext();
        stayAwake(context!);
      }
      const sound = await getSound(id);
      player?.prepare(sound);
    } catch {} // The same happens in play()
  }
  async function play(amount: number, id: string, volume: number) {
    if (!isAllowed()) return;
    waiting += amount;
    if (isStarting) return;
    isStarting = true;
    try {
      const sound = await getSound(id);
      await wake();
      player!.volume.value = getGain(volume);
      player!.prepare(sound); // If it couldn't before, e.g. after picking another one
      player!.step(sound, max(-1, min(waiting, 1)), context!.currentTime);
    } catch {} // E.g. there is no audio device, or the extension was updated
    waiting = 0;
    isStarting = false;
  }
  /* Three steps, for the popup */
  async function preview(id: string, volume: number) {
    const sound = await getSound(id);
    await wake();
    const time = context!.currentTime;
    player!.volume.setTargetAtTime(0, time, 0.01); // Stops the previous one
    player = createPlayer(context!);
    player.volume.value = getGain(volume);
    for (const delay of [0, 0.15, 0.3]) player.step(sound, 1, time + delay);
  }
  function close() {
    context?.close();
    context = player = own = undefined;
    isAwake = false;
  }
  function createContext() {
    context = new AudioContext();
    player = createPlayer(context);
    awakeUntil = 2.5;
  }
  /* Half of the slider also sounds like half */
  function getGain(volume: number) {
    return volume ** 1.5;
  }
  async function wake() {
    if (!context) createContext();
    awakeUntil = context!.currentTime + 2.5;
    if (!isAwake) stayAwake(context!);
    await context!.resume();
  }
  /* Ends later than all sounds, which is an event without a timer */
  function stayAwake(current: AudioContext) {
    const silence = current.createConstantSource();
    silence.offset.value = 0;
    silence.connect(current.destination);
    silence.start();
    silence.stop(awakeUntil);
    silence.onended = () => {
      if (current != context) return;
      isAwake = current.currentTime < awakeUntil;
      if (isAwake) stayAwake(current);
      else current.suspend();
    };
    isAwake = true;
  }
  async function getSound(id: string) {
    if (!id.startsWith("own")) return sounds[id] || sounds.clock;
    if (own?.id != id) own = { id, sound: loadOwnSound() };
    return (await own.sound) || sounds.clock; // The file stays on one computer
  }
  async function loadOwnSound() {
    const { ownSound } = await new Promise<{ [key: string]: any }>((resolve) => {
      if (chrome.storage) chrome.storage.local.get("ownSound", resolve);
      // Offscreen documents don't have it
      else chrome.runtime.sendMessage({ message: "GET_OWN_SOUND" }, resolve);
    });
    return ownSound && createOwnSound(decode(ownSound));
  }
  /* The opposite of encode() in own-sound.ts */
  function decode(text: string) {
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
