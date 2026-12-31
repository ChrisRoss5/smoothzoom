# Privacy policy of SmoothZoom

Last updated: December 31, 2026. It applies to version 2.0 and later of the browser extension SmoothZoom.

**In short: SmoothZoom doesn't collect anything about you. It has no server, no account, no ads and no analytics. Only when you remove it, a feedback form opens, with the versions of SmoothZoom, your system and your browser filled in. In Firefox, nothing is filled in.**

## What it stores

- Your settings from the popup, e.g. the key, the strength and the colors.
- The addresses of the sites where you checked "Disable on this site", e.g. `example.com`. Only the name of the site, never a full link or anything else that you visit.
- Your own sound for "Play sounds", if you choose a file. Only the sound itself and the name of the file.

The first two are stored with the browser's storage for extensions (`chrome.storage.sync`). If you use its sync, the maker of your browser copies them to your other devices, e.g. Google in Chrome, Microsoft in Edge and Mozilla in Firefox. The developer of SmoothZoom can't see them.

Your own sound stays on your computer (`chrome.storage.local`). It isn't synced or sent anywhere. "Remove" next to it deletes it.

"Reset all" in the popup deletes all of them. The popup also remembers how far its options are scrolled, only on this device. The browser also deletes them from your device when you remove the extension.

In Opera, it also remembers two things for its warnings: whether Opera blocks extensions on search pages, and whether you hid the warning about its mouse gestures. They stay on this device.

If you pick the light or the dark theme, or a language, that also stays on this device. After installing, SmoothZoom starts in the language of your browser. "Reset all" keeps the language.

While you zoom, it also keeps the numbers that the browser gave to the zoomed tabs, to bring back their normal icon. They don't say which pages are open, and they are gone when the browser closes.

## What it uses, but never stores or sends

- **The page that you zoom.** The extension changes how the page is shown, so it reads its layout and styles. It listens to the mouse and the keyboard to know when to zoom, also in the frames of the page. Only three things leave the tab: that you zoom, how far the wheel turns, and how far you are zoomed in. The background of the extension in your browser needs them for the icon and the sounds.
- **The address of the open tab.** The popup uses it to offer "Disable on this site".
- **The list of open tabs**, after the installation and after updates, so that you don't have to refresh them.
- **A picture of the tab**, only if you turn on "Use screenshot". It is shown while you are zoomed in, and removed after that.

## What leaves your browser

Nothing, as long as SmoothZoom is installed. It makes no network requests.

When you remove it, the browser opens a feedback form on Google Forms. In Firefox, it's a plain link without any information. In other browsers, the link fills in its last question with the versions of SmoothZoom, your system and your browser, for example `SmoothZoom 2.0 | Windows 11 | Chrome 159`, and nothing else.

Google receives that line as soon as the form opens ([Google's privacy policy](https://policies.google.com/privacy)). The developer of SmoothZoom only gets it if you submit the form. Filling it out is optional: you can delete the line before you submit it, or simply close the tab.

## Limited use

SmoothZoom uses the data above only for zooming and for its settings. It is not sold, not shared with anyone except as described above, and not used for ads, for credit checks or for anything else. This follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements, and the [policies of Microsoft Edge Add-ons](https://learn.microsoft.com/en-us/legal/microsoft-edge/extensions/developer-policies).

## Changes and questions

Changes to this policy are visible in the [history of this file](https://github.com/ChrisRoss5/smoothzoom/commits/master/store/privacy.md). For questions, open an [issue on GitHub](https://github.com/ChrisRoss5/smoothzoom/issues).
