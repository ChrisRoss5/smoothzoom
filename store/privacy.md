# Privacy policy of SmoothZoom

Last updated: December 25, 2026. It applies to version 1.3 and later of the browser extension SmoothZoom.

**In short: SmoothZoom doesn't collect anything about you. It has no server, no account, no ads and no analytics.**

## What it stores

- Your settings from the popup, e.g. the key, the strength and the colors.
- The addresses of the sites where you checked "Disable on this site", e.g. `example.com`. Only the name of the site, never a full link or anything else that you visit.

They are stored with Chrome's storage for extensions (`chrome.storage.sync`). If you use Chrome's sync, Google copies them to your other devices. The developer of SmoothZoom can't see them.

"Reset all" in the popup deletes both, except for whether "More options" is open. Chrome also deletes them from your device when you remove the extension.

## What it uses, but never stores or sends

- **The page that you zoom.** The extension changes how the page is shown, so it reads its layout and styles. It listens to the mouse and the keyboard to know when to zoom, also in the frames of the page. All of this stays in the tab.
- **The address of the open tab.** The popup uses it to offer "Disable on this site".
- **The list of open tabs**, once after the installation, so that you don't have to refresh them.
- **A picture of the tab**, only if you turn on "Use screenshot". It is shown while you are zoomed in, and removed after that.

## What leaves your browser

Nothing is sent by the extension. It makes no network requests.

When you remove it, Chrome opens a feedback form on Google Forms. Filling it out is optional, and the extension adds no information to the link. You can simply close that tab.

## Limited use

SmoothZoom uses the data above only for zooming and for its settings. It is not sold, not shared, and not used for ads, for credit checks or for anything else. This follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Changes and questions

Changes to this policy are visible in the [history of this file](https://github.com/ChrisRoss5/smoothzoom/commits/master/store/privacy.md). For questions, open an [issue on GitHub](https://github.com/ChrisRoss5/smoothzoom/issues).
