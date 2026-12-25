"use strict";
const isPresentation = !chrome.storage;
const extensionID = isPresentation
    ? "nlloamlgdioincflcopfgkbikjgaiihg"
    : chrome.runtime.id;
const webstoreURL = "https://chrome.google.com/webstore/detail/" + extensionID;
// For presentation at zoom.k1k1.dev
if (isPresentation) {
    document.querySelector("#available").style.display = "block";
    chrome.storage = {
        sync: {
            get: (keys, callback) => callback({}),
            set: (pair) => {
                for (const listener of chrome.storage.onChanged.listeners)
                    listener({
                        [Object.keys(pair)[0]]: { newValue: Object.values(pair)[0] },
                    });
            },
            remove: (keys) => {
                const changes = {};
                for (const key of keys)
                    changes[key] = {};
                for (const listener of chrome.storage.onChanged.listeners)
                    listener(changes);
            },
        },
        onChanged: {
            listeners: [],
            addListener(callback) {
                this.listeners.push(callback);
            },
        },
    };
}
(() => {
    if (window.matchMedia("(any-hover: none)").matches) {
        document.body.textContent =
            "The extension requires a mouse (pointing device).";
        document.body.style.textAlign = "center";
        return;
    }
    const titleEl = document.querySelector("#title");
    const reviewEl = document.querySelector("#review");
    const strengthValueEl = document.querySelector("#strength-value");
    const transitionValueEl = document.querySelector("#transition-value");
    titleEl.onclick = () => isPresentation
        ? location.assign(webstoreURL)
        : chrome.tabs.create({ url: "../index.html" });
    reviewEl.href = webstoreURL + "/reviews";
    for (const inputEl of document.querySelectorAll("input[key]"))
        if (inputEl.type == "color") {
            inputEl.addEventListener("input", colorPicked);
            inputEl.addEventListener("change", colorChanged);
        }
        else if (inputEl.type == "range")
            inputEl.addEventListener("change", inputClicked); // Includes arrow keys
        else
            inputEl.addEventListener("click", inputClicked);
    /* Suggested changes on the welcome page. They work through the inputs above,
    and are checked while the option has the suggested value. */
    const stepEls = document.querySelectorAll("[data-key]");
    let previousTransition = "200";
    for (const stepEl of stepEls)
        stepEl.addEventListener("click", stepClicked);
    /* Reset. The second click confirms it, because the list of disabled sites
    can't be brought back. */
    const resetEl = document.querySelector("#reset");
    let isResetConfirmed = false;
    resetEl.onclick = () => {
        if (isResetConfirmed) {
            // The popup shouldn't collapse, it isn't one of the options
            const keys = Object.keys(storage).filter((key) => key != "showMoreOptions");
            chrome.storage.sync.remove(keys);
        }
        confirmReset(!isResetConfirmed);
    };
    resetEl.onmouseleave = () => confirmReset(false);
    /* More options */
    const contentEl = document.querySelector("#content");
    const moreToggleEl = document.querySelector("#more-toggle");
    moreToggleEl.onclick = () => {
        const showMoreOptions = !contentEl.classList.contains("expanded");
        chrome.storage.sync.set({ showMoreOptions });
    };
    // They are inside of labels, so clicking them would change the option
    for (const infoEl of document.querySelectorAll(".info"))
        infoEl.addEventListener("click", (e) => e.preventDefault());
    /* Current site */
    const siteEl = document.querySelector("#site");
    let hostname = "";
    let tabId;
    if (!isPresentation)
        chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
            tabId = tab === null || tab === void 0 ? void 0 : tab.id;
            if (!/^https?:/.test((tab === null || tab === void 0 ? void 0 : tab.url) || ""))
                return;
            hostname = new URL(tab.url).hostname;
            siteEl.style.display = "";
            setInputValues();
        });
    /* Colors that are being picked. Chrome fires "input" for each of them, and
    "change" only once the picker closes. */
    const pickedInputs = new Set();
    let port;
    /* Storage */
    const defaultStorage = {
        activationKey: "rightClick",
        holdToZoom: true,
        alwaysFollowCursor: true,
        scrollInZoom: false,
        disableInteractivity: false,
        useScreenshot: false,
        showOutline: true,
        outlineColor: "#ff0000",
        customBackground: false,
        backgroundColor: "#000000",
        disabledSites: [],
        strength: 0.5,
        transition: 200,
        showMoreOptions: false,
    };
    let storage = Object.assign({}, defaultStorage);
    chrome.storage.sync.get(null, (response) => {
        storage = Object.assign(Object.assign({}, storage), response);
        setInputValues();
        void contentEl.offsetHeight; // Applies the styles without transitions
        contentEl.classList.add("ready");
    });
    chrome.storage.onChanged.addListener((changes) => {
        for (const key of Object.keys(changes))
            updateStorage(key, changes[key].newValue);
        setInputValues();
    });
    /* Functions */
    function setInputValues() {
        for (const inputEl of document.querySelectorAll("input[key]")) {
            const key = inputEl.getAttribute("key");
            const { activationKey, strength, transition } = storage;
            const value = storage[key];
            if (key == "disabledSites") {
                inputEl.checked = storage.disabledSites.includes(hostname);
            }
            else if (key == activationKey) {
                inputEl.checked = true;
            }
            else if (key == "holdToZoom") {
                // Scrolling needs the zoom to stay after the key is released
                inputEl.disabled = storage.scrollInZoom;
                inputEl.checked = storage.holdToZoom && !storage.scrollInZoom;
            }
            else if (typeof value == "boolean") {
                inputEl.checked = value;
            }
            else if (inputEl.type == "color") {
                if (!pickedInputs.has(inputEl))
                    inputEl.value = value;
            }
            else if (key == "strength") {
                inputEl.value = strength.toFixed(2);
                strengthValueEl.textContent = (1 + getStrength(strength)).toFixed(2);
            }
            else if (key == "transition") {
                inputEl.value = transition.toString();
                transitionValueEl.textContent = transition + "ms";
            }
        }
        const { showMoreOptions, disabledSites } = storage;
        contentEl.classList.toggle("expanded", showMoreOptions);
        contentEl.classList.toggle("disabled", disabledSites.includes(hostname));
        moreToggleEl.setAttribute("aria-expanded", String(showMoreOptions));
        updateSteps();
    }
    function confirmReset(isConfirmed) {
        isResetConfirmed = isConfirmed;
        resetEl.textContent = isConfirmed ? "Click again to reset" : "Reset all";
    }
    function getStepInput(stepEl) {
        const selector = `[key="${stepEl.dataset.key}"]`;
        return document.querySelector(selector);
    }
    function updateSteps() {
        for (const stepEl of stepEls) {
            const { type, value, checked } = getStepInput(stepEl);
            const current = type == "range" ? value : String(checked);
            stepEl.checked = current == stepEl.value;
        }
    }
    function stepClicked() {
        const inputEl = getStepInput(this);
        if (inputEl.type == "range") {
            if (this.checked)
                previousTransition = inputEl.value;
            inputEl.value = this.checked ? this.value : previousTransition;
            inputEl.dispatchEvent(new Event("change"));
        }
        else
            inputEl.click();
        updateSteps(); // The option can also refuse to change
    }
    /* Not saved here, because Chrome allows only 120 writes per minute */
    function colorPicked() {
        const key = this.getAttribute("key");
        // Escape brings back the saved color, without a "change" event
        if (this.value == storage[key])
            pickedInputs.delete(this);
        else
            pickedInputs.add(this);
        previewColor({ [key]: this.value });
    }
    function previewColor(detail) {
        // Outside of the real popup, the zoomed page is this one
        if (document.querySelector("#available"))
            window.dispatchEvent(new CustomEvent("preview-color", { detail }));
        else if (tabId != undefined) {
            if (!port) {
                port = chrome.tabs.connect(tabId, { frameId: 0 });
                port.onDisconnect.addListener(() => {
                    void chrome.runtime.lastError; // E.g. pages without a content script
                    port = undefined;
                });
            }
            port.postMessage(detail);
        }
    }
    function colorChanged() {
        pickedInputs.delete(this);
        chrome.storage.sync.set({ [this.getAttribute("key")]: this.value });
    }
    function inputClicked() {
        const key = this.getAttribute("key");
        if (key == "disabledSites") {
            const sites = storage.disabledSites.filter((site) => site != hostname);
            if (this.checked)
                sites.push(hostname);
            chrome.storage.sync.set({ disabledSites: sites });
        }
        else if (this.type == "radio") {
            chrome.storage.sync.set({ activationKey: key });
        }
        else if (key == "strength") {
            const strength = parseFloat(this.value);
            chrome.storage.sync.set({ strength });
            strengthValueEl.textContent = (1 + getStrength(strength)).toFixed(2);
        }
        else if (key == "transition") {
            const transition = Math.round(parseFloat(this.value));
            chrome.storage.sync.set({ transition });
            transitionValueEl.textContent = transition + "ms";
        }
        else {
            if (key == "useScreenshot" && isPresentation) {
                this.checked = false;
                return alert("Install the extension to use this feature.");
            }
            chrome.storage.sync.set({ [key]: this.checked });
        }
    }
    /* Shared functions from content-script */
    function getStrength(percentage) {
        if (percentage < 0.5)
            return 0.25 + 1.5 * percentage;
        return 1 + 6 * (percentage - 0.5);
    }
    function updateStorage(key, value) {
        storage[key] = value !== null && value !== void 0 ? value : defaultStorage[key]; // Empty after a reset
    }
})();
