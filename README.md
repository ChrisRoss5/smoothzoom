<div align="center">

<a href="https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg"><img src="store/images/tile-marquee.png" width="840" alt="Enhance. A tiny picture on a page, and the same picture zoomed: a man in a lake holds a huge fish. A woman looks at it, surprised."></a>

# SmoothZoom – Quick Page Zoom

<sub>Available since 2022</sub>

A browser extension that zooms into any page, right where your cursor is.<br>
**Hold right click and spin the wheel.** Let go, and you're back.

<table><tr>
<td align="center" width="96"><a href="https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg"><img src="src/img/browsers/edge.png" width="40" alt=""><br>Edge</a></td>
<td align="center" width="96"><a href="https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg"><img src="src/img/browsers/brave.png" width="40" alt=""><br>Brave</a></td>
<td align="center" width="96"><a href="https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg"><img src="src/img/browsers/chrome.png" width="40" alt=""><br>Chrome</a></td>
<td align="center" width="96"><a href="https://addons.mozilla.org/firefox/addon/smoothzoom-quick-page-zoom/"><img src="src/img/browsers/firefox.png" width="40" alt=""><br>Firefox</a></td>
<td align="center" width="96"><a href="https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg"><img src="src/img/browsers/opera.png" width="40" alt=""><br>Opera</a></td>
</tr></table>

[![Weekly users in Chrome](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fimg.shields.io%2Fchrome-web-store%2Fusers%2Fnlloamlgdioincflcopfgkbikjgaiihg.json&query=%24.message&suffix=%20weekly%20users&style=flat&logo=chromewebstore&logoColor=white&label=Chrome&color=brightgreen)](https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg) [![Rating in the Chrome Web Store](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fimg.shields.io%2Fchrome-web-store%2Frating%2Fnlloamlgdioincflcopfgkbikjgaiihg.json&query=%24.message&style=flat&logo=chromewebstore&logoColor=white&label=Rating&color=brightgreen)](https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg/reviews) [![Daily users in Firefox](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fimg.shields.io%2Famo%2Fusers%2Fsmoothzoom-quick-page-zoom.json&query=%24.message&suffix=%20daily%20users&style=flat&logo=firefoxbrowser&logoColor=white&label=Firefox&color=brightgreen)](https://addons.mozilla.org/firefox/addon/smoothzoom-quick-page-zoom/) [![Rating in Firefox's store](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fimg.shields.io%2Famo%2Frating%2Fsmoothzoom-quick-page-zoom.json&query=%24.message&style=flat&logo=firefoxbrowser&logoColor=white&label=Rating&color=brightgreen)](https://addons.mozilla.org/firefox/addon/smoothzoom-quick-page-zoom/reviews/)

### ▶ [Try it without installing](https://zoom.k1k1.dev)

[Report a bug](https://github.com/ChrisRoss5/smoothzoom/issues) &nbsp;·&nbsp; [Write a review](https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg/reviews) &nbsp;·&nbsp; [Donate](https://zoom.k1k1.dev/donate/)

</div>

It's like pinching on a phone, but with a mouse. The layout stays as it is: lines don't wrap again, menus stay in place, and text stays sharp.

How far can you go? This is one single page. The real extension zooms into it, frame by frame, until it finds the same page again:

<p align="center"><img src="store/readme/zoom.webp" width="720" alt="Zooming into a page: through the window of a cabin, into a page that a cat holds, into the options of the extension, and back to the first page"></p>

## How to use it

| To | Do this |
| --- | --- |
| **Zoom** | Hold right click and spin the wheel. A normal right click still opens the menu. On Mac and Linux, hold <kbd>Option</kbd> or <kbd>Alt</kbd> instead. |
| **Look around** | Move the mouse. The view follows the cursor. |
| **Go back** | Let go. |
| **Freeze the view** | <kbd>Alt</kbd> + <kbd>Q</kbd> (<kbd>Option</kbd> + <kbd>Q</kbd> on Mac), and once more to let it follow again. You can change it at `chrome://extensions/shortcuts`. In Firefox, open `about:addons`, click the gear, and choose "Manage Extension Shortcuts". |

## Options

Click the icon of the extension to change them. The texts are the same as behind the "?" in the popup, and *comments are in italics*. In the browser, the list is shorter and scrolls.

<p align="center"><img src="store/readme/popup.png" width="356" alt="The popup with all options, and a warning about Opera at the top"></p>

| Option | What it does |
| --- | --- |
| **RClick, Alt, Ctrl, Shift** | Choose a key, hold it, and use mousewheel to zoom. Default: Right Mouse Click (RClick)<br>*Right click is the default only on Windows. Mac and Linux open the menu as soon as you press it, so the default there is <kbd>Option</kbd> or <kbd>Alt</kbd>. Many touchpads send <kbd>Ctrl</kbd> with the wheel when you pinch, so with <kbd>Ctrl</kbd> you don't even need a mouse.* |
| **Hold to zoom** | When disabled, use the chosen key again to exit zoom. It can't work with "Scroll while zoomed". |
| **Always follow cursor** | Allows a viewport to always follow the mouse cursor while in zoom. Shortcut: Alt+Q.<br>*When disabled, the view stays where it is.* |
| **Scroll while zoomed** | The wheel scrolls (sideways with Shift), and zooms while the chosen key is pressed. If it's Shift, Alt zooms further.<br>*It also stays zoomed after you let go. Press the key again to go back.* |
| **Disable interactivity** | Disables website interactivity (CSS pointer-events) while in zoom. Always on while a screenshot covers the page.<br>*Nothing on the page reacts to the mouse then, so you can't click a link by accident.* |
| **Use screenshot** | Takes a screenshot of the page right before zooming, and zooms into that.<br>*Helps the most if a website is slow. It gets blurry sooner, and videos stand still. When you scroll while zoomed, the real page replaces it.* |
| **Only on start** | The real page replaces the screenshot once the zoom stands still, so text gets sharp.<br>*Belongs to "Use screenshot". The picture is only there for a quick and smooth start. When you start by zooming out, the page is used right away.* |
| **Strength** | How much each step of the wheel zooms in. Below 100%, the steps are 10 times smaller. |
| **Smoothness** | How long each step takes. At 0ms, it jumps right away, which helps if a website is slow. |
| **On exit** | How long it takes to go back when you exit the zoom. Follows Smoothness until you change it.<br>*Move it back to the same value, and it follows again.* |
| **Don't zoom out below 100%** | Zooming out stops at the original size of the page.<br>*Outline and Custom background are hidden then, because they can only be seen when zooming out.* |
| **Outline** | Outlines the original viewport when zooming out.<br>*Click the color to change it.* |
| **Custom background** | Fills everything outside the original viewport when zooming out.<br>*Click the color to change it.* |
| **Opacity, Blur, Gray, Corners, Glow** | Blur and gray need opacity below 100%. Glow uses the outline color. If zooming out is slow, turn off blur.<br>*They belong to Custom background.* |
| **Animate the icon** | The icon in the toolbar turns and changes its colors while zoomed, which uses some CPU. |
| **Play sounds** | A sound for each step of the wheel, and one when the zoom ends.<br>*There are 6 to pick from. The deeper you zoom, the higher they get.* |
| **Volume, Your own sound** | Your own sound can be up to 10 seconds long. It stays on this computer.<br>*It replaces the 6 sounds until you remove it.* |
| **Disable on this site** | Turns SmoothZoom off for the current website.<br>*The popup then says "Off on this site".* |
| **Reset all** | Click again to reset<br>*Brings back the default settings. It asks because it also clears the list of disabled sites and your own sound. The language stays.* |

The popup and all other pages of SmoothZoom are light or dark like your system, until you click the moon or the sun at the end of the options. They speak 13 languages: English, German, Spanish, French, Croatian, Italian, Polish, Portuguese (Brazil), Turkish, Russian, Japanese, Korean and Chinese. After installing, it's the one of your browser. The button with the flag changes it.

## Warnings and limits

What the popup can say, and what it means:

| Warning | What it means |
| --- | --- |
| **SmoothZoom can't run on this page. Try another one.** | Browsers allow no extensions on their own pages (like the settings or a new tab), in their PDF viewers, and in their stores. Firefox also blocks them on some sites of Mozilla. |
| **Opera blocks search pages, for example Google. Allow access to search page results** | Only in Opera. The button opens the settings of SmoothZoom, where you can turn on "Allow access to search page results". |
| **Opera's own mouse gestures use right click too. Read about them or turn them off** | Only in Opera. While you look around, they can go back or close the tab. Turn them off, or pick another key. If they don't bother you, click "Hide forever". |
| **This file has 25 MB. Choose one up to 10 MB.** | Your own sound is too big. |
| **This sound is 1:30 long. Choose one up to 10 seconds.** | Your own sound is too long. Cut it first. |
| **This file is silent. Choose another one.** | There's nothing to hear in it. |
| **The browser can't play this file. Try an MP3 or a WAV file.** | Not every browser knows every type of sound. |

What browsers don't allow, or do in their own way:

| Limit | What happens |
| --- | --- |
| **Fixed backgrounds** | Pictures with `background-attachment: fixed` can move or disappear while you are zoomed in on a scrolled page. |
| **Embedded PDFs and protected frames** | The zoom can't start while the cursor is over them. Turn on "Disable interactivity", start next to them, and move the cursor over them. |
| **Blurry text** | Google Docs, Sheets and other apps that draw their own text get blurry, because they draw it for the original size. |

No ads, no account, no tracking. See the [privacy policy](store/privacy.md).

## Dev

<details>
<summary><b>Setup, structure, tests, store images and releases</b></summary>

```
npm install
npm run watch    # or "npm run build" to build it once
```

Then open `chrome://extensions` → Load unpacked → `dist/`.

In Firefox, open `about:debugging#/runtime/this-firefox` → Load Temporary Add-on → `dist-firefox/manifest.json`. It stays until Firefox gets closed.

### Structure

| Path | Content |
| --- | --- |
| `src/` | The extension (MV3). Every file keeps its path in `dist/`: `.ts` and `.scss` get compiled, everything else is copied. |
| `src-firefox/` | Files that replace the ones with the same name in Firefox |
| `src/background/` | Service worker, the moving icon in the toolbar, and the hidden page that plays the sounds. Websites could only play them after a click, and Firefox doesn't need the page. |
| `src/inject/` | Content scripts: the zoom itself, and the messenger for iframes |
| `src/sounds/` | The sounds, which are calculated and not recorded, and the import of own files |
| `src/popup/` | Popup. `src/index.html` has a copy of its markup, and this readme has its texts, which `npm test` checks. |
| `src/theme.ts`, `src/_theme.scss` | The light and the dark theme of all pages |
| `src/share.ts` | The link, the message and the ways to share, for the popup and the page about 2.0 |
| `src/languages/` | The texts of all pages, and the menu that changes the language. English is in the pages themselves, and the build collects it into `en/`. How to translate is in its `README.md`. |
| `src/storage.ts` | Replaces `chrome.storage` at zoom.k1k1.dev, where there's no extension |
| `src/browser.ts` | Finds out which browser it is, for everything else |
| `src/warnings.ts` | Warnings in the popup and on the welcome page, about features of Opera that get in the way |
| `src/index.html`, `src/welcome/` | Welcome page, which is also the demo at zoom.k1k1.dev |
| `src/updated/2.0/`, `src/updated/2.1/` | What's new in each version. The first one opens after updating from before 2.0, the other one only from its link. A new version gets its own folder and a line in `versions.ts`, so the old pages stay available. The link in the popup goes to the newest one. |
| `src/updated/versions.ts` | All versions with such a page, for the menu next to their logo, and when they came to the Chrome Web Store. The pages show the date behind the version, in the elements with `data-dated`. |
| `src/img/browsers/` | Logos for the demo, scaled from the icons of the installed browsers. They belong to their owners, and SmoothZoom isn't affiliated with them. |
| `src/img/share.jpg` | What messengers show for the link to the demo. `npm run store` renders it. |
| `src/donate/` | Page behind "Donate" in the popup. All names, links and addresses are in `methods.ts`. |
| `dist/`, `dist-firefox/` | Build output for Chrome and Firefox, not in git |
| `scripts/build.mjs` | Build used by `npm run build` and `npm run watch`. It joins the scripts of the popup and puts the cat and the logo into its page, so that it opens faster. |
| `scripts/build-firefox.mjs` | Makes `dist-firefox/` out of `dist/`: another manifest, and a few texts. It fails if one of these texts was changed in `src/`. |
| `scripts/languages.mjs` | Collects the English texts and puts all languages into `dist/`, used by the build |
| `scripts/icons.mjs` | Renders the icon files in `src/img/` with the code in `src/background/icon.ts`. Only needed after changing its design. |
| `scripts/chrome.mjs`, `scripts/firefox.mjs` | Start a browser with the extension, for the tests and the store images |
| `tests/` | `npm test` starts and ends the zoom in every way, measures the sounds, and tries all options of the popup. It also checks that no language has a missing text, or one that doesn't fit into the popup. `npm run check [url...]` checks on real sites that nothing moves. Both need a build and the installed Chrome. `npm run test:firefox` and `npm run check:firefox` do the same in Firefox. `sounds.html` plays the sounds at different speeds. `icon.html` shows the icon in all sizes, at rest and moving. `more-options.html` shows the popup, and other ways to fit all options into it. `logos/index.html` compares the current logo with the next one and all other designs, in a copy of the popup. After a change in `popup.html`, run `node tests/popup.mjs --update` to copy the markup there. Open them in a browser after a build. |
| `store/listing.md`, `store/privacy.md` | Texts for the Chrome Web Store and for Firefox's store |
| `store/images/` | Images for both stores. The marquee is also at the top of this readme. `node store/render-images.mjs` renders the screenshots from `store/source-images/`, and `node store/source-images/faces/render.mjs` the tiles. The woman in the tiles is a photo from Unsplash, and all other people are from an AI, see `store/source-images/photos/photos.md`. |
| `store/preview/` | `index.html` shows these images in every place of the Chrome Web Store, in light and dark, and next to the other colors and fonts we tried. |
| `store/readme/` | The other images of this readme. They are rendered too. |
| `store/source-readme/`, `store/render-readme.mjs` | The page in the animation, and the script that renders it, the picture of the popup and `src/img/share.jpg` |
| `feedback/` | Exported responses of the uninstall form, with the date in the name. Not in git, because they can contain email addresses. |

Cloudflare Pages deploys the demo from `master`. It needs the build command `npm run build` and the output directory `dist`.

### Store images

```
npm run build
node store/render-images.mjs    # the images for the stores
npm run store                   # the images of this readme, and of the link to the demo
```

After changing a word in `store/source-images/`, the first script renders the images for the stores again. After a change in `store/source-readme/`, the second one does it for the readme (about 4 minutes, most of it for the animation). Both start the installed Chrome in the background with a temporary profile, load `dist/`, and zoom with the real extension. Set `CHROME` to its path if it isn't found. The animation also needs [ffmpeg](https://ffmpeg.org). `node store/render-readme.mjs --skip-animation` leaves it out.

The animation is one page, `store/source-readme/page.html`. Each scene is inside the red frame of the one before it. The `data-` attributes in it say where the next one is, and how much smaller.

### Firefox

It's the same code, which checks for features where Firefox differs. The oldest supported version is 148, because of `location.ancestorOrigins`. The ID in the manifest has to stay the same, or it wouldn't be an update of the [add-on](https://addons.mozilla.org/firefox/addon/smoothzoom-quick-page-zoom/) anymore.

`npm run lint:firefox` runs [Mozilla's checker](https://github.com/mozilla/web-ext) on `dist-firefox/`. Its warning about `innerHTML` is fine, because only our own QR codes go in there.

On Windows, the tests use a copy of the installed Firefox in the temporary folder, since starting the real one could install an update. Set `FIREFOX` to its path if it isn't found.

### Release

1. Raise `version` in `src/manifest.json` and commit it.
2. Push a tag with the same version, e.g. `git tag v2.1 && git push origin tag v2.1`.
3. GitHub Actions builds it and creates a draft [release](https://github.com/ChrisRoss5/smoothzoom/releases) with a zip for each browser. Publish it, and upload `smoothzoom-v2.1.zip` to the Chrome Web Store and to [Edge's store](https://partner.microsoft.com/dashboard/microsoftedge/overview).
4. Upload `smoothzoom-v2.1-firefox.zip` to [Firefox's store](https://addons.mozilla.org/developers/addon/smoothzoom-quick-page-zoom/versions/submit/). Mozilla also [requires the source code](https://extensionworkshop.com/documentation/publish/source-code-submission/), because TypeScript and Sass get compiled: answer "Yes" there, and upload "Source code (zip)" of the same release.
5. Once it's in the Chrome Web Store, add the date of that day to `src/updated/versions.ts` and push it. The website shows it right away, and the extension from its next version on.

The reviewers build it again and compare the files. The note for them is in `store/listing.md`.

### Removed code

The old Firefox version, which was in the store up to 1.1.1: a compiled MV2 copy in `firefox/`. To see it, run `git show 30fd399:firefox/` or check that commit out.

Unused code that was deleted in `1254243` ("Remove unused debugger and JavaScript blocking code."). To see it, run `git show 1254243`.

- **Finding fixed elements with `chrome.debugger`** (`getFixedElements()` and `findSelectors()` in `service-worker.ts`): read all stylesheets of a page, including cross-origin ones. Not needed since 2.0, which checks every element if a stylesheet can't be read. It required the `debugger` permission and showed the "started debugging this browser" bar.
- **"Disable JavaScript" option with `chrome.contentSettings`** (`toggleJavascript()` in `service-worker.ts`, `content-script.ts` and `popup.ts`): blocked JavaScript while zoomed. It was never shown in the popup, because the change only takes effect after a reload and applies to the whole website. It required `contentSettings` as an optional permission.

</details>

---

<div align="center">

Something doesn't work, or you have an idea? Tell me.

[Report a bug](https://github.com/ChrisRoss5/smoothzoom/issues) &nbsp;·&nbsp; [Write a review](https://chromewebstore.google.com/detail/nlloamlgdioincflcopfgkbikjgaiihg/reviews) &nbsp;·&nbsp; [Donate](https://zoom.k1k1.dev/donate/)

</div>
