const { isFirefox } = thisBrowser;
const isPresentation = !chrome.runtime?.id;
const extensionID = isPresentation
  ? "nlloamlgdioincflcopfgkbikjgaiihg"
  : chrome.runtime.id;
const webstoreURL = isFirefox
  ? "https://addons.mozilla.org/firefox/addon/smoothzoom-quick-page-zoom/"
  : "https://chromewebstore.google.com/detail/" + extensionID;

// For presentation at zoom.k1k1.dev
if (isPresentation) {
  (document.querySelector("#available") as HTMLElement).style.display = "block";
}

(() => {
  pageLanguage.start();
  // In tablet mode, Chrome reports this even if a mouse is connected
  if (window.matchMedia("(any-hover: none)").matches) {
    document.body.classList.add("no-mouse");
    window.addEventListener("pointermove", mouseMoved);
  }

  const titleEl = document.querySelector("#title") as HTMLElement;
  const reviewEl = document.querySelector("#review") as HTMLAnchorElement;
  const donateEl = document.querySelector("#donate") as HTMLElement;
  titleEl.onclick = () =>
    isPresentation
      ? location.assign(webstoreURL)
      : chrome.tabs.create({ url: "../index.html" });
  // In Firefox's store, reviews are written on the page of the add-on itself
  reviewEl.href = isFirefox ? webstoreURL : webstoreURL + "/reviews";
  const hasCrypto = donation.crypto.some(({ address }) => address);
  donateEl.hidden = !(donation.kofi || donation.iban || hasCrypto);
  for (const inputEl of document.querySelectorAll<HTMLInputElement>("input[key]"))
    if (inputEl.matches("[type='color'], .settings [type='range']")) {
      inputEl.addEventListener("input", valuePicked);
      inputEl.addEventListener("change", valueChanged);
    } else if (inputEl.type == "range") {
      const isStrength = inputEl.getAttribute("key") == "strength";
      inputEl.addEventListener("input", () => {
        showValue(inputEl, undefined, isStrength);
        if (inputEl.getAttribute("key") == "transition") showExitTransition(+inputEl.value);
      });
      inputEl.addEventListener("change", inputClicked); // Includes arrow keys
      if (isStrength) inputEl.addEventListener("keydown", strengthKeyPressed);
    } else inputEl.addEventListener("click", inputClicked);

  if (!/^Win/.test(navigator.platform)) {
    const altKey = /^Mac/.test(navigator.platform) ? "Option" : "Alt";
    for (const el of document.querySelectorAll(".alt-key")) el.textContent = altKey;
    const defaultEl = document.querySelector("#default-key")!;
    defaultEl.textContent = altKey;
    defaultEl.removeAttribute("data-text"); // It's the same in all languages
  }

  /* Suggested changes on the welcome page. They work through the inputs above,
  and are checked while the option has the suggested value. */
  const stepEls = document.querySelectorAll<HTMLInputElement>("[data-key]");
  let previousTransition = "200";
  for (const stepEl of stepEls) stepEl.addEventListener("click", stepClicked);

  /* Reset. The second click confirms it, because the list of disabled sites
  can't be brought back. */
  const resetEl = document.querySelector("#reset") as HTMLElement;
  let isResetConfirmed = false;
  resetEl.onclick = () => {
    if (isResetConfirmed) {
      chrome.storage.sync.remove(Object.keys(storage));
      // The warning of Opera comes back too, see warnings.ts
      chrome.storage.local.remove(["isGesturesWarningHidden", "theme"]);
      removeOwnSound();
    }
    confirmReset(!isResetConfirmed);
  };
  resetEl.onmouseleave = () => confirmReset(false);

  /* Theme */
  if (isPresentation) pageTheme.follow();
  const themeEl = document.querySelector("#theme") as HTMLElement;
  themeEl.onclick = () =>
    chrome.storage.local.set({ theme: pageTheme.isDark() ? "light" : "dark" });

  const contentEl = document.querySelector("#content") as HTMLElement;

  /* Firefox closes the popup when the window for picking a color opens, and then the
  color gets lost. The test page has the same options, and stays open.
  https://bugzilla.mozilla.org/show_bug.cgi?id=1292701
  Its new picker (dom.forms.html_color_picker.enabled) keeps the popup open, but
  before it opens, nothing here shows which of the two it will be. */
  if (isFirefox)
    for (const inputEl of document.querySelectorAll<HTMLElement>("[type='color']"))
      openInTab(inputEl);

  /* Sounds. The file isn't synced, because it's too big. */
  const soundEl = document.querySelector("#sound") as HTMLSelectElement;
  const ownSoundEl = document.querySelector("#own-sound") as HTMLElement;
  const ownNameEl = document.querySelector("#own-sound-name") as HTMLElement;
  const chooseEl = document.querySelector("#choose-sound") as HTMLElement;
  const removeEl = document.querySelector("#remove-sound") as HTMLElement;
  const fileEl = document.querySelector("#sound-file") as HTMLInputElement;
  const soundErrorEl = document.querySelector("#sound-error") as HTMLElement;
  const ownOption = new Option("", "own");
  for (const id of Object.keys(zoomSounds.sounds)) soundEl.add(new Option("", id));
  nameSounds();
  soundEl.onchange = () => pickSound(soundEl.value);
  removeEl.onclick = removeOwnSound;
  chooseEl.addEventListener("click", () => fileEl.click());
  // Opera also closes the popup when the window for choosing a file opens
  if (isFirefox || thisBrowser.isOpera) openInTab(chooseEl);
  fileEl.onchange = saveOwnSound;

  /* The shortcut can be changed or removed in Chrome's settings. There's no event
  for that, but the user has to come back from there. */
  if (!isPresentation) {
    updateShortcut();
    window.addEventListener("focus", updateShortcut);
    document.addEventListener("visibilitychange", updateShortcut);
  }

  // They are inside of labels, so clicking them would change the option
  for (const infoEl of document.querySelectorAll(".info"))
    infoEl.addEventListener("click", (e) => e.preventDefault());

  /* Current site */

  const siteEl = document.querySelector("#site") as HTMLElement;
  // Only in the real popup
  const blockedEl = document.querySelector<HTMLElement>("#blocked");
  let hostname = "";
  let tabId: number | undefined;
  let siteUpdates = 0;
  if (!isPresentation) {
    updateSite();
    // It can still be loading, e.g. while the new tab page is shown
    chrome.tabs.onUpdated.addListener((id, { status }) => {
      if (id == tabId && status) updateSite();
    });
  }

  /* Values that are being picked. Chrome fires "input" for each of them, and
  "change" only once the picker closes or the slider is released. */

  const pickedInputs = new Set<HTMLInputElement>();
  let port: chrome.runtime.Port | undefined;

  /* Storage */

  const defaultStorage = {
    // Mac and Linux open the menu as soon as the right button is pressed
    activationKey: /^Win/.test(navigator.platform) ? "rightClick" : "altKey",
    holdToZoom: true,
    alwaysFollowCursor: true,
    scrollInZoom: false,
    noZoomOut: false,
    disableInteractivity: false,
    useScreenshot: false,
    screenshotOnlyMoving: false,
    showOutline: true,
    outlineColor: "#ff0000",
    customBackground: false,
    backgroundColor: "#000000",
    backgroundOpacity: 1,
    backgroundBlur: 0,
    backgroundGrayscale: 0,
    backgroundCorners: 0,
    backgroundGlow: 0,
    animateIcon: true,
    playSounds: false,
    sound: "bubble",
    soundVolume: 0.5,
    disabledSites: [],
    strength: 0.5,
    transition: 200,
    exitTransition: null,
  } as DefaultStorage as ChromeStorage;
  let storage = { ...defaultStorage };
  const loaded = new Promise<void>((resolve) =>
    chrome.storage.sync.get(null, (response) => {
      storage = { ...storage, ...(response as ChromeStorage) };
      resolve();
    })
  );
  // At the same time, because the popup could appear before a second answer
  updateOwnSound(async () => {
    await loaded;
    setInputValues();
    void contentEl.offsetHeight; // Applies the styles without transitions
    contentEl.classList.add("ready");
  });
  chrome.storage.sync.onChanged.addListener((changes) => {
    for (const key of Object.keys(changes))
      updateStorage(key as keyof ChromeStorage, changes[key].newValue);
    if (changes.sound) updateOwnSound();
    setInputValues();
  });

  pageLanguage.onChange(() => {
    confirmReset(false);
    nameSounds();
    updateOwnSound();
    showSoundError("");
    if (!isPresentation) updateShortcut();
  });

  /* Functions */

  function openInTab(el: HTMLElement) {
    if (!document.querySelector("#blocked")) return; // Only in the real popup
    const name = isFirefox ? "Firefox" : thisBrowser.name;
    const setTitle = () =>
      (el.title = getText("opensInTab", "Opens in a tab, because {browser} would close this popup", { browser: name }));
    setTitle();
    pageLanguage.onChange(setTitle);
    el.addEventListener(
      "click",
      (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        titleEl.click();
        window.close();
      },
      { capture: true }
    );
  }
  function mouseMoved({ pointerType }: PointerEvent) {
    if (pointerType != "mouse") return;
    document.body.classList.remove("no-mouse");
    window.removeEventListener("pointermove", mouseMoved);
  }
  async function updateSite() {
    const update = ++siteUpdates;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = tab?.id;
    const isSite = /^https?:/.test(tab?.url || "");
    hostname = isSite ? new URL(tab.url!).hostname : "";
    siteEl.style.display = isSite ? "" : "none";
    setInputValues();
    // Pages that are busy or show an alert answer later
    const blockedBy = await getBlocker(tab);
    if (update != siteUpdates) return; // Another page opened in the meantime
    if (blockedEl) blockedEl.hidden = blockedBy != "browser";
    if (blockedBy) siteEl.style.display = "none";
  }
  /* The browser blocks other extensions, the Chrome Web Store, and its own pages.
  Opera also blocks search engines, e.g. Google, until the user allows them. */
  async function getBlocker(tab?: chrome.tabs.Tab) {
    // Until another page opens, the previous one is still shown
    if (!tab?.id || tab.pendingUrl || tab.url?.startsWith(location.origin))
      return;
    const script = {
      target: { tabId: tab.id },
      // Firefox shows XML files without styles
      func: () =>
        document.contentType == "application/pdf" || !document.documentElement.style,
      injectImmediately: true,
    };
    try {
      const [{ result }] = await chrome.scripting.executeScript(script);
      if (result) return "browser";
    } catch (error) {
      const isPolicy = String(error).includes("ExtensionsSettings");
      const isSearch = thisBrowser.isOpera && isPolicy;
      if (isSearch) saveSearchTest(true); // It has its own warning
      return isSearch ? "search setting" : "browser";
    }
  }
  function setInputValues() {
    for (const inputEl of document.querySelectorAll<HTMLInputElement>("input[key]")) {
      const key = inputEl.getAttribute("key")!;
      const { activationKey, strength, transition } = storage;
      const value = storage[key as keyof ChromeStorage];
      if (key == "disabledSites") {
        inputEl.checked = storage.disabledSites.includes(hostname);
      } else if (key == activationKey) {
        inputEl.checked = true;
      } else if (key == "holdToZoom") {
        // Scrolling needs the zoom to stay after the key is released
        inputEl.disabled = storage.scrollInZoom;
        inputEl.checked = storage.holdToZoom && !storage.scrollInZoom;
      } else if (key == "disableInteractivity") {
        // The picture covers the page, until something brings the page back
        const isTemporary = storage.scrollInZoom || storage.screenshotOnlyMoving;
        const isCovered = storage.useScreenshot && !isTemporary;
        inputEl.disabled = isCovered;
        inputEl.checked = storage.disableInteractivity || isCovered;
      } else if (typeof value == "boolean") {
        inputEl.checked = value;
      } else if (inputEl.type == "color") {
        if (!pickedInputs.has(inputEl)) inputEl.value = value as string;
      } else if (inputEl.matches(".settings input")) {
        if (!pickedInputs.has(inputEl)) showValue(inputEl, value as number);
      } else if (key == "strength") {
        showValue(inputEl, strength);
      } else if (key == "transition") {
        showValue(inputEl, transition);
      } else if (key == "exitTransition") {
        showExitTransition(transition);
      }
    }
    const { noZoomOut, customBackground, disabledSites, useScreenshot } = storage;
    const { sound, playSounds } = storage;
    soundEl.value = sound.startsWith("own") ? "own" : sound;
    // The file is on another computer, so this one plays the default
    if (!soundEl.value) soundEl.value = defaultStorage.sound;
    contentEl.classList.toggle("no-zoom-out", noZoomOut);
    contentEl.classList.toggle("has-background", customBackground);
    contentEl.classList.toggle("has-screenshot", useScreenshot);
    contentEl.classList.toggle("has-sounds", playSounds);
    // The others can be picked again once it's removed
    const isOwn = soundEl.value == "own" && ownSoundEl.classList.contains("has-file");
    contentEl.classList.toggle("has-own-sound", isOwn);
    contentEl.classList.toggle("disabled", disabledSites.includes(hostname));
    updateSteps();
  }
  function nameSounds() {
    for (const [id, { name }] of Object.entries(zoomSounds.sounds))
      soundEl.querySelector<HTMLOptionElement>(`[value=${id}]`)!.text = getText("sound-" + id, name);
  }
  function pickSound(id: string) {
    // Each choice of the own one gets a new name, see types.d.ts
    const sound = id == "own" ? "own-" + Date.now() : id;
    chrome.storage.sync.set({ sound });
    zoomSounds.preview(sound, storage.soundVolume);
    showSoundError("");
  }
  function updateOwnSound(onUpdated?: () => void) {
    chrome.storage.local.get("ownSoundName", ({ ownSoundName = "" }) => {
      ownOption.text = ownSoundName;
      if (ownSoundName) soundEl.add(ownOption);
      else ownOption.remove();
      ownSoundEl.classList.toggle("has-file", !!ownSoundName);
      ownNameEl.textContent = ownNameEl.title = ownSoundName || getText("ownSound", "Your own sound");
      chooseEl.textContent = ownSoundName
        ? getText("replaceSound", "Replace")
        : getText("chooseSound", "Choose a file");
      setInputValues();
      onUpdated?.();
    });
  }
  async function saveOwnSound() {
    const [file] = fileEl.files!;
    fileEl.value = ""; // The same file can be chosen again
    if (!file) return;
    try {
      const ownSound = await ownSoundFile.read(file);
      const ownSoundName = file.name.replace(/\.\w+$/, "");
      await new Promise<void>((resolve, reject) =>
        chrome.storage.local.set({ ownSound, ownSoundName }, () => {
          const { lastError } = chrome.runtime || {};
          if (lastError)
            reject(new Error(getText("noSpace", "There isn't enough space to save this sound.")));
          else resolve();
        })
      );
      pickSound("own");
    } catch (error) {
      showSoundError((error as Error).message);
    }
  }
  function removeOwnSound() {
    chrome.storage.local.remove(["ownSound", "ownSoundName"], () => updateOwnSound());
    if (storage.sound.startsWith("own")) chrome.storage.sync.remove("sound");
    showSoundError("");
  }
  function showSoundError(text: string) {
    // The last one stays until it's gone
    if (text) soundErrorEl.firstElementChild!.textContent = text;
    soundErrorEl.classList.toggle("shown", !!text);
  }
  function updateShortcut() {
    chrome.commands.getAll((commands) => {
      const command = commands.find(({ name }) => name == "toggle-follow-cursor");
      for (const el of document.querySelectorAll<HTMLElement>(".shortcut"))
        el.textContent = command?.shortcut || el.dataset.unset!;
    });
  }
  function confirmReset(isConfirmed: boolean) {
    isResetConfirmed = isConfirmed;
    resetEl.querySelector("span")!.textContent = isConfirmed
      ? getText("confirmReset", "Click again to reset")
      : getText("reset", "Reset all");
  }
  function getStepInput(stepEl: HTMLInputElement) {
    const selector = `[key="${stepEl.dataset.key}"]`;
    return document.querySelector(selector) as HTMLInputElement;
  }
  function updateSteps() {
    for (const stepEl of stepEls) {
      const { type, value, checked } = getStepInput(stepEl);
      const current = type == "range" ? value : String(checked);
      stepEl.checked = current == stepEl.value;
    }
  }
  function stepClicked(this: HTMLInputElement) {
    const inputEl = getStepInput(this);
    if (inputEl.type == "range") {
      if (this.checked) previousTransition = inputEl.value;
      inputEl.value = this.checked ? this.value : previousTransition;
      inputEl.dispatchEvent(new Event("change"));
    } else inputEl.click();
    updateSteps(); // The option can also refuse to change
  }
  /* It moves along with the other one until the user changes it */
  function showExitTransition(transition: number) {
    const inputEl = document.querySelector<HTMLInputElement>("[key='exitTransition']")!;
    showValue(inputEl, storage.exitTransition ?? transition);
  }
  function showValue(
    inputEl: HTMLInputElement, value = parseFloat(inputEl.value), isRounded = false
  ) {
    const key = inputEl.getAttribute("key");
    // Setting the same value could move a slider that's being dragged
    if (parseFloat(inputEl.value) != value) inputEl.value = String(value);
    let text = value + "px";
    if (key == "strength") text = pageLanguage.getPercent(getPercent(value, isRounded), true);
    else if (/transition$/i.test(key!)) text = Math.round(value) + "ms";
    else if (inputEl.max == "1") text = pageLanguage.getPercent(Math.round(value * 100));
    inputEl.parentElement!.dataset.value = text;
  }
  /* Blur and grayscale can't be seen through an opaque color, so it becomes
  transparent as soon as one of them is used */
  function getChanges(inputEl: HTMLInputElement): Partial<ChromeStorage> {
    const key = inputEl.getAttribute("key") as keyof ChromeStorage;
    if (inputEl.type == "color") return { [key]: inputEl.value };
    const value = parseFloat(inputEl.value);
    if (!/Blur|Grayscale/.test(key)) return { [key]: value };
    let { backgroundOpacity } = storage;
    if (backgroundOpacity == 1 && value && value != storage[key])
      backgroundOpacity = 0.5;
    return { [key]: value, backgroundOpacity };
  }
  /* Not saved here, because Chrome allows only 120 writes per minute */
  function valuePicked(this: HTMLInputElement) {
    const key = this.getAttribute("key") as keyof ChromeStorage;
    const changes = getChanges(this);
    // Escape brings back the saved color, without a "change" event
    if (changes[key] == storage[key]) pickedInputs.delete(this);
    else pickedInputs.add(this);
    for (const inputEl of document.querySelectorAll<HTMLInputElement>(".settings [key]")) {
      const value = changes[inputEl.getAttribute("key") as keyof ChromeStorage];
      if (value != undefined) showValue(inputEl, value as number);
    }
    previewOptions(changes);
  }
  function previewOptions(detail: Partial<ChromeStorage>) {
    // Outside of the real popup, the zoomed page is this one
    if (document.querySelector("#available"))
      window.dispatchEvent(new CustomEvent("preview-options", { detail }));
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
  function valueChanged(this: HTMLInputElement) {
    pickedInputs.delete(this);
    const changes = getChanges(this);
    chrome.storage.sync.set(changes);
    if (changes.soundVolume != undefined)
      zoomSounds.preview(storage.sound, changes.soundVolume);
  }
  function inputClicked(this: HTMLInputElement) {
    const key = this.getAttribute("key")!;
    if (key == "disabledSites") {
      const sites = storage.disabledSites.filter((site) => site != hostname);
      if (this.checked) sites.push(hostname);
      chrome.storage.sync.set({ disabledSites: sites });
    } else if (this.type == "radio") {
      chrome.storage.sync.set({ activationKey: key });
    } else if (key == "strength") {
      saveStrength(this, getPercent(parseFloat(this.value), true));
    } else if (key == "transition") {
      chrome.storage.sync.set({ transition: Math.round(parseFloat(this.value)) });
    } else if (key == "exitTransition") {
      const value = Math.round(parseFloat(this.value));
      // With the same value, it moves along again. Compared with the slider, because older
      // versions had other steps.
      const { value: transition } = document.querySelector<HTMLInputElement>("[key='transition']")!;
      chrome.storage.sync.set({ exitTransition: value == +transition ? null : value });
    } else {
      if (key == "useScreenshot" && isPresentation) {
        this.checked = false;
        return alert(getText("onlyInstalled", "Install the extension to use this feature."));
      }
      chrome.storage.sync.set({ [key]: this.checked });
      if (key == "playSounds" && this.checked)
        zoomSounds.preview(storage.sound, storage.soundVolume);
    }
  }
  /* The slider has more space for low values, so "step" can't make steps of 10%. Older
  versions didn't have steps, and what they saved stays until the user changes it. */
  function getPercent(value: number, isRounded = false) {
    const percent = Math.round(getStrength(value) * 100);
    if (!isRounded) return percent;
    return percent < 8 ? 5 : Math.round(percent / 10) * 10; // 5% is the lowest one
  }
  function saveStrength(inputEl: HTMLInputElement, percent: number) {
    const value = percent < 100 ? (percent - 25) / 150 : 0.5 + (percent - 100) / 600;
    const strength = Math.round(value * 1e4) / 1e4;
    showValue(inputEl, strength);
    chrome.storage.sync.set({ strength });
  }
  function strengthKeyPressed(this: HTMLInputElement, e: KeyboardEvent) {
    const isUp = /^Arrow(Up|Right)$/.test(e.key);
    if (!isUp && !/^Arrow(Down|Left)$/.test(e.key)) return;
    e.preventDefault();
    const steps = getPercent(parseFloat(this.value)) / 10;
    const next = 10 * (isUp ? Math.floor(steps) + 1 : Math.ceil(steps) - 1);
    saveStrength(this, Math.max(5, Math.min(next, 400)));
  }
  /* Shared functions from content-script */

  function getStrength(percentage: number) {
    if (percentage < 0.5) return 0.25 + 1.5 * percentage;
    return 1 + 6 * (percentage - 0.5);
  }
  function updateStorage<Key extends keyof ChromeStorage>(
    key: Key,
    value: ChromeStorage[Key]
  ) {
    storage[key] = value ?? defaultStorage[key]; // Empty after a reset
  }
})();
