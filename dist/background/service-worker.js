"use strict";
const listeners = {
    onInstalled(details) {
        if (details.reason == chrome.runtime.OnInstalledReason.INSTALL) {
            chrome.runtime.setUninstallURL("https://forms.gle/w4wf7qwWE3ZkavhD7");
            chrome.tabs.create({ url: "../index.html#installed" });
            control.injectIntoOpenTabs();
        }
        else if (details.reason == chrome.runtime.OnInstalledReason.UPDATE) {
            const previousVersion = details.previousVersion || "";
            // const newVersion: string = chrome.runtime.getManifest().version;
            if (utils.cmpVersions(previousVersion, "1.1") < 0)
                chrome.tabs.create({ url: "../index.html#updated" });
        }
    },
    onMessage(request, sender, _sendResponse) {
        var _a;
        sendResponse = _sendResponse;
        switch (request.message) {
            case "TAKE_SCREENSHOT":
                /* https://developer.chrome.com/docs/extensions/reference/tabs/#method-captureVisibleTab */
                // Otherwise, it would show a different page
                if (!((_a = sender.tab) === null || _a === void 0 ? void 0 : _a.active))
                    _sendResponse();
                else
                    chrome.tabs.captureVisibleTab(sender.tab.windowId, { quality: 100 }, _sendResponse);
                break;
            case "TOGGLE_JAVASCRIPT":
                /* https://developer.chrome.com/docs/extensions/reference/contentSettings/#property-javascript */
                control.toggleJavascript(request);
                break;
            case "GET_FIXED_ELEMENT_SELECTORS":
                /* https://developer.chrome.com/docs/extensions/reference/debugger/ */
                control.getFixedElements(sender);
                break;
            case "OPEN_WELCOME":
                chrome.tabs.query({ url: "*://zoom.k1k1.dev/*" }, (tabs) => {
                    chrome.tabs.update(tabs[0].id, { url: "../index.html" });
                });
                break;
        }
        return true;
    },
    async onCommand(command) {
        if (command != "toggle-follow-cursor")
            return;
        const key = "alwaysFollowCursor";
        const { [key]: isFollowing = true } = await chrome.storage.sync.get(key);
        chrome.storage.sync.set({ [key]: !isFollowing });
    },
};
const control = {
    /* Chrome only injects manifest content scripts into pages loaded after the
    installation, so tabs that are already open would need a refresh. */
    async injectIntoOpenTabs() {
        const contentScripts = chrome.runtime.getManifest().content_scripts || [];
        const tabs = await chrome.tabs.query({ url: "<all_urls>" });
        for (const { id, url, discarded } of tabs) {
            // Discarded tabs reload when opened; the demo page has its own scripts
            if (!id || discarded || (url === null || url === void 0 ? void 0 : url.includes("://zoom.k1k1.dev/")))
                continue;
            for (const { js, css, all_frames } of contentScripts) {
                const target = { tabId: id, allFrames: !!all_frames };
                // Rejects on protected pages, e.g. the Chrome Web Store
                const ignore = () => { };
                if (css)
                    chrome.scripting.insertCSS({ target, files: css }).catch(ignore);
                if (js)
                    chrome.scripting.executeScript({ target, files: js }).catch(ignore);
            }
        }
    },
    getFixedElements(sender) {
        var _a;
        /* https://stackoverflow.com/a/63822633/10264782 */
        const debuggee = { tabId: (_a = sender.tab) === null || _a === void 0 ? void 0 : _a.id };
        chrome.debugger.attach(debuggee, "1.3", async () => {
            const send = (method, params) => new Promise((resolve) => chrome.debugger.sendCommand(debuggee, method, params, resolve));
            await send("Page.enable");
            const { frameTree } = await send("Page.getResourceTree");
            const { resources, frame: { id: frameId } } = frameTree; // prettier-ignore
            const selectors = [];
            for (const { type, mimeType, url } of resources) {
                if (!(type == "Stylesheet" || mimeType == "text/css"))
                    continue;
                const params = { frameId, url };
                const { content } = await send("Page.getResourceContent", params);
                if (!content)
                    continue;
                selectors.push(...utils.findSelectors(content));
            }
            chrome.debugger.detach(debuggee);
            sendResponse(selectors);
        });
    },
    toggleJavascript(request) {
        if (request.details.enable) {
            chrome.contentSettings.javascript.clear({}, sendResponse);
        }
        else {
            const setDetails = {
                primaryPattern: request.details.primaryPattern,
                setting: "block",
            };
            chrome.contentSettings.javascript.set(setDetails, sendResponse);
        }
    },
};
const utils = {
    findSelectors(content) {
        return [...content.matchAll(/position\s*:\s*fixed/g)].map(({ index }) => {
            const openingBracketIdx = content.lastIndexOf("{", index);
            let startingIdx = openingBracketIdx;
            while (startingIdx)
                if (/[{}/;]/.test(content[--startingIdx]))
                    break;
            startingIdx = startingIdx ? startingIdx + 1 : 0;
            return content.substring(startingIdx, openingBracketIdx).trim();
        });
    },
    cmpVersions(a, b) {
        /* Return values:
          - a number < 0 if a < b
          - a number > 0 if a > b
          - 0 if a = b */
        const segmentsA = a.replace(/(\.0+)+$/, "").split(".");
        const segmentsB = b.replace(/(\.0+)+$/, "").split(".");
        for (let i = 0; i < Math.min(segmentsA.length, segmentsB.length); i++) {
            const diff = parseInt(segmentsA[i], 10) - parseInt(segmentsB[i], 10);
            if (diff)
                return diff;
        }
        return segmentsA.length - segmentsB.length;
    },
};
/* Listeners Registration */
let sendResponse;
chrome.runtime.onInstalled.addListener(listeners.onInstalled);
chrome.runtime.onMessage.addListener(listeners.onMessage);
chrome.commands.onCommand.addListener(listeners.onCommand);
