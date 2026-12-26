// Renders the icons of the toolbar, src/img/toolbar-*.png, with the same code that
// animates them. Run it after changing the drawing in src/background/icon.ts.
// Usage: npm run build && node scripts/icons.mjs
import { writeFileSync } from "node:fs";
import { openChrome } from "./chrome.mjs";

const chrome = await openChrome();
try {
  const images = await chrome.worker.evaluate(`(async () => {
    const images = {};
    for (const [size, data] of Object.entries(toolbarIcon.drawNormal())) {
      const canvas = new OffscreenCanvas(data.width, data.height);
      canvas.getContext("2d").putImageData(data, 0, 0);
      const blob = await canvas.convertToBlob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      images[size] = btoa(String.fromCharCode(...bytes));
    }
    return images;
  })()`);
  for (const [size, data] of Object.entries(images))
    writeFileSync(`src/img/toolbar-${size}.png`, Buffer.from(data, "base64"));
} finally {
  await chrome.close();
}
