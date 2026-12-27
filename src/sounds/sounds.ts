interface Sound {
  name: string;
  /* Evens out the differences between them */
  loudness: number;
  /* Seconds that have to pass until a step can play it again. Without it, one voice
  plays on as long as the wheel turns, and each step only changes it. */
  gap?: number;
  /* How fast the last one makes room for the next one */
  release?: number;
  play(voice: Voice): void;
}
interface Voice {
  context: BaseAudioContext;
  output: GainNode;
  /* When this step happened, in seconds of the context */
  time: number;
  isIn: boolean;
  /* Goes up while zooming in, and down while zooming out */
  position: number;
  /* How fast the wheel turns, from 0 to 1 */
  speed: number;
  start: number;
  end: number;
  /* What a voice that plays on needs for the next steps */
  sources: AudioScheduledSourceNode[];
  params: { [name: string]: AudioParam };
}
interface Part {
  /* Hz at the start and at the end */
  from: number;
  to?: number;
  level: number;
  /* Seconds */
  delay?: number;
  attack?: number;
  /* Until it's 20 times quieter */
  decay: number;
  type?: OscillatorType;
}
interface NoisePart extends Part {
  filter?: BiquadFilterType;
  /* Higher is narrower */
  q?: number;
}

/* The sounds of the zoom. They are calculated with Web Audio when they are needed, so
there are no files. Used by the content script and the popup. */
const zoomSounds = (() => {
  const { abs, exp, max, min, random, round, sign, tanh } = Math;
  /* The notes of the sounds with a melody, in half tones. They all fit together. */
  const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  /* Samples per second */
  const sampleRate = 44100;
  let noise: AudioBuffer | undefined;

  const sounds: { [id: string]: Sound } = {
    clock: {
      name: "Clock",
      loudness: 1.25,
      gap: 0.06,
      release: 0.02,
      play(voice) {
        const pitch = (voice.isIn ? 1 : 0.76) * vary(0.02);
        addNoise(voice, { from: 4600 * pitch, q: 3, level: 0.75, decay: 0.012 });
        addTone(voice, { from: 2150 * pitch, level: 0.34, decay: 0.03 });
        addTone(voice, { from: 1020 * pitch, level: 0.2, decay: 0.045 });
      },
    },
    click: {
      name: "Soft click",
      loudness: 1.2,
      gap: 0.05,
      release: 0.02,
      play(voice) {
        const pitch = (voice.isIn ? 1 : 0.8) * vary(0.04);
        addNoise(voice, { from: 1500 * pitch, filter: "lowpass", level: 0.6, attack: 0.002, decay: 0.018 });
        addTone(voice, { from: 420 * pitch, to: 250 * pitch, level: 0.5, attack: 0.002, decay: 0.04 });
      },
    },
    camera: {
      name: "Camera ring",
      loudness: 1.6,
      gap: 0.06,
      release: 0.03,
      play(voice) {
        const pitch = (voice.isIn ? 1 : 0.85) * vary(0.03);
        // The ring slides into the next notch
        addNoise(voice, { from: 2300 * pitch, q: 1.5, level: 0.16, attack: 0.012, decay: 0.05 });
        for (const [delay, level] of [[0.004, 0.45], [0.022, 0.8]]) {
          addNoise(voice, { from: 5200 * pitch, q: 2, level, decay: 0.009, delay });
          addTone(voice, { from: 3300 * pitch, level: level * 0.3, decay: 0.02, delay });
        }
      },
    },
    typewriter: {
      name: "Typewriter",
      loudness: 0.85,
      gap: 0.06,
      release: 0.04,
      play(voice) {
        const pitch = (voice.isIn ? 1 : 0.88) * vary(0.06);
        addNoise(voice, { from: 1900 * pitch, q: 0.8, level: 0.85, decay: 0.022 });
        addTone(voice, { from: 170 * pitch, to: 85 * pitch, level: 0.6, attack: 0.002, decay: 0.06 });
        addTone(voice, { from: 2750 * pitch, level: 0.1, decay: 0.09 });
      },
    },
    wood: {
      name: "Wood",
      loudness: 0.8,
      gap: 0.07,
      release: 0.03,
      play(voice) {
        const pitch = (voice.isIn ? 1 : 0.75) * vary(0.015);
        addTone(voice, { from: 830 * pitch, level: 0.62, attack: 0.001, decay: 0.075 });
        addTone(voice, { from: 2010 * pitch, level: 0.25, attack: 0.001, decay: 0.03 });
        addNoise(voice, { from: 2600 * pitch, level: 0.3, decay: 0.008 });
      },
    },
    bubble: {
      name: "Bubble",
      loudness: 0.65,
      gap: 0.08,
      release: 0.03,
      play(voice) {
        const pitch = vary(0.12);
        const [from, to] = voice.isIn ? [380, 1050] : [900, 340];
        addTone(voice, { from: from * pitch, to: to * pitch, level: 0.7, attack: 0.006, decay: 0.095 });
      },
    },
    marimba: {
      name: "Marimba",
      loudness: 0.45,
      gap: 0.08,
      release: 0.16,
      play(voice) {
        const from = getNote(voice, 261.6);
        addTone(voice, { from, level: 0.55, attack: 0.002, decay: 0.42 });
        addTone(voice, { from: from * 3.93, level: 0.16, attack: 0.001, decay: 0.09 });
        addTone(voice, { from: from * 9.2, level: 0.05, attack: 0.001, decay: 0.03 });
      },
    },
    glass: {
      name: "Glass",
      loudness: 0.5,
      gap: 0.09,
      release: 0.2,
      play(voice) {
        const from = getNote(voice, 1046.5, 6);
        addTone(voice, { from, level: 0.3, attack: 0.002, decay: 0.75 });
        addTone(voice, { from: from * 2.32, level: 0.13, attack: 0.001, decay: 0.4 });
        addTone(voice, { from: from * 4.25, level: 0.06, attack: 0.001, decay: 0.16 });
      },
    },
    arcade: {
      name: "Arcade",
      loudness: 1,
      gap: 0.09,
      release: 0.015,
      play(voice) {
        const [first, second] = voice.isIn ? [523, 784] : [523, 349];
        addTone(voice, { type: "square", from: first, level: 0.24, attack: 0.002, decay: 0.05 });
        addTone(voice, { type: "square", from: second, level: 0.24, attack: 0.002, decay: 0.09, delay: 0.04 });
      },
    },
    zipper: {
      name: "Zipper",
      loudness: 1,
      play(voice) {
        const { context, isIn, speed, params } = voice;
        if (!params.level) {
          const [teeth, noise] = [context.createOscillator(), createNoise(context)];
          const [depth, gate, level] = [0.5, 0.25, 0].map((value) => createGain(context, value));
          const filter = createFilter(context, "bandpass", isIn ? 2200 : 3400, 1.4);
          teeth.type = "sawtooth";
          teeth.frequency.value = isIn ? 28 : 52;
          teeth.connect(depth).connect(gate.gain); // Each tooth lets some noise through
          noise.connect(gate).connect(filter).connect(level).connect(voice.output);
          voice.params = { level: level.gain, teeth: teeth.frequency, filter: filter.frequency };
          startAll(voice, [teeth, noise]);
        }
        const pitch = isIn ? 1 : 0.6;
        glide(voice, "teeth", (45 + 75 * speed) * pitch, 0.08);
        glide(voice, "filter", (2600 + 2200 * speed) * pitch, 0.1);
        swell(voice, { level: 0.6 + 0.4 * speed, attack: 0.02, hold: 0.13, release: 0.05 });
      },
    },
    whistle: {
      name: "Slide whistle",
      loudness: 0.35,
      play(voice) {
        const { context, isIn, position, speed, params } = voice;
        // About two half tones per step, and less the higher or lower it gets
        const pitch = 880 * 2 ** (1.1 * tanh(position / 7));
        if (!params.level) {
          const [tone, tremble] = [context.createOscillator(), context.createOscillator()];
          const breath = createNoise(context);
          const [depth, air, level] = [14, 0.12, 0].map((value) => createGain(context, value));
          tone.frequency.value = pitch * (isIn ? 0.8 : 1.25);
          tremble.frequency.value = 6;
          tremble.connect(depth).connect(tone.detune);
          tone.connect(level).connect(voice.output);
          breath.connect(createFilter(context, "bandpass", 2000, 2)).connect(air).connect(level);
          voice.params = { level: level.gain, tone: tone.frequency };
          startAll(voice, [tone, tremble, breath]);
        }
        glide(voice, "tone", pitch, 0.06);
        swell(voice, { level: 0.26 + 0.1 * speed, attack: 0.025, hold: 0.16, release: 0.07 });
      },
    },
    whoosh: {
      name: "Whoosh",
      loudness: 0.42,
      play(voice) {
        const { context, isIn, speed, params } = voice;
        if (!params.level) {
          const [noise, level] = [createNoise(context), createGain(context, 0)];
          const filter = createFilter(context, "bandpass", isIn ? 260 : 1100, 0.9);
          noise.connect(filter).connect(level).connect(voice.output);
          voice.params = { level: level.gain, filter: filter.frequency };
          startAll(voice, [noise]);
        }
        glide(voice, "filter", isIn ? 700 + 1700 * speed : 420 + 500 * speed, 0.22);
        swell(voice, { level: 0.8 + 0.5 * speed, attack: 0.09, hold: 0.25, release: 0.2 });
      },
    },
  };

  /* Short ones play on each step. Longer ones play on until the wheel stops, and start
  again if they end before that. */
  function createOwnSound(samples: Float32Array): Sound {
    const buffer = createBuffer(samples);
    const length = buffer.duration;
    const createSource = ({ context, isIn }: Voice) => {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = isIn ? 1 : 0.9;
      return source;
    };
    if (length < 0.5)
      return {
        name: "",
        loudness: 1,
        gap: max(0.06, length / 3),
        release: 0.04,
        play(voice) {
          const source = createSource(voice);
          source.connect(voice.output);
          source.start(voice.time);
        },
      };
    return {
      name: "",
      loudness: 1,
      play(voice) {
        if (!voice.params.level) {
          const [source, level] = [createSource(voice), createGain(voice.context, 0)];
          source.connect(level).connect(voice.output);
          voice.params = { level: level.gain };
          startAll(voice, [source]);
        }
        swell(voice, { level: 1, attack: 0.002, hold: min(length, 1), release: 0.12 });
        voice.end = min(voice.end, voice.start + length);
      },
    };
  }

  /* Parts of the sounds */

  /* Slightly different each time, like real ones */
  function vary(amount: number) {
    return 1 + amount * (2 * random() - 1);
  }
  /* Goes up the scale and starts again after its last note */
  function getNote({ position }: Voice, lowest: number, count = scale.length) {
    const index = (round(position) + 1) % count;
    return lowest * 2 ** (scale[(index + count) % count] / 12);
  }
  function addTone(voice: Voice, part: Part) {
    const { type = "sine", from, to = from, decay } = part;
    const tone = voice.context.createOscillator();
    const { level, start, end } = createLevel(voice, part);
    tone.type = type;
    tone.frequency.setValueAtTime(from, start);
    if (to != from) tone.frequency.exponentialRampToValueAtTime(to, start + decay);
    tone.connect(level).connect(voice.output);
    tone.start(start);
    tone.stop(end);
  }
  function addNoise(voice: Voice, part: NoisePart) {
    const { filter = "bandpass", from, q = 1 } = part;
    const source = createNoise(voice.context);
    const { level, start, end } = createLevel(voice, part);
    const band = createFilter(voice.context, filter, from, q);
    source.connect(band).connect(level).connect(voice.output);
    source.start(start, random());
    source.stop(end);
  }
  /* A jump at the start or at the end would be another click */
  function createLevel(voice: Voice, { level: loudest, delay = 0, attack = 0.0007, decay }: Part) {
    const level = createGain(voice.context, 0);
    const start = voice.time + delay;
    level.gain.setValueAtTime(0, start);
    level.gain.linearRampToValueAtTime(loudest, start + attack);
    level.gain.setTargetAtTime(0, start + attack, decay / 3);
    return { level, start, end: start + attack + 2.5 * decay };
  }
  function createGain(context: BaseAudioContext, value: number) {
    const node = context.createGain();
    node.gain.value = value;
    return node;
  }
  function createFilter(context: BaseAudioContext, type: BiquadFilterType, frequency: number, q: number) {
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    return filter;
  }
  function createBuffer(samples: Float32Array) {
    const buffer = new AudioBuffer({ length: samples.length, sampleRate });
    buffer.copyToChannel(samples, 0);
    return buffer;
  }
  function createNoise(context: BaseAudioContext) {
    noise ||= createBuffer(Float32Array.from({ length: 2 * sampleRate }, () => vary(1) - 1));
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    return source;
  }

  /* Voices that play on */

  function startAll(voice: Voice, sources: AudioScheduledSourceNode[]) {
    voice.sources = sources;
    for (const source of sources) source.start(voice.time);
  }
  function glide({ params, time }: Voice, name: string, value: number, duration: number) {
    // What it's doing now goes on, and only what was planned for later is gone
    params[name].cancelScheduledValues(time);
    params[name].setTargetAtTime(value, time, duration);
  }
  /* Fades out if no other step comes in time */
  function swell(
    voice: Voice,
    { level, attack, hold, release }: { level: number; attack: number; hold: number; release: number }
  ) {
    glide(voice, "level", level, attack);
    voice.params.level.setTargetAtTime(0, voice.time + hold, release);
    voice.end = voice.time + hold + 7 * release;
    for (const source of voice.sources) source.stop(voice.end);
  }

  /* Turns the steps of the wheel into voices. Never louder than 0.9, whatever plays. */
  function createPlayer(context: BaseAudioContext) {
    const limiter = context.createWaveShaper();
    const volume = context.createGain();
    limiter.curve = Float32Array.from({ length: 1025 }, (_, i) => {
      const x = i / 512 - 1;
      const [level, soft] = [abs(x), 0.6];
      return level < soft ? x : sign(x) * (soft + 0.3 * tanh((level - soft) / 0.3));
    });
    limiter.connect(volume).connect(context.destination);
    let voice: Voice | undefined;
    let lastTime = -1;
    let energy = 0;
    let position = 0;
    /* Touchpads send many small steps, and only a full one counts */
    let rest = 0;

    /* The amount is 1 for a full step, and negative while zooming out */
    function step(sound: Sound, amount: number, time: number) {
      const isIn = amount > 0;
      const passed = time - lastTime;
      if (passed > 1.5) position = energy = rest = 0;
      energy = energy * exp(-passed / 0.25) + abs(amount);
      lastTime = time;
      const speed = energy / (energy + 2);
      const { gap, release = 0.05 } = sound;
      if (gap == undefined) {
        position += amount;
        if (!voice || time > voice.end) voice = createVoice(time, sound.loudness);
        Object.assign(voice, { time, isIn, position, speed });
        sound.play(voice);
        return;
      }
      if (rest * amount < 0) rest = 0; // The other direction
      rest += amount;
      // The last one of a preview can still be ahead
      if (abs(rest) < 0.99 || (voice && abs(time - voice.start) < gap)) return;
      rest = 0;
      position += sign(amount);
      voice?.output.gain.setTargetAtTime(0, time, release);
      // Many fast ones would be louder than a few
      voice = createVoice(time, sound.loudness * (1 - 0.7 * speed) * vary(0.1));
      Object.assign(voice, { isIn, position, speed });
      sound.play(voice);
    }
    function createVoice(time: number, level: number): Voice {
      const output = createGain(context, level);
      output.connect(limiter);
      return { context, output, time, start: time, end: time, isIn: true, position, speed: 0, sources: [], params: {} };
    }
    return { step, volume: volume.gain };
  }

  /* Playing them in this page. The audio device sleeps while nothing plays, because it
  uses power and keeps the computer awake. */

  let context: AudioContext | undefined;
  let player: ReturnType<typeof createPlayer> | undefined;
  let own: { id: string; sound: Promise<Sound | undefined> } | undefined;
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
  function prepare(id: string) {
    if (context || !isAllowed()) return;
    getSound(id).catch(() => {}); // The same happens in play()
    try {
      createContext();
      stayAwake(context!);
    } catch {}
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

  return { sounds, sampleRate, createOwnSound, createPlayer, playForPage, prepare, play, preview, close };
})();
