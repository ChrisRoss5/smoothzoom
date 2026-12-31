# Translations

Each language has a folder with the same files as `en/`, e.g. `de/popup.json`. The files are named after their pages:

- `popup`: the popup of the extension
- `welcome`: the page that opens after installing, which is also zoom.k1k1.dev. It has a copy of the popup, with the texts from there.
- `updated-2.0`, `updated-2.1`: what's new in these versions
- `donate`: the donation page

The build writes `en/`, so don't edit it. English is in the HTML (`data-text="key"`) and in the code (`getText("key", "English")`). The folder names are in `list.ts`. The name and the summary for the stores are in `src/_locales/`. Check your files with `node tests/languages.mjs de`. If a text is missing, the pages show it in English.

## Format

- Translate the values, and keep the keys and their order. UTF-8, with `"` inside of a text as `\"`, or better with the quotes of your language.
- `<0>text</0>` is a link, a button or bold text. Translate what's inside. Its number has to stay, but it can move to another place in the sentence.
- `<0/>` is something that gets filled in, like a key, a browser or an icon. Leave it as it is, and put it where it belongs.
- `{name}` is a value, in the same way.
- Each of them has to be there exactly as often as in English. No other HTML.
- Pairs like `scrollTry` and `scrollTryKey` (or `holdRightClick` and `holdKey`) are the same sentence, once for right click and once for a key like Alt, which gets filled in.
- `limitsNamed` and `newShortcutNamed` have the name of the browser. The ones without `Named` are for unknown browsers.
- Keys that end in `-firefox` replace the text without it in Firefox.
- Percentages, dates and big numbers are formatted by the code.

## Wording

- Options have the same name everywhere. If a text mentions one ("Scroll while zoomed", "Use screenshot", "Smoothness", "Strength", "Disable on this site"), use exactly the name from `popup.json`, without the colon.
- `ctrl` and `shift` are what's printed on keyboards in your country, e.g. Strg and Umschalt. If a text has Shift in it, use the same name.
- Leave these: SmoothZoom, Ko-fi, PayPal, SEPA, names of browsers, companies, coins and networks, `transform`, `pointer-events`.
- The two quotes of permission warnings in `javascriptContentSettings` and `javascriptDebugger` are texts of Chrome. Use its own translation if you know it.
- Short and friendly, like the English ones.

## Space

About how many characters fit in Latin letters. Take 10% less for Cyrillic, and half for Japanese, Korean and Chinese. Everything else can wrap, so up to 30% longer than English is fine.

`popup`, which is only 356px wide:

| Keys | Where | Characters |
| --- | --- | --- |
| `rightClickShort`, `ctrl`, `shift` | below the four round buttons, never wraps | 13, 9, 9 |
| `strength`, `transition` | left of a slider, with the colon | 11 |
| `showOutline`, `customBackground` | left of a color and a checkbox, with the colon | 23 |
| Other options | left of a checkbox, with the colon | 30 |
| `opacity`, `blur`, `gray`, `corners`, `glow` | above small sliders, five in a row | 9 |
| `sound`, `volume` | above a list and a slider | 10 |
| `removeSound`, `replaceSound`, `chooseSound` | buttons in one row with the name of a file | 9, 9, 15 |
| `chooseKeyInfo` + `defaultKey` | one after the other, two lines | 120 together |
| All that end in `Info` | two lines | 120 |
| `ownSound` | above the button for the file, gets cut off | 16 |
| `siteNote` | one line in small letters | 30 |
| `reset` | button | 20 |
| `confirmReset` | the same button | 26 |
| `review`, `donate` | the two links at the bottom. `<0/>` are the stars, always last. | 16, 11 |
| `blocked`, `searchWarning`, `gesturesWarning` | warnings at the top, which make the popup higher. Not longer than in English. | 50, 85, 105 |
| `sound-...` | in a list, and on buttons in `updated-2.0` | 12 |

`welcome`:

| Keys | Where | Characters |
| --- | --- | --- |
| `installed` | after the logo: "SmoothZoom is installed" | 25 |
| `skip` | button | 12 |
| `otherKeys` + `rightClickButton` | one row with four buttons | 45 together |
| `holdRightClick`, `holdKey`, `letGoNow`, `pressRightClick`, `pressKey` | big headline, two lines of 20 | 40 |
| `choose`, `find` | headlines | 45 |
| `zoomBackOut`, `stayZoomedIn` | headlines of two cards | 20 |
| `moreInfo` | on a circle, letter by letter | 14 |
| `install`, `send` | buttons | 28 |

`updated-2.0`:

| Keys | Where | Characters |
| --- | --- | --- |
| `start`, `end` | huge headline, one line for each of the three parts. The first two end next to the dot, the last one is about it. | 17 for each part |
| `scroll`, `strength`, `look`, `film`, `sites` | headlines of the scenes, best in one line | 24 |
| `articleTitle` | huge title of an article about the wheel | 7 |
| `articleSource`, `articlePicture` | one line | 38 |
| `articleStart` | paragraph drawn in the article | 150 |
| `articleMouse` + `articleEnd` | the next two paragraphs | 145 together |
| `fullscreen`, `freeze`, `dialogs` | labels in a narrow column | 14 |
| `freezeInfo` | after a button with the keys: "Alt Q holds the view still ..." | 60 |
| `frozen` | instead of it, after pressing the button | 50 |
| `fullscreenTry`, `fullscreenLeave` | link after the text | 12 |
| `plainList`, `close` | in the header, next to the language | 14, 10 |
| `latest` | in the header, behind the version | 12 |
| `nav...` | names of the scenes at the right edge | 20 |

`updated-2.1`:

| Keys | Where | Characters |
| --- | --- | --- |
| `whatsNew` | headline, two lines | 40 |
| `fast`, `exit`, `screenshot`, `looks`, `languages`, `small` | titles that open the text below them, best in one line | 45 |
| `close` | in the header, next to the language | 10 |

`donate`:

| Keys | Where | Characters |
| --- | --- | --- |
| `free` | huge headline, one line for each part | 22 for each part |
| `crypto`, `kofi`, `bank` | titles of the cards | 16 |
| `kofiTip` | note on the card | 16 |
| `kofiInfo`, `bankAbout`, `wallets` | below the titles, two lines | 40 |
| `zoomIn`, `zoomOut`, `openKofi`, `sent` | buttons | 14 |
| `address`, `amount`, `name`, `wallet` | labels in a narrow column | 9 |
| `copy`, `copied` | the same button | 10 |
