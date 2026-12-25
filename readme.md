# SmoothZoom – Quick Page Zoom

A browser extension that enables zooming into content (mouse pinch-to-zoom). Try now without installation: zoom.k1k1.dev. Deployed on Cloudflare Pages.

###### Zoom anywhere, on any page, without changing the page layout!

The smoothest page zoom on the internet - highly customizable with many features.

Simply position the cursor and use the mouse wheel to zoom in/out at the desired location. You can compare this extension to pinch-to-zoom functionality on touch screens, or the Windows Magnifier.

Many touchpads support pinch-to-zoom in a way that they trigger the built-in page zoom. You can intercept this action if you change the zoom activation key from "RClick" to "Ctrl". This way, you don't need a mouse wheel to use Smooth Zoom!

**Install:**
[Chrome Web Store](https://chrome.google.com/webstore/detail/nlloamlgdioincflcopfgkbikjgaiihg) ·
[Demo without install](https://zoom.k1k1.dev)

## Dev

TypeScript + SCSS compile into `dist/` (Chrome MV3). `firefox/` is a separate MV2 pack.

```
npm install
npm run multi-watch    # tsc -w | sass -w --no-source-map src:dist
```

- Chrome: `chrome://extensions` → Load unpacked → `dist/`
- Firefox: `web-ext run` from `firefox/`

```
npm install --global web-ext
cd firefox
web-ext run
```

### Removed code

Unused code that was deleted in `1254243` ("Remove unused debugger and JavaScript blocking code."). To see it, run `git show 1254243`.

- **Finding fixed elements with `chrome.debugger`** (`getFixedElements()` and `findSelectors()` in `service-worker.ts`): read all stylesheets of a page, including cross-origin ones. Not needed since 1.3, which checks every element if a stylesheet can't be read. It required the `debugger` permission and showed the "started debugging this browser" bar.
- **"Disable JavaScript" option with `chrome.contentSettings`** (`toggleJavascript()` in `service-worker.ts`, `content-script.ts` and `popup.ts`): blocked JavaScript while zoomed. It was never shown in the popup, because the change only takes effect after a reload and applies to the whole website. It required `contentSettings` as an optional permission.
