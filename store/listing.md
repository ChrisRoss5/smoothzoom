# Chrome Web Store listing

The texts for the [developer dashboard](https://chrome.google.com/webstore/devconsole), ready to copy. What's different in the stores of Edge and Firefox is at the end. The images are in `images/`, and `node store/render-images.mjs` (screenshots) and `node store/source-images/faces/render.mjs` (tiles) render them again.

The store shows visitors the texts in their language. Titles and summaries are in `src/_locales/`, and come with the zip. The translated descriptions are in `descriptions/chrome/`, `descriptions/edge/` and `descriptions/firefox/`, one file per language to paste. If the English description changes, they need the same change.

## Title

It comes from `name` in `src/_locales/en/messages.json`. At most 75 characters, but Mozilla's limit is lower, so stay below 45.

**SmoothZoom – Quick Page Zoom** (28, no change)

People already search for it by this name, and it says what it does.

Alternatives:

- **SmoothZoom: Zoom into Any Page** (30) - matches the first screenshot, but "page zoom" is what people type.
- **SmoothZoom - Page Zoom with the Mouse Wheel** (43) - says how, but it gets cut off in narrow places.

## Summary

It comes from `description` in `src/_locales/en/messages.json`. At most 132 characters. It's shown in search results, and right above the description.

**Hold right click and spin the wheel to zoom into any page. Like pinching on a phone, and the layout stays as it is.** (115)

It says what to do and what happens, so nobody has to open the page to understand it.

Alternatives:

- **Pinch-to-zoom for your mouse: hold right click, spin the wheel, and any page comes closer. Its layout doesn't change.** (117) - starts with the words that most people know, but reads slower.
- **Pinch-to-zoom convenience, now on your desktop.** (47) - the one up to 1.2. Short, but doesn't tell how it works.

## Description

Plain text. Only the first lines are visible at first, right under the summary, so it doesn't repeat it.

```text
SmoothZoom is a browser extension that zooms into any page, right where your cursor is. Hold right click, spin the wheel, and look around. Let go, and you're back where you were.

Try it without installing: https://zoom.k1k1.dev

Nothing jumps around. Lines don't wrap again, menus stay in place, and text stays sharp. A normal right click still opens the menu. On Mac and Linux, hold Option or Alt instead.

GOOD FOR
• Reading small text, like with a magnifier that covers the whole page
• Small print, charts, maps and pictures
• Videos, also in fullscreen
• Showing details while you teach or share your screen
• Checking every pixel of a page that you build

MAKE IT YOURS
• Pick the key: right click, Alt, Ctrl or Shift. With Ctrl, it also works with pinching on many touchpads.
• Stay close after you let go, and scroll on.
• Freeze the view with Alt+Q (Option+Q on Mac). Press it again, and it follows your cursor.
• Set how far each step of the wheel goes, and how smooth it is.
• Choose the colors of the outline and the background, with blur, round corners and glow.
• Stop zooming out at the original size of the page.
• Let it tick, knock or bubble while you zoom, or use your own sound.
• Light or dark like your system, and in 13 languages.
• Turn it off on the sites where you don't need it.

NO ADS, NO ACCOUNT, NO TRACKING
SmoothZoom doesn't collect anything and makes no network requests. Your settings are saved in Chrome's own storage, and Chrome syncs them if you use its sync. Your own sound never leaves your computer. If you remove SmoothZoom, an optional feedback form opens, with the versions of SmoothZoom, your system and your browser filled in.

WHY IT ASKS FOR ACCESS TO ALL SITES
Because it works on all of them. It has to change how a page is shown, and it can't know in advance where you will need it.

WHERE IT DOESN'T WORK
Chrome doesn't let extensions run on its own pages, in its PDF viewer and here in the Web Store. So try it in any other tab.

Code, questions and ideas: https://github.com/ChrisRoss5/smoothzoom
```

## Images

| Field | File | Size |
| --- | --- | --- |
| Screenshots, in this order | `images/screenshot-1.png` to `screenshot-5.png` | 1280 x 800 |
| Small promo tile | `images/tile-small.png` | 440 x 280 |
| Marquee promo tile | `images/tile-marquee.png` | 1400 x 560 |
| Icon | `src/img/icon-128.png`, comes with the zip | 128 x 128 |

## Other fields

| Field | Value |
| --- | --- |
| Category | Accessibility (no change) |
| Language | English is the default. The other 12 can be picked once the zip is uploaded, for their descriptions. Without own screenshots, they get the English ones. |
| Official URL | None, or `zoom.k1k1.dev` if it's verified in Google Search Console |
| Homepage URL | https://zoom.k1k1.dev |
| Support URL | https://github.com/ChrisRoss5/smoothzoom/issues |
| Mature content | No |

## Privacy tab

**Single purpose**

```text
SmoothZoom zooms into the page that you are looking at, toward the cursor, while you hold a key and turn the mouse wheel. All of its options only change how this zoom works and looks.
```

**Permission justification: storage**

```text
Saves the user's settings from the popup (e.g. the activation key, strength and colors), the list of sites where the user turned the extension off, a sound file if the user chooses an own one for the zoom, and the light or dark theme and the language of the extension's own pages. The sound, the theme and the language stay on the computer. In Opera, it also remembers whether the browser blocks search pages, to show a warning in the popup, and whether the user hid the warning about its mouse gestures. Until the browser closes, it also keeps the IDs of zoomed tabs, to bring back their normal icon. The popup remembers how far its options are scrolled. Nothing else is stored.
```

**Permission justification: scripting**

```text
Right after the installation or an update, it starts the extension in tabs that are already open, so that the user doesn't have to refresh them. When the popup opens, it checks whether the extension can run on the current page, to show a message if it can't. In Opera, a page of the extension also checks whether the browser blocks search pages. Only code from the package is injected.
```

**Permission justification: offscreen**

```text
Plays the sounds of the optional setting "Play sounds", one for each step of the mouse wheel while zooming, and one when the zoom ends. Websites can only play audio after a click, and the service worker can't play any, so an offscreen document with the reason AUDIO_PLAYBACK does it. It's only created while the setting is on, and Chrome closes it after 30 seconds without a sound. It has no other purpose.
```

**Permission justification: host permissions (<all_urls>)**

```text
Users can zoom into any page, so the content script has to run on every page: it listens to the activation key and the mouse wheel, and applies a CSS transform to the page. The optional setting "Use screenshot" also needs this access to capture the visible tab, which is shown while zoomed in and removed afterwards. The popup needs it to read the address of the open tab, for the option "Disable on this site". No page content is stored or sent anywhere.
```

**Are you using remote code?** No.

**Data usage:** check nothing in the list of collected data, and check all three certifications (not sold, not used for something unrelated, not used for creditworthiness).

**Privacy policy URL**

```text
https://github.com/ChrisRoss5/smoothzoom/blob/master/store/privacy.md
```

# Microsoft Edge

For [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview). It gets the same zip as Chrome. The title and the summary come from the zip. [Microsoft's rules](https://learn.microsoft.com/en-us/legal/microsoft-edge/extensions/developer-policies) don't allow other browsers in the listing, so nothing here names them.

**Description:** `descriptions/edge/`, also in English. It's the one for Chrome with "Edge" and "the store" instead.

| Field | Value |
| --- | --- |
| Visibility, markets | Public, all |
| Category | Accessibility |
| Website | https://zoom.k1k1.dev |
| Support contact | https://github.com/ChrisRoss5/smoothzoom/issues |
| Mature content | No |
| Logo | `images/logo-300.png`, then "Duplicate" for all languages |
| Tiles and screenshots | The same as in Chrome, then "Duplicate" |
| Search terms | zoom, page zoom, magnifier, mouse wheel, accessibility, low vision, screen share |
| Remote code, privacy policy | The same as in Chrome |
| Data usage | Check nothing in the list of collected data, and check the certifications |

**Single purpose, scripting, host permissions:** the same as in Chrome, but without the sentence about Opera in "scripting".

**Permission justification: storage**

```text
Saves the user's settings from the popup (e.g. the activation key, strength and colors), the list of sites where the user turned the extension off, a sound file if the user chooses an own one for the zoom, and the light or dark theme and the language of the extension's own pages. The sound, the theme and the language stay on the computer. Until the browser closes, it also keeps the IDs of zoomed tabs, to bring back their normal icon. The popup remembers how far its options are scrolled. Nothing else is stored in Edge.
```

**Permission justification: offscreen:** the same as in Chrome, with "the browser closes it" instead of "Chrome closes it".

**Notes for certification**

```text
To try it: open any website, hold right click and spin the mouse wheel. On Mac and Linux, hold Option or Alt instead. No account is needed. The extension makes no network requests.
```

# Firefox

For the [developer hub](https://addons.mozilla.org/developers/addon/smoothzoom-quick-page-zoom/edit) of addons.mozilla.org. The title, the summary, the images, the homepage and the support URL are the same as above. Mozilla doesn't take the translated titles and summaries from the zip: paste them for each language from `src/_locales/`.

**Description:** the same, with these two parts instead.

```text
NO ADS, NO ACCOUNT, NO TRACKING
SmoothZoom doesn't collect anything and makes no network requests. Your settings are saved in Firefox's own storage, and Firefox syncs them if you use its sync for add-ons. Your own sound never leaves your computer. If you remove SmoothZoom, an optional feedback form opens. Nothing is filled in.
```

```text
WHERE IT DOESN'T WORK
Firefox doesn't let add-ons run on its own pages, in its PDF viewer and on some sites of Mozilla, like this one. So try it in any other tab.
```

| Field | Value |
| --- | --- |
| Privacy policy | The text of `privacy.md`, with bold text instead of headings, under "Manage Authors & License" |
| Data collection | None. It comes from `data_collection_permissions` in the manifest, which `scripts/build-firefox.mjs` adds. |
| Icon | `src/img/icon-128.png`. Check it after the upload, because Mozilla can keep the old one. |
| Works on | Only Firefox for desktop. It needs a mouse. |
| Do you need to submit source code? | Yes, see "Release" in the README |

**Notes to reviewer**

```text
The source code is the repository https://github.com/ChrisRoss5/smoothzoom at the tag of this version. TypeScript and Sass get compiled, and the scripts of the popup are joined into popup/all.js. Nothing is minified or obfuscated, and there are no libraries. No code is loaded from the internet, and the add-on makes no network requests.

To build it on any system, with Node 24 and the npm that comes with it (package-lock.json has the exact versions of TypeScript, 4.6.2, and Sass, 1.62.1):
npm ci
npm run build
The result is in dist-firefox/.

Permissions:
- storage: saves the settings, the sites where the user turned the add-on off, and an own sound file if the user chooses one, the theme and the language.
- scripting: when the popup opens, it checks if the add-on can run on the current page, to show a message if it can't.
- <all_urls>: users can zoom into any page. It also allows the optional setting "Use screenshot", which zooms a picture of the tab, and "Disable on this site", which needs the address of the tab.

The linter shows one warning about innerHTML, in donate/qr.js. Only our own QR codes go in there.

To try it: hold right click on any page and spin the mouse wheel. On Mac and Linux, hold Option or Alt instead.
```
