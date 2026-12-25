const box = document.querySelector("#box") as HTMLElement;
const moreInfo = box.querySelector("#more-info") as HTMLElement;
const shortcutEl = document.querySelector("#shortcut") as HTMLButtonElement;
const overlayEl = document.querySelector("#overlay") as HTMLElement;
const secretEl = document.querySelector("#secret") as HTMLElement;
const authorEl = document.querySelector("#author") as HTMLElement;
const closeAuthorEl = authorEl.querySelector("button") as HTMLElement;
const versionEl = authorEl.querySelector("#version") as HTMLSelectElement;

closeAuthorEl.onclick = hideOverlay;
versionEl.onchange = showVersion;
moreInfo.onclick = showMoreInfo;
// Not at zoom.k1k1.dev
if (window.chrome?.tabs) {
  document.querySelector<HTMLElement>("#versions")!.hidden = false;
  shortcutEl.disabled = false;
  // Pages can't link to it
  shortcutEl.onclick = () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
}
secretEl.onclick = () => window.dispatchEvent(new Event("stop-zoom"));
window.addEventListener("zoom-stopped", showAuthor);

if (location.hash == "#author") showAuthor();
else if (location.hash == "#installed") showWelcome();

/* After installing. Everyone should zoom at least once before leaving. */
function showWelcome() {
  const installedEl = overlayEl.querySelector("#installed") as HTMLElement;
  location.hash = "";
  moreInfo.style.display = "none";
  authorEl.style.display = "none";
  installedEl.style.display = "block";
  startTour(installedEl, () => {
    installedEl.remove();
    hideOverlay();
    setTimeout(() => {
      authorEl.style.display = "block";
      box.classList.add("opened");
    }, 500);
  });
  showOverlay().then(() => {
    installedEl.style.opacity = "1";
    installedEl.style.transform = "none";
  });
}
function startTour(installedEl: HTMLElement, onEnd: () => void) {
  const html = document.documentElement;
  const find = (selector: string) => installedEl.querySelector(selector) as HTMLElement;
  const [tryEl, taskEl, tipEl] = ["#try", "#try h1", "#tip"].map(find);
  const keyEls = installedEl.querySelectorAll<HTMLElement>("[data-activation-key]");
  const keyNames = {
    rightClick: "right click",
    altKey: /^Mac/.test(navigator.platform) ? "Option" : "Alt",
    ctrlKey: "Ctrl",
    shiftKey: "Shift",
  };
  const isWindows = /^Win/.test(navigator.platform);
  // The options can already be different if they were synced
  const options = {
    activationKey: (isWindows ? "rightClick" : "altKey") as ActivationKey,
    holdToZoom: true,
    scrollInZoom: false,
  };
  const listeners = new AbortController();
  const observer = new MutationObserver(onZoomChange);
  let hasZoomed = false;

  observer.observe(html, { attributeFilter: ["in-zoom"] });
  const { signal } = listeners;
  // Before the content script, which can stop them
  window.addEventListener("wheel", onWheel, { signal, capture: true, passive: true });
  window.addEventListener("contextmenu", onContextmenu, { signal, capture: true });
  for (const el of keyEls)
    el.onclick = () =>
      chrome.storage.sync.set({ activationKey: el.dataset.activationKey });
  for (const el of installedEl.querySelectorAll<HTMLElement>("[data-mode]"))
    el.onclick = () => {
      // The other option wins, and "Hold to zoom" comes back without it
      const scrollInZoom = el.dataset.mode == "stay";
      chrome.storage.sync.set({ holdToZoom: true, scrollInZoom });
      showStep("#find");
      showPin();
    };
  for (const el of installedEl.querySelectorAll<HTMLElement>(".skip, .done"))
    el.onclick = () => {
      observer.disconnect();
      listeners.abort();
      onEnd();
    };
  updateText();
  // At zoom.k1k1.dev, popup.js creates the storage after this script
  window.addEventListener("DOMContentLoaded", () => {
    chrome.storage.sync.get(options, (saved) => {
      Object.assign(options, saved);
      updateText();
    });
    chrome.storage.onChanged.addListener((changes) => {
      for (const key of Object.keys(options) as (keyof typeof options)[])
        if (key in changes) (options as any)[key] = changes[key].newValue;
      updateText();
    });
  });

  function onZoomChange() {
    if (tryEl.hidden) return;
    const isZoomed = html.hasAttribute("in-zoom");
    if (isZoomed) hasZoomed = true;
    else if (hasZoomed) return showStep("#choose");
    updateText();
  }
  /* What people do when they don't do both at the same time */
  function onWheel(e: WheelEvent) {
    const { activationKey } = options;
    const isPressed = activationKey == "rightClick" ? e.buttons & 2 : e[activationKey];
    if (!isPressed && !hasZoomed) showTip();
  }
  function onContextmenu() {
    if (options.activationKey == "rightClick" && !hasZoomed) showTip();
  }
  function showTip() {
    tipEl.textContent = `Keep ${keyNames[options.activationKey]} pressed while you spin the wheel.`;
    tipEl.classList.add("important");
  }
  function updateText() {
    const { activationKey, holdToZoom, scrollInZoom } = options;
    const key = keyNames[activationKey];
    const isHold = holdToZoom && !scrollInZoom;
    taskEl.textContent = hasZoomed
      ? isHold
        ? "Now let go"
        : `Now press ${key} again`
      : `Hold ${key} and spin the wheel up`;
    tipEl.textContent = hasZoomed
      ? "Or move the mouse to look around first."
      : "Try it right here. It zooms toward the cursor.";
    tipEl.classList.remove("important");
    tryEl.classList.toggle("zoomed", hasZoomed);
    tryEl.classList.toggle("with-right-click", activationKey == "rightClick");
    find(".how-to-exit").textContent = `Press ${key} again`;
    for (const el of keyEls)
      el.classList.toggle("selected", el.dataset.activationKey == activationKey);
  }
  function showStep(selector: string) {
    for (const el of installedEl.querySelectorAll("section"))
      el.hidden = !el.matches(selector);
  }
  /* New extensions are hidden behind the puzzle piece */
  async function showPin() {
    const action: any = window.chrome?.action;
    if (!action?.getUserSettings) return;
    const update = ({ isOnToolbar }: { isOnToolbar?: boolean }) => {
      if (isOnToolbar != undefined) find("#pin").hidden = isOnToolbar;
    };
    update(await action.getUserSettings());
    action.onUserSettingsChanged?.addListener(update);
  }
}
function showAuthor() {
  showOverlay().then(() => {
    authorEl.style.opacity = "1";
    authorEl.style.transform = "none";
  });
}
/* Shows the notes as they were on the selected date */
function showVersion() {
  authorEl.querySelectorAll<HTMLElement>(".notes").forEach((notesEl, i) => {
    notesEl.hidden = i != versionEl.selectedIndex;
  });
}
function showOverlay() {
  return new Promise((resolve) => {
    overlayEl.style.opacity = "1";
    overlayEl.style.pointerEvents = "auto";
    setTimeout(resolve, 250);
  });
}
function hideOverlay() {
  setTimeout(() => authorEl.removeAttribute("style"), 500);
  overlayEl.removeAttribute("style");
}
function showMoreInfo() {
  box.classList.add("opened");
  moreInfo.style.opacity = "0";
}
