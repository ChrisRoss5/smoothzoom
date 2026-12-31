declare function importScripts(...urls: string[]): void;
interface Request {
  message: string;
}

// In Firefox, this isn't a worker, and the manifest has these scripts
if (typeof importScripts == "function") {
  importScripts("../browser.js");
  importScripts("../languages/list.js");
  importScripts("icon.js");
  importScripts("sounds.js");
}

const listeners = {
  /* Also runs after updates of the browser */
  async onInstalled(details: chrome.runtime.InstalledDetails) {
    control.updateUninstallURL();
    if (details.reason == chrome.runtime.OnInstalledReason.INSTALL) {
      await control.setLanguage(); // The page needs it
      chrome.tabs.create({ url: "../index.html#installed" });
      control.injectIntoOpenTabs();
    } else if (details.reason == chrome.runtime.OnInstalledReason.UPDATE) {
      const previousVersion = details.previousVersion || "";
      const { version } = chrome.runtime.getManifest();
      // It's the same one if an unpacked extension was only reloaded
      if (version != previousVersion) control.keepSearchTest();
      // Only once, and not after the smaller updates that follow
      const isBefore = utils.cmpVersions(previousVersion, "2.0") < 0;
      if (isBefore && utils.cmpVersions(version, "2.0") >= 0) {
        control.keepActivationKey();
        chrome.tabs.create({ url: "../updated/2.0/updated.html" });
      } else if (
        utils.cmpVersions(previousVersion, "2.1") < 0 &&
        utils.cmpVersions(version, "2.1") >= 0
      ) {
        // In the background, because 2.0 opened its page only a few days earlier
        chrome.tabs.create({ url: "../updated/2.1/updated.html", active: false });
      }
      // Before 2.0, the old scripts don't stop, and both would zoom
      if (!isBefore) control.injectIntoOpenTabs();
    }
  },
  onMessage(
    request: Request,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: any) => void
  ) {
    switch (request.message) {
      case "TAKE_SCREENSHOT":
        /* https://developer.chrome.com/docs/extensions/reference/tabs/#method-captureVisibleTab */
        // Otherwise, it would show a different page
        if (!sender.tab?.active) sendResponse();
        else
          chrome.tabs.captureVisibleTab(
            sender.tab.windowId,
            { quality: 100 },
            sendResponse
          );
        break;
      case "OPEN_OWN_PAGE":
        control.openOwnPage(sender);
        break;
      case "PREPARE_SOUND":
      case "PLAY_SOUND":
        // Otherwise, the hidden page gets it too, and answers
        if (!soundPlayer.isPage()) return;
        zoomSounds.playForPage(request as any, sender.tab);
        sendResponse(true);
        break;
      case "OPEN_PLAYER":
        soundPlayer.open().then(sendResponse);
        break;
      case "GET_SHORTCUT":
        chrome.commands.getAll((commands) => {
          const command = commands.find(({ name }) => name == "toggle-follow-cursor");
          sendResponse(utils.parseShortcut(command?.shortcut || ""));
        });
        break;
      case "GET_OWN_SOUND":
        chrome.storage.local.get("ownSound", sendResponse);
        break;
    }
    return true;
  },
  async onCommand(command: string) {
    if (command != "toggle-follow-cursor") return;
    const key = "alwaysFollowCursor";
    const { [key]: isFollowing = true } = await chrome.storage.sync.get(key);
    chrome.storage.sync.set({ [key]: !isFollowing });
  },
};
const control = {
  /* Fills in the last question of the form that opens after uninstalling */
  async updateUninstallURL() {
    // The short forms.gle link would drop the parameters
    const formURL =
      "https://docs.google.com/forms/d/e/1FAIpQLScerwWZY9yb_nvCBm4cxoHLGB3pjX1Vr5oxkbp7f98bUAr47w/viewform";
    // Stays like this if something below fails
    chrome.runtime.setUninstallURL(formURL);
    // Its manifest says that no data is collected, see store/privacy.md
    if (thisBrowser.isFirefox) return;
    try {
      const info = encodeURIComponent(await control.getVersions());
      chrome.runtime.setUninstallURL(`${formURL}?usp=pp_url&entry.1718235294=${info}`);
    } catch {}
  },
  /* E.g. "SmoothZoom 2.0 | Windows 11 | Chrome 159". Nothing else should be added:
  Google gets it as soon as the form opens. See store/privacy.md. */
  async getVersions() {
    const { version } = chrome.runtime.getManifest();
    const { userAgentData } = navigator as any;
    const { platformVersion } = await userAgentData.getHighEntropyValues([
      "platformVersion",
    ]);
    const system = utils.getSystem(userAgentData.platform, platformVersion);
    const browser = utils.getBrowser();
    return `SmoothZoom ${version} | ${system} | ${browser}`;
  },
  /* Only after installing. Everyone else keeps English until they pick a language. */
  async setLanguage() {
    const language = findLanguage([chrome.i18n.getUILanguage()]);
    if (language != "en") await chrome.storage.local.set({ language });
  },
  /* Opens the same page as on the website, e.g. "/donate/" or "/updated/2.0/updated",
  because it leaves out "index.html" and ".html" */
  async openOwnPage({ tab, url }: chrome.runtime.MessageSender) {
    const path = new URL(url!).pathname.replace(/\/$/, "/index").replace(/(\.html)?$/, ".html");
    const ownURL = chrome.runtime.getURL(path);
    // The website can have newer pages, which aren't in this version
    const isFound = await fetch(ownURL).then(({ ok }) => ok, () => false);
    chrome.tabs.update(tab!.id!, { url: isFound ? ownURL : "../index.html" });
  },
  /* Before 2.0, right click was the default on all systems */
  async keepActivationKey() {
    if (/^Win/.test(navigator.platform)) return;
    const { activationKey } = await chrome.storage.sync.get("activationKey");
    if (!activationKey) chrome.storage.sync.set({ activationKey: "rightClick" });
  },
  /* The setting for search pages is still the same after an update and after starting
  the browser. See saveSearchTest() in warnings.ts. */
  keepSearchTest() {
    if (thisBrowser.isOpera)
      (chrome.storage as any).session.set({ isSearchTested: true });
  },
  /* Chrome only injects manifest content scripts into pages loaded after the
  installation or update, so tabs that are already open would need a refresh. */
  async injectIntoOpenTabs() {
    if (thisBrowser.isFirefox) return; // It already did that
    const contentScripts = chrome.runtime.getManifest().content_scripts || [];
    const tabs = await chrome.tabs.query({ url: "<all_urls>" });
    for (const { id, url, discarded } of tabs) {
      // Discarded tabs reload when opened; the demo page has its own scripts
      if (!id || discarded || url?.includes("://zoom.k1k1.dev/")) continue;
      for (const { js, css, all_frames } of contentScripts) {
        const target = { tabId: id, allFrames: !!all_frames };
        // Rejects on protected pages, e.g. the Chrome Web Store
        const ignore = () => {};
        if (css) chrome.scripting.insertCSS({ target, files: css }).catch(ignore);
        // Otherwise, it waits for pages that are still loading
        const script = { target, files: js || [], injectImmediately: true };
        if (js) chrome.scripting.executeScript(script).catch(ignore);
      }
    }
  },
};
const utils = {
  getSystem(platform: string, version: string) {
    const major = parseInt(version, 10);
    if (platform == "macOS" && major) return "macOS " + major;
    if (platform != "Windows" || !major) return platform;
    // https://learn.microsoft.com/microsoft-edge/web-platform/how-to-detect-win11
    return major >= 13 ? "Windows 11" : "Windows 10";
  },
  getBrowser() {
    const { name, version, chromiumVersion } = thisBrowser;
    // E.g. Opera counts its versions on its own
    const isDifferent = chromiumVersion && chromiumVersion != version;
    const engine = isDifferent ? ` (Chromium ${chromiumVersion})` : "";
    return `${name} ${version}${engine}`;
  },
  /* E.g. "Alt+Shift+Q", which is "Alt+Umschalttaste+Q" in German and "⌥⇧Q" in Chrome on
  Mac. Null if it was removed, or for keys like "Comma", which also get translated. */
  parseShortcut(shortcut: string): Shortcut | null {
    const symbols = { "⌃": "MacCtrl+", "⌥": "Alt+", "⇧": "Shift+", "⌘": "Command+" };
    const names = shortcut
      .replace(/[⌃⌥⇧⌘]/g, (symbol) => symbols[symbol as keyof typeof symbols])
      .split("+");
    const key = names.pop()!;
    const [, digits] = /^F(\d+)$/.exec(key) || [];
    if (!digits && !/^[A-Z\d]$/.test(key)) return null;
    // In Firefox on Mac, "Ctrl" is Command
    const isMac = /^Mac/.test(navigator.platform);
    const isTranslated = (name = "Alt") => !/^(Alt|Ctrl|MacCtrl|Command)$/.test(name);
    const isCtrl = names.includes("Ctrl") || (names[0] != "Shift" && isTranslated(names[0]));
    return {
      altKey: names.includes("Alt"),
      ctrlKey: names.includes("MacCtrl") || (isCtrl && !isMac),
      shiftKey: names.includes("Shift") || names.slice(1).some(isTranslated),
      metaKey: names.includes("Command") || (isCtrl && isMac),
      keyCode: digits ? 111 + +digits : key.charCodeAt(0),
    };
  },
  cmpVersions(a: string, b: string) {
    /* Return values:
      - a number < 0 if a < b
      - a number > 0 if a > b
      - 0 if a = b */
    const segmentsA = a.replace(/(\.0+)+$/, "").split(".");
    const segmentsB = b.replace(/(\.0+)+$/, "").split(".");
    for (let i = 0; i < Math.min(segmentsA.length, segmentsB.length); i++) {
      const diff = parseInt(segmentsA[i], 10) - parseInt(segmentsB[i], 10);
      if (diff) return diff;
    }
    return segmentsA.length - segmentsB.length;
  },
};

/* Listeners Registration */

chrome.runtime.onInstalled.addListener(listeners.onInstalled);
if (thisBrowser.isOpera) chrome.runtime.onStartup.addListener(control.keepSearchTest);
chrome.runtime.onMessage.addListener(listeners.onMessage);
chrome.commands.onCommand.addListener(listeners.onCommand);
chrome.runtime.onConnect.addListener(toolbarIcon.onConnect);
chrome.storage.sync.onChanged.addListener(soundPlayer.onStorageChanged);

toolbarIcon.resetForgotten();
