<div align="center">

<a href="https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg"><img src="store/images/tile-marquee.png" width="840" alt="Zoom into any page. A cat holds a page, on which the cat holds a page, on which the cat holds a page."></a>

# SmoothZoom – Quick Page Zoom

A browser extension that zooms into any page, right where your cursor is.<br>
**Hold right click and spin the wheel.** Let go, and you're back.

**[Add it to Chrome](https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg)** &nbsp;·&nbsp; **[Try it without installing](https://zoom.k1k1.dev)**

</div>

It's like pinching on a phone, but with a mouse. The layout stays as it is: lines don't wrap again, menus stay in place, and text stays sharp.

How far can you go? This is one single page. The real extension zooms into it, frame by frame, until it finds the same page again:

<p align="center"><img src="store/images/zoom.webp" width="720" alt="Zooming into a page: through the window of a cabin, into a page that a cat holds, into the options of the extension, and back to the first page"></p>

## How to use it

| To | Do this |
| --- | --- |
| **Zoom** | Hold right click and spin the wheel. A normal right click still opens the menu. On Mac and Linux, hold <kbd>Option</kbd> or <kbd>Alt</kbd> instead. |
| **Look around** | Move the mouse. The view follows the cursor. |
| **Go back** | Let go. |
| **Freeze the view** | <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>F</kbd>, and once more to let it follow again. |

It doesn't work where Chrome allows no extensions: on its own pages, in its PDF viewer, and in the Chrome Web Store.

## Options

Click the icon of the extension to change them.

| Option | What it does |
| --- | --- |
| **RClick, Alt, Ctrl, Shift** | The key that you hold. Right click is the default only on Windows, because Mac and Linux open the menu as soon as you press it. Many touchpads send <kbd>Ctrl</kbd> with the wheel when you pinch, so with <kbd>Ctrl</kbd> you don't even need a mouse. |
| **Hold to zoom** | Turn it off to stay zoomed after you let go. Press the key again to go back. |
| **Always follow cursor** | Turn it off to keep the view where it is. |
| **Scroll while zoomed** | The wheel scrolls the page, sideways with <kbd>Shift</kbd>, and zooms only while you hold the key. |
| **Disable interactivity** | The page ignores the mouse while you are zoomed in. |
| **Use screenshot** | Zooms a picture of the page. Good for slow pages. |
| **Strength, Smoothness** | How far each step of the wheel goes, and how long it takes. |
| **Don't zoom out below 100%** | Zooming out stops at the original size of the page. The outline and the background can only be seen when zooming out, so their options are hidden then. |
| **Outline, Custom background** | Colors of the frame and of everything around the page, with opacity, blur, gray, round corners and glow. |
| **Disable on this site** | Turns the extension off where you don't need it. |

No ads, no account, no tracking. See the [privacy policy](store/privacy.md).

## Dev

```
npm install
npm run watch    # or "npm run build" to build it once
```

Then open `chrome://extensions` → Load unpacked → `dist/`.

### Structure

| Path | Content |
| --- | --- |
| `src/` | The Chrome extension (MV3). Every file keeps its path in `dist/`: `.ts` and `.scss` get compiled, everything else is copied. |
| `src/background/` | Service worker |
| `src/inject/` | Content scripts: the zoom itself, and the messenger for iframes |
| `src/popup/` | Popup. `src/index.html` has a copy of its markup. |
| `src/browser.ts` | Finds out which browser it is, for everything else |
| `src/warnings.ts` | Warnings in the popup and on the welcome page, about features of Opera that get in the way |
| `src/index.html`, `src/welcome/` | Welcome page, which is also the demo at zoom.k1k1.dev |
| `src/updated/2.0/` | Page that opens after updating to 2.0. A new version gets its own folder and a link in `src/index.html`, so the old pages stay available. |
| `src/img/browsers/` | Logos for the demo, scaled from the icons of the installed browsers. They belong to their owners, and SmoothZoom isn't affiliated with them. |
| `src/donate/` | Page behind "Donate" in the popup. All names, links and addresses are in `methods.ts`. |
| `dist/` | Build output, not in git |
| `scripts/build.mjs` | Build used by `npm run build` and `npm run watch` |
| `scripts/chrome.mjs` | Starts Chrome with the extension, for the tests and the store images |
| `tests/` | `npm test` starts and ends the zoom in every way. `npm run check [url...]` checks on real sites that nothing moves. Both need a build and the installed Chrome. `icon.html` shows the icon in all sizes, at rest and moving. Open it in a browser after a build. |
| `store/listing.md`, `store/privacy.md` | Texts for the Chrome Web Store |
| `store/images/` | Images for the Chrome Web Store and this readme. All of them are rendered. |
| `store/source/`, `store/render.mjs` | The page in these images, and the script that renders them |
| `feedback/` | Exported responses of the uninstall form, with the date in the name. Not in git, because they can contain email addresses. |

Cloudflare Pages deploys the demo from `master`. It needs the build command `npm run build` and the output directory `dist`.

### Store images

```
npm run build
npm run store
```

After changing a word in `store/source/`, this renders all images again (about 4 minutes, most of it for the animation). It starts the installed Chrome in the background with a temporary profile, loads `dist/`, and zooms with the real extension. Set `CHROME` to its path if it isn't found. The animation also needs [ffmpeg](https://ffmpeg.org). `node store/render.mjs --skip-animation` leaves it out, and takes about 30 seconds.

The five screenshots are one page, `store/source/page.html`. Each one is inside the red frame of the one before it. The `data-` attributes in it say where the next one is, and how much smaller.

### Release

1. Raise `version` in `src/manifest.json` and commit it.
2. Push a tag with the same version, e.g. `git tag v2.0 && git push origin tag v2.0`.
3. GitHub Actions builds it and creates a draft [release](https://github.com/ChrisRoss5/smoothzoom/releases) with the zip. Publish it, and upload the same zip to the Chrome Web Store.

### Removed code

The Firefox version: an old compiled MV2 copy in `firefox/`. To see it, run `git show 30fd399:firefox/` or check that commit out.

Unused code that was deleted in `1254243` ("Remove unused debugger and JavaScript blocking code."). To see it, run `git show 1254243`.

- **Finding fixed elements with `chrome.debugger`** (`getFixedElements()` and `findSelectors()` in `service-worker.ts`): read all stylesheets of a page, including cross-origin ones. Not needed since 2.0, which checks every element if a stylesheet can't be read. It required the `debugger` permission and showed the "started debugging this browser" bar.
- **"Disable JavaScript" option with `chrome.contentSettings`** (`toggleJavascript()` in `service-worker.ts`, `content-script.ts` and `popup.ts`): blocked JavaScript while zoomed. It was never shown in the popup, because the change only takes effect after a reload and applies to the whole website. It required `contentSettings` as an optional permission.
