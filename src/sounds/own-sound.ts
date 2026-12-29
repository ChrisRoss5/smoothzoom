/* Turns an audio file into a sound that fits next to the others. Only the popup needs
it, because the result is saved. All errors are shown to the user. */
const ownSoundFile = (() => {
  const { abs, ceil, floor, max, min, sqrt } = Math;
  const { sampleRate } = zoomSounds;
  const maxSize = 10; // MB
  const maxLength = 10; // Seconds

  /* Returns 16 bit samples of one channel as text, about 130 KB per second. The
  extension can save 10 MB. */
  async function read(file: File) {
    const size = file.size / 1e6;
    if (size > maxSize)
      throw new Error(
        getText("tooBig", "This file has {size} MB. Choose one up to {max} MB.", {
          size: ceil(size),
          max: maxSize,
        })
      );
    // Reading a whole song would take a lot of memory
    checkLength(await getLength(file));
    const buffer = await decode(file);
    checkLength(buffer.duration);
    const samples = trim(mix(buffer));
    if (!samples.length) throw new Error(getText("silent", "This file is silent. Choose another one."));
    polish(samples);
    return encode(samples);
  }
  function checkLength(seconds: number) {
    if (seconds <= maxLength) return;
    // The browser knows the word in all languages, e.g. "15 seconds"
    const options = { style: "unit", unit: "second", unitDisplay: "long" };
    const { lang } = document.documentElement;
    const text = `${floor(seconds / 60)}:${String(floor(seconds % 60)).padStart(2, "0")}`;
    const length = seconds < 60 ? ceil(seconds).toLocaleString(lang, options) : text;
    const max = maxLength.toLocaleString(lang, options);
    throw new Error(
      getText("tooLong", "This sound is {length} long. Choose one up to {max}.", { length, max })
    );
  }
  /* Only reads the start of the file. Some files don't tell their length there. */
  async function getLength(file: File) {
    const audio = new Audio(URL.createObjectURL(file));
    const { duration } = await new Promise<{ duration: number }>((resolve) => {
      audio.onloadedmetadata = () => resolve(audio);
      audio.onerror = () => resolve({ duration: 0 });
    });
    URL.revokeObjectURL(audio.src);
    return isFinite(duration) ? duration : 0;
  }
  async function decode(file: File) {
    try {
      const context = new OfflineAudioContext(1, 1, sampleRate);
      return await context.decodeAudioData(await file.arrayBuffer());
    } catch {
      throw new Error(
        getText("cantPlay", "The browser can't play this file. Try an MP3 or a WAV file.")
      );
    }
  }
  function mix(buffer: AudioBuffer) {
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
      buffer.getChannelData(i)
    );
    return channels[0].map((_, i) => {
      let sum = 0;
      for (const samples of channels) sum += samples[i];
      return sum / channels.length;
    });
  }
  /* Silence at the start would be a delay */
  function trim(samples: Float32Array) {
    const isLoud = (sample: number) => abs(sample) > 0.004;
    let end = samples.length;
    while (end && !isLoud(samples[end - 1])) end--;
    return samples.slice(max(0, samples.findIndex(isLoud)), end);
  }
  /* About as loud as the other sounds, and without clicks at its edges */
  function polish(samples: Float32Array) {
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
  function encode(samples: Float32Array) {
    const numbers = Int16Array.from(samples, (sample) => sample * 32767);
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      // After "data:...;base64,"
      reader.onload = () => resolve((reader.result as string).split(",")[1]);
      reader.readAsDataURL(new Blob([numbers]));
    });
  }
  return { read };
})();
