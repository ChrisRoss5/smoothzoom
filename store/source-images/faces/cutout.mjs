// Cuts the redhead out of the photo in photos/ into cutouts/, with ffmpeg. For each pixel
// near the green background, it finds out how much of it is hair or skin: the colors in
// between are a mix of the background and of what is next to them. Skin is found by its
// color, and hair by how dark it is, because colors are too blurry in photos for single
// hairs. Her face stays as it is.
// Usage: node store/source-images/faces/cutout.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
mkdirSync("cutouts", { recursive: true });
const { min, max, hypot } = Math;
const height = 1300;
const filter = `crop=iw*0.76:ih:iw*0.2:0,scale=-2:${height}:flags=lanczos`;
const raw = execFileSync("ffmpeg", ["-v", "error", "-i", "photos/RBDvZAkpbWc.jpg", "-vf", filter, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1e8 });
const width = raw.length / 3 / height;
const count = width * height;
const getGreen = (r, g, b) => g - max(r, b);

// The background changes a bit across the photo, so it's blurred from where it's plain
const isPlain = new Float32Array(count);
for (let i = 0; i < count; i++) {
  const [r, g, b] = raw.subarray(i * 3, i * 3 + 3);
  isPlain[i] = getGreen(r, g, b) > 38 && g > 195 ? 1 : 0;
}
const isBackground = shrink(isPlain, 3);
const background = spread(isBackground, [20, 80, 300]);

/* Hair with some of the background: too green for hair and skin, and not yellow enough for
her top */
function isMixed([r, g, b]) {
  return r > 60 && r < 185 && g > max(r * 0.76, r - 18) && b < r * 0.65 && b > g * 0.42;
}
// How green it is, compared to the background: 0 for her, 1 for the background
const shares = new Float32Array(count);
const isHer = new Float32Array(count);
for (let i = 0; i < count; i++) {
  const color = raw.subarray(i * 3, i * 3 + 3);
  shares[i] = getGreen(...color) / getGreen(...getColor(background, i));
  isHer[i] = shares[i] < 0.03 && !isMixed(color) ? 1 : 0;
}
// Her own colors, from a bit further inside
const own = spread(shrink(isHer, 4), [5, 14, 40, 120]);
const distances = blur(isBackground, 45); // More than 0 close to the background

/* Her eyes are green too */
const isFace = (i) => {
  const [x, y] = [i % width, Math.floor(i / width)];
  return x > 548 && x < 958 && y > 200 && y < 700;
};

const limit = (value) => min(1, max(0, value));
const getLight = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
const output = Buffer.alloc(count * 4);
const skin = Buffer.alloc(count * 4);
const hairs = new Float32Array(count); // Where it's hair and not skin
for (let i = 0; i < count; i++) {
  const color = [...raw.subarray(i * 3, i * 3 + 3)];
  const isClose = isBackground[i] || distances[i] > 0 || (shares[i] > -0.2 && color[0] < 120) || (shares[i] > 0.03 && color[0] < 170) || isMixed(color);
  if (!isClose || (isFace(i) && !distances[i] && !isBackground[i])) {
    skin.set([...color, 255], i * 4);
    continue;
  }
  const back = getColor(background, i);
  const mine = getColor(own, i);
  // Skin and the background both have more blue, so everything in between without it is hair
  const isBetween = isMixed(color) || (shares[i] > -0.35 && color[2] < color[0] * 0.62 && mine[2] > mine[1] * 0.45);
  hairs[i] = isBetween ? 1 : limit((135 - getLight(mine)) / 30);
  skin.set(isBackground[i] ? [...mine, 0] : getSkin(color, back, mine, shares[i]), i * 4);
}
// A soft edge, slightly further inside, where nothing of the background is left
const edges = blur(Float32Array.from({ length: count }, (_, i) => skin[i * 4 + 3]), 2);
for (let i = 0; i < count; i++) {
  const pixel = [...skin.subarray(i * 4, i * 4 + 4)];
  if (hairs[i] < 1) pixel[3] = min(pixel[3], limit((edges[i] - 60) / 195) * 255);
  if (hairs[i]) {
    const hair = getHair([...raw.subarray(i * 3, i * 3 + 3)], getColor(background, i), getColor(own, i));
    const alpha = pixel[3] * (1 - hairs[i]) + hair[3] * hairs[i];
    const share = alpha ? (hair[3] * hairs[i]) / alpha : 1;
    for (let j = 0; j < 3; j++) pixel[j] = pixel[j] * (1 - share) + hair[j] * share;
    pixel[3] = alpha;
  }
  pixel.forEach((value, j) => (output[i * 4 + j] = min(255, max(0, value))));
}
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${width}x${height}`, "-i", "-", "cutouts/glance.png"], { input: output });
console.log(width, height);

function getSkin(color, back, mine, green) {
  const way = mine.map((value, j) => value - back[j]);
  const share = way.reduce((sum, value, j) => sum + value * (color[j] - back[j]), 0) / hypot(...way) ** 2;
  // Bright skin has no green in it, even if it's far from the average next to it
  let alpha = green < 0.03 ? max(share, 1 - max(0, green) * 4) : min(share, 1 - green * 0.8);
  alpha = limit((alpha - 0.08) / 0.84);
  const result = color.map((value, j) => {
    const unmixed = alpha > 0.02 ? min(255, max(0, (value - (1 - alpha) * back[j]) / alpha)) : mine[j];
    return unmixed * alpha + mine[j] * (1 - alpha);
  });
  result[1] = min(result[1], (result[0] * mine[1]) / max(1, mine[0]) + 6);
  return [...result.map((value) => min(255, max(0, value))), alpha * 255];
}
function getHair(color, back, mine) {
  const [r, g, b] = color;
  const light = getLight(color);
  const isYellow = r >= g && b < g * 0.35 && mine[2] < mine[1] * 0.35; // Her top
  // Loose hairs, far from the others or over her skin
  if (!mine[0] || getLight(mine) > 110) mine = [95, 48, 28];
  mine = mine.map((value) => value * max(1, 70 / mine[0]));
  mine[1] = min(mine[1], mine[0] * 0.52);
  mine[2] = min(mine[2], mine[0] * 0.34);
  const own = getLight(mine);
  // Her hair has half as much green as red. With more, some of it is the background.
  const sure = isYellow ? 1 : limit((0.74 - g / max(1, r)) / 0.12) * limit((2.1 - light / own) / 0.4);
  if (!isYellow) color[1] = min(g, r * 0.6 + 2);
  const dark = limit(((getLight(back) - light) / (getLight(back) - own) - 0.05) / 0.87);
  const scale = dark < 1 ? 1 : min(1, light / own);
  return [...color.map((value, j) => value * sure + mine[j] * scale * (1 - sure)), max(dark, sure) * 255];
}
function getColor(channels, i) {
  return channels.map((channel) => channel[i]);
}
/* Fills everything with the average color of the closest pixels in the mask */
function spread(mask, radiuses) {
  const channels = [0, 1, 2].map(() => new Float32Array(count));
  const isDone = new Uint8Array(count);
  for (const radius of radiuses) {
    const weights = blur(mask, radius);
    const sums = [0, 1, 2].map((j) => blur(mask.map((value, i) => value * raw[i * 3 + j]), radius));
    for (let i = 0; i < count; i++) {
      if (isDone[i] || weights[i] < 0.02) continue;
      isDone[i] = 1;
      channels.forEach((channel, j) => (channel[i] = sums[j][i] / weights[i]));
    }
  }
  return channels;
}
function shrink(mask, radius) {
  return blur(mask, radius).map((value) => (value > 0.999 ? 1 : 0));
}
/* The average of a square around each pixel */
function blur(values, radius) {
  let source = Float32Array.from(values);
  for (const [step, length, lines, lineStep] of [[1, width, height, width], [width, height, width, 1]]) {
    const result = new Float32Array(count);
    for (let line = 0; line < lines; line++) {
      const start = line * lineStep;
      let sum = 0;
      let size = 0;
      for (let k = -radius; k < length; k++) {
        if (k + radius < length) (sum += source[start + (k + radius) * step]), size++;
        if (k - radius - 1 >= 0) (sum -= source[start + (k - radius - 1) * step]), size--;
        if (k >= 0) result[start + k * step] = sum / size;
      }
    }
    source = result;
  }
  return source;
}
