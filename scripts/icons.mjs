// Renders the icon of the extension, src/img/icon-*.png and icon.svg, with the same
// code that animates it. Run it after changing the design in src/background/icon.ts.
// Usage: npm run build && node scripts/icons.mjs
// Then build again, and open tests/icon.html to see all of them.
import { writeFileSync } from "node:fs";
import { openChrome } from "./chrome.mjs";

const chrome = await openChrome();
try {
  const images = await chrome.worker.evaluate(`(async () => {
    const images = {};
    for (const [size, data] of Object.entries(toolbarIcon.drawStill())) {
      const canvas = new OffscreenCanvas(data.width, data.height);
      canvas.getContext("2d").putImageData(data, 0, 0);
      const blob = await canvas.convertToBlob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      images[size] = btoa(String.fromCharCode(...bytes));
    }
    return images;
  })()`);
  for (const [size, data] of Object.entries(images))
    writeFileSync(`src/img/icon-${size}.png`, Buffer.from(data, "base64"));
  writeFileSync("src/img/icon.svg", drawSVG(await chrome.worker.evaluate("toolbarIcon.design")));
} finally {
  await chrome.close();
}

/* The biggest one, without its border */
function drawSVG({ shapes, angles, tilt, color }) {
  const { ring, teeth, ringLines, arcs, arcLines } = shapes.at(-1);
  const { tooth, short, long } = angles;
  const [start, end] = short;
  const longArcs = [90, 270].map((middle) => [middle + long - 90, middle + 90 - long]);
  const shortArcs = [0, 180].flatMap((middle) => [
    [middle - end, middle - start],
    [middle + start, middle + end],
  ]);
  const allTeeth = [0, 90, 180, 270].map((middle) => [middle - tooth, middle + tooth]);
  const width = ([from, to]) => `stroke-width="${to - from}"`;
  const path = (edges, parts) =>
    `<path d="${parts.map((part) => arc(edges, part)).join("")}" ${width(edges)} />`;
  const size = arcs[1];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-size} ${-size} ${2 * size} ${2 * size}">
  <!-- Made by scripts/icons.mjs -->
  <g transform="rotate(${tilt})" fill="none" stroke="rgb(${color})">
    <circle r="${(ring[0] + ring[1]) / 2}" ${width(ring)} />
    ${path(teeth, allTeeth)}
    ${path(ringLines, allTeeth)}
    ${path(arcLines, longArcs)}
    ${path(arcs, [...longArcs, ...shortArcs])}
  </g>
</svg>
`.replace(/\r?\n/g, "\r\n");
}
function arc([from, to], angles) {
  const radius = (from + to) / 2;
  const [start, end] = angles.map((angle) => {
    const radians = (angle * Math.PI) / 180;
    return [Math.cos(radians), Math.sin(radians)].map((value) => +(radius * value).toFixed(2));
  });
  return `M${start}A${radius} ${radius} 0 0 1 ${end}`;
}
