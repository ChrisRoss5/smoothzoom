# SmoothZoom

Lessons that aren't obvious from the code. Setup, structure and releases are in `README.md`.

## Before you change something

- The user's own Chrome loads `dist/` from this folder, and Firefox gets `dist-firefox/`, which the build makes out of it. What's different in Firefox belongs into `scripts/build-firefox.mjs` or `src-firefox/`. Rebuild after each change, and never leave it broken. Agents work in their own worktree.
- `src/index.html` has a copy of the popup's markup: change both. `node tests/popup.mjs --update` copies it into `tests/more-options.html`. The readme has the texts of the options and warnings too. `src/index.html` is also the demo at zoom.k1k1.dev, where most `chrome.*` APIs don't exist.
- Texts have a key: `data-text` in HTML, `getText()` in code. If you change one, change it in all of `src/languages/` too. Other languages are longer, and `npm test` checks if they fit into the popup.
- All browsers cut off popups above 600px. Ours has 455px, and 597px with all three warnings of Opera. The options scroll, so more of them don't make it higher, but another warning would make the list shorter.
- No new permissions that users would notice: no warning or question when they install, update or use it, in any of the browsers. Prove it before you add one. No network requests or remote files. If the handling of data changes, update `store/privacy.md` and the privacy part of `store/listing.md`.
- After a visible change in the popup, the store images need `npm run store`.
- A new version gets its own folder in `src/updated/` and a line in `src/updated/versions.ts`. The link `#changelog` in the popup goes to the newest one.
- `feedback/` is private: never commit it, and never copy personal details from it. It's the best source for what to fix next.

## The zoom

- Nothing may move by itself when the zoom starts or ends. Most bugs were fixed elements, scrollbars, and the end of the page.
- Try each change in hold mode and with "Scroll while zoomed", on a scrolled page, and over iframes, dialogs and fullscreen videos.
- Inherited CSS variables or new rules on `<html>` recalculate the style of the whole page, up to a second on large ones. See the comments near `outlineSheet`.
- Wheel events differ a lot. Touchpads send many small steps, which must not count as full ones. On Mac, Shift turns the wheel into `deltaX`.
- Only Windows opens the context menu when the right button is released. Mac and Linux open it on press, before the wheel can move.
- Google Docs and other canvas apps get blurry. An extension can't fix that.

## Testing

- `npm test` tries all ways to start and end the zoom, the sounds, and the options of the popup. `npm run check [url...]` checks real sites for elements that move. Run both after changes in `src/inject/`, and build first. Both also exist for Firefox (`test:firefox`, `check:firefox`), one at a time.
- Look at screenshots too. An element can be in the right place and still look wrong.
- Show that a bug happens without the fix before you call it fixed.
- Only use headless browsers with a temporary profile. `scripts/chrome.mjs` and `scripts/firefox.mjs` start them. Never start the installed Firefox, or it changes the user's own.
- Browsers stop drawing a page that is covered by another tab. Activate the page first, or animations and screenshots hang.
- Headless browsers have no real GPU, speakers, touchpad or toolbar. Ask the user to try these by hand.
- Measure speed only while nothing else is running.
