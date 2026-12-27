/* Other versions of the sounds, only for sounds.html. "A" is always the one in
src/sounds/sounds.ts. To pick another one, copy its loudness, gap, length and draw()
there. */
const soundVersions = {
  clock: {
    A: { text: "A small clock in a wooden case. Three tiny touches in each tick." },
    B: {
      text: "A wristwatch at your ear. Higher, finer and shorter, without wood.",
      loudness: 0.41,
      gap: 0.05,
      length: 0.08,
      draw({ isIn, vary, tap, room }) {
        const pitch = isIn ? 1 : 0.8;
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
    C: {
      text: "A grandfather clock. Deeper and slower, with a big wooden case.",
      loudness: 0.39,
      gap: 0.065,
      length: 0.17,
      draw({ isIn, vary, tap, room }) {
        const pitch = isIn ? 1 : 0.78;
        const contacts = [
          [0, 0.2 * vary(0.3), 0.12],
          [4.8 * vary(0.08), 0.3 * vary(0.3), 0.15],
          [9.8 * vary(0.04), 1, 0.13],
          [11.2 * vary(0.03), 0.25 * vary(0.4), 0.1],
        ];
        tap({
          contacts, pitch, damping: 100, loss: 0.006, click: 0.4, rough: 0.5,
          modes: [
            [1180, 0.5], [1720, 0.6], [2260, 0.6], [2950, 0.45], [3700, 0.5], [4900, 0.4],
            [6200, 0.3], [8100, 0.2],
          ],
        });
        tap({
          contacts: contacts.map(([at, level]) => [at, level, 0.6]),
          pitch, damping: 48, loss: 0.022,
          modes: [[265, 0.4], [390, 0.6], [540, 0.8], [735, 0.6], [980, 0.5], [1310, 0.3]],
        });
        room(48, 0.32);
      },
    },
  },
  dial: {
    A: { text: "The crown of a fine watch. A spring climbs a tooth and snaps in." },
    B: {
      text: "The dial of a safe. Heavy steel, deeper and more solid.",
      loudness: 0.35,
      gap: 0.06,
      length: 0.15,
      draw({ isIn, vary, tap, room }) {
        const pitch = isIn ? 1 : 0.8;
        const snap = 5.5 * vary(0.06);
        const contacts = [
          [0, 0.14 * vary(0.4), 0.1],
          [2.4 * vary(0.1), 0.1 * vary(0.5), 0.08],
          [snap, 1, 0.13],
          [snap + 1.5 * vary(0.1), 0.35 * vary(0.3), 0.1],
        ];
        tap({
          contacts, pitch, damping: 85, loss: 0.002, click: 0.5, rough: 0.4,
          modes: [
            [880, 0.4], [1290, 0.6], [1760, 0.5], [2380, 0.6], [3050, 0.45], [3870, 0.5],
            [4920, 0.35], [6100, 0.3], [7700, 0.2],
          ],
        });
        tap({
          contacts: [[snap, 1, 0.9]], pitch, damping: 90, loss: 0.02,
          modes: [[210, 0.7], [335, 0.8], [505, 0.5]],
        });
        room(42, 0.28);
      },
    },
    C: {
      text: "The volume knob of a good amplifier. Soft and muted, nearly without metal.",
      loudness: 0.7,
      gap: 0.05,
      length: 0.09,
      draw({ isIn, vary, tap, room }) {
        const pitch = isIn ? 1 : 0.8;
        const snap = 3 * vary(0.06);
        const contacts = [
          [0, 0.15 * vary(0.4), 0.2],
          [snap, 1, 0.2],
          [snap + 1 * vary(0.1), 0.25 * vary(0.3), 0.2],
        ];
        tap({
          contacts, pitch, damping: 260, loss: 0.006, click: 0.6, rough: 0.6,
          modes: [
            [1450, 0.7], [1980, 0.6], [2640, 0.6], [3420, 0.5], [4300, 0.45], [5600, 0.35],
            [7200, 0.3],
          ],
        });
        tap({
          contacts: [[snap, 1, 0.7]], pitch, damping: 150, loss: 0.03,
          modes: [[330, 0.6], [540, 0.6], [860, 0.5]],
        });
        room(14, 0.2);
      },
    },
  },
  wood: {
    A: { text: "A wood block. The same note as before, but drier and with grain." },
    B: {
      text: "Two hard sticks. High and clear, and carries further.",
      loudness: 0.48,
      gap: 0.06,
      length: 0.15,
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
    C: {
      text: "A knock on a hollow box. Low and soft.",
      loudness: 0.44,
      gap: 0.065,
      length: 0.16,
      draw({ isIn, vary, tap, room }) {
        tap({
          contacts: [[0, 1, 0.55 * vary(0.2)], [2.2 * vary(0.2), 0.2 * vary(0.5), 0.4]],
          pitch: isIn ? 1 : 0.76, damping: 42, loss: 0.026, click: 1.2, rough: 0.9,
          modes: [
            [295, 0.6], [405, 0.8], [530, 0.7], [700, 0.6], [930, 0.6], [1260, 0.5],
            [1710, 0.5], [2350, 0.45], [3200, 0.4], [4500, 0.35], [6300, 0.3],
          ],
        });
        room(36, 0.26);
      },
    },
  },
  bubble: {
    A: { text: "A bubble under water that brings two small ones along." },
    B: {
      text: "A drop in a cave. Higher, with a tiny splash first and an echo.",
      loudness: 0.86,
      gap: 0.075,
      length: 0.24,
      draw({ isIn, vary, tone, air, room }) {
        const pitch = vary(0.07);
        const [from, to] = isIn ? [1050, 1750] : [1500, 860];
        air({ from: 5200, to: 3000, glide: 2, level: 0.5, attack: 0.2, decay: 1.6, q: 1 });
        tone({
          at: 7 * vary(0.15), from: from * pitch, to: to * pitch, glide: 20, level: 0.6,
          attack: 1.6, decay: 15, color: 0.3,
        });
        tone({
          at: 24 * vary(0.15), from: 1.9 * from * pitch, to: 1.9 * to * pitch, glide: 9,
          level: 0.15 * vary(0.4), attack: 1, decay: 6, side: 0.5,
        });
        room(105, 0.3);
      },
    },
    C: {
      text: "A cork that pops. Short and round, less water.",
      loudness: 0.87,
      gap: 0.06,
      length: 0.12,
      draw({ isIn, vary, tap, tone, air, room }) {
        const pitch = vary(0.07);
        const [from, to] = isIn ? [270, 980] : [760, 230];
        tone({
          from: from * pitch, to: to * pitch, glide: 11, level: 0.9, attack: 1.5, decay: 10,
          color: 0.9,
        });
        air({ from: 2400, to: 1100, glide: 4, level: 1, attack: 0.3, decay: 3, q: 1 });
        tap({
          contacts: [[0.3, 1, 0.3]], pitch: isIn ? 1 : 0.8, damping: 150, loss: 0.03,
          modes: [[610, 0.3], [1480, 0.3], [2700, 0.25], [4300, 0.2]],
        });
        room(26, 0.24);
      },
    },
  },
  hologram: {
    A: { text: "Glass made of light. A soft tap that slides to its next value." },
    B: {
      text: "Data that counts. Five tiny grains run up or down, from left to right.",
      loudness: 1,
      gap: 0.075,
      length: 0.17,
      draw({ isIn, vary, tone, air, room }) {
        const notes = [990, 1485, 1980, 2640, 3520];
        if (!isIn) notes.reverse();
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
    C: {
      text: "A touch of air. No click at all, just a breath with a soft note in it.",
      loudness: 0.77,
      gap: 0.075,
      length: 0.2,
      draw({ isIn, vary, tone, air, room }) {
        const [from, to] = isIn ? [520, 780] : [700, 450];
        air({
          from: 2 * from, to: 4 * to, glide: 16, level: 2.2 * vary(0.1), attack: 9, decay: 17, q: 4,
        });
        air({ from: 5000, to: 9000, glide: 14, level: 0.5, attack: 7, decay: 12, q: 1.2 });
        for (const side of [-0.7, 0.7])
          tone({
            from: from * (1 + 0.004 * side), to: to * (1 + 0.004 * side), glide: 14, level: 0.2,
            attack: 8, decay: 22, color: 0.4, side,
          });
        room(65, 0.3);
      },
    },
  },
  warp: {
    A: { text: "Space that bends. A soft push, and a quick sweep like cracking ice." },
    B: {
      text: "The magnetic lock of a spaceship. A tiny motor between two metal clacks.",
      loudness: 0.41,
      gap: 0.075,
      length: 0.16,
      draw({ isIn, vary, tap, tone, air, room }) {
        const pitch = isIn ? 1 : 0.8;
        const end = 24 * vary(0.05);
        const contacts = [[0, 0.55, 0.12], [end, 1, 0.14], [end + 1.7, 0.3 * vary(0.3), 0.1]];
        tap({
          contacts, pitch, damping: 120, loss: 0.003, click: 0.5, rough: 0.4,
          modes: [
            [740, 0.5], [1110, 0.6], [1630, 0.6], [2270, 0.5], [3140, 0.45], [4380, 0.4],
            [6050, 0.35], [8300, 0.25],
          ],
        });
        const [from, to] = isIn ? [190, 430] : [400, 170];
        tone({ at: 2, from, to, glide: 12, level: 0.55, attack: 4, decay: 9, color: 3.2 });
        air({ at: 2, from: 9 * from, to: 9 * to, glide: 12, level: 0.8, attack: 5, decay: 9, q: 5 });
        tone({ at: end, from: 330 * pitch, to: 200 * pitch, glide: 6, level: 0.7, attack: 0.8, decay: 10 });
        room(45, 0.3);
      },
    },
    C: {
      text: "A pulse of energy. Round and low, without a click.",
      loudness: 0.68,
      gap: 0.075,
      length: 0.2,
      draw({ isIn, vary, tone, air, room }) {
        const [from, to] = isIn ? [290, 470] : [430, 240];
        for (const side of [-0.7, 0.7]) {
          const pitch = (1 + 0.006 * side) * vary(0.004);
          tone({
            from: from * pitch, to: to * pitch, glide: 14, level: 0.42, attack: 5, decay: 22,
            color: 2, side,
          });
          tone({
            at: 6, from: 3 * from * pitch, to: 3 * to * pitch, glide: 10, level: 0.12, attack: 6,
            decay: 14, color: 1, side: -side,
          });
        }
        air({ from: 5 * from, to: 8 * to, glide: 14, level: 0.9, attack: 6, decay: 13, q: 3 });
        room(60, 0.28);
      },
    },
  },
};

/* The first Clock, Wood and Bubble with their own player, exactly as they were, to
compare them. Everything below can be deleted after that. */
const oldSounds = (() => {
  const { abs, exp, random, sign, tanh } = Math;
  const sampleRate = 44100;
  let noise;

  const sounds = {
    clock: {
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
    wood: {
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
      loudness: 0.65,
      gap: 0.08,
      release: 0.03,
      play(voice) {
        const pitch = vary(0.12);
        const [from, to] = voice.isIn ? [380, 1050] : [900, 340];
        addTone(voice, { from: from * pitch, to: to * pitch, level: 0.7, attack: 0.006, decay: 0.095 });
      },
    },
  };

  function vary(amount) {
    return 1 + amount * (2 * random() - 1);
  }
  function addTone(voice, part) {
    const { from, to = from, decay } = part;
    const tone = voice.context.createOscillator();
    const { level, start, end } = createLevel(voice, part);
    tone.frequency.setValueAtTime(from, start);
    if (to != from) tone.frequency.exponentialRampToValueAtTime(to, start + decay);
    tone.connect(level).connect(voice.output);
    tone.start(start);
    tone.stop(end);
  }
  function addNoise(voice, part) {
    const { from, q = 1 } = part;
    const { context } = voice;
    if (!noise) {
      noise = new AudioBuffer({ length: 2 * sampleRate, sampleRate });
      noise.copyToChannel(Float32Array.from({ length: 2 * sampleRate }, () => vary(1) - 1), 0);
    }
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    const band = new BiquadFilterNode(context, { type: "bandpass", frequency: from, Q: q });
    const { level, start, end } = createLevel(voice, part);
    source.connect(band).connect(level).connect(voice.output);
    source.start(start, random());
    source.stop(end);
  }
  function createLevel({ context, time }, { level: loudest, attack = 0.0007, decay }) {
    const level = new GainNode(context, { gain: 0 });
    level.gain.setValueAtTime(0, time);
    level.gain.linearRampToValueAtTime(loudest, time + attack);
    level.gain.setTargetAtTime(0, time + attack, decay / 3);
    return { level, start: time, end: time + attack + 2.5 * decay };
  }
  function createPlayer(context) {
    const curve = Float32Array.from({ length: 1025 }, (_, i) => {
      const x = i / 512 - 1;
      const [level, soft] = [abs(x), 0.6];
      return level < soft ? x : sign(x) * (soft + 0.3 * tanh((level - soft) / 0.3));
    });
    const limiter = new WaveShaperNode(context, { curve });
    const volume = new GainNode(context);
    limiter.connect(volume).connect(context.destination);
    let [voice, lastTime, energy, rest] = [undefined, -1, 0, 0];

    function step(sound, amount, time) {
      const passed = time - lastTime;
      if (passed > 1.5) energy = rest = 0;
      energy = energy * exp(-passed / 0.25) + abs(amount);
      lastTime = time;
      const speed = energy / (energy + 2);
      if (rest * amount < 0) rest = 0;
      rest += amount;
      if (abs(rest) < 0.99 || (voice && abs(time - voice.time) < sound.gap)) return;
      rest = 0;
      voice?.output.gain.setTargetAtTime(0, time, sound.release);
      const gain = sound.loudness * (1 - 0.7 * speed) * vary(0.1);
      const output = new GainNode(context, { gain });
      output.connect(limiter);
      voice = { context, output, time, isIn: amount > 0 };
      sound.play(voice);
    }
    return { step, volume: volume.gain };
  }
  return { sounds, createPlayer };
})();
