pageLanguage.start();
const box = document.querySelector("#box") as HTMLElement;
const moreInfo = box.querySelector("#more-info") as HTMLElement;
const shortcutEl = document.querySelector("#shortcut") as HTMLButtonElement;
const overlayEl = document.querySelector("#overlay") as HTMLElement;
const secretEl = document.querySelector("#secret") as HTMLElement;
const authorEl = document.querySelector("#author") as HTMLElement;
const closeAuthorEl = authorEl.querySelector("button") as HTMLElement;
const catEl = document.querySelector("#cat") as SVGSVGElement;
const outsideEls = document.querySelectorAll("#cat, #belly, #paws");
const versionEl = authorEl.querySelector("#version") as HTMLSelectElement;

closeAuthorEl.onclick = hideOverlay;
versionEl.onchange = showVersion;
showDates();
pageLanguage.onChange(showDates);
moreInfo.onclick = showMoreInfo;
// Not at zoom.k1k1.dev
if (window.chrome?.tabs) {
  document.querySelector<HTMLElement>("#versions")!.hidden = false;
  shortcutEl.disabled = false;
  // Pages can't link to it, and only Firefox has a method for it
  shortcutEl.onclick = () =>
    (chrome.commands as any).openShortcutSettings?.() ||
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
}
// At zoom.k1k1.dev
else if (!window.chrome?.storage) {
  // The name can also be "Opera GX"
  for (const el of document.querySelectorAll<HTMLElement>("[data-browser]"))
    if (thisBrowser.name.startsWith(el.dataset.browser!))
      el.setAttribute("aria-current", "true");
  // Not by the width, because the demo works in narrow windows too. Laptops with a
  // touchscreen have a "fine" pointer.
  if (window.matchMedia("(pointer: coarse)").matches) showPhonePage();
}
secretEl.onclick = () => window.dispatchEvent(new Event("stop-zoom"));
window.addEventListener("zoom-stopped", showAuthor);
window.addEventListener("pointermove", lookAt, { passive: true });
new MutationObserver(updatePaws).observe(document.documentElement, {
  attributeFilter: ["style", "in-zoom"],
});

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
  /* Right click has its own texts, because its words change from sentence to sentence */
  const getKey = () =>
    ({
      rightClick: "",
      altKey: /^Mac/.test(navigator.platform) ? "Option" : "Alt",
      ctrlKey: getText("ctrl", "Ctrl"),
      shiftKey: getText("shift", "Shift"),
    }[options.activationKey]);
  const isWindows = /^Win/.test(navigator.platform);
  // The options can already be different if they were synced
  const defaults = {
    activationKey: (isWindows ? "rightClick" : "altKey") as ActivationKey,
    holdToZoom: true,
    scrollInZoom: false,
  };
  const options = { ...defaults };
  const listeners = new AbortController();
  const observer = new MutationObserver(onZoomChange);
  if (thisBrowser.name) {
    find(".browser-name").textContent = thisBrowser.name;
    find(".for-known-browser").hidden = false;
    find(".for-any-browser").hidden = true;
  }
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
  pageLanguage.onChange(updateText);
  // At zoom.k1k1.dev, storage.js creates the storage after this script
  window.addEventListener("DOMContentLoaded", () => {
    chrome.storage.sync.get(options, (saved) => {
      Object.assign(options, saved);
      updateText();
    });
    chrome.storage.sync.onChanged.addListener((changes) => {
      for (const key of Object.keys(options) as (keyof typeof options)[])
        if (key in changes) (options as any)[key] = changes[key].newValue ?? defaults[key];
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
    const key = getKey();
    tipEl.textContent = key
      ? getText("keepKey", "Keep {key} pressed while you spin the wheel.", { key })
      : getText("keepRightClick", "Keep right click pressed while you spin the wheel.");
    tipEl.classList.add("important");
  }
  function updateText() {
    const { activationKey, holdToZoom, scrollInZoom } = options;
    const key = getKey();
    const isHold = holdToZoom && !scrollInZoom;
    taskEl.textContent = !hasZoomed
      ? key
        ? getText("holdKey", "Hold {key} and spin the wheel up", { key })
        : getText("holdRightClick", "Hold right click and spin the wheel up")
      : isHold
      ? getText("letGoNow", "Now let go")
      : key
      ? getText("pressKey", "Now press {key} again", { key })
      : getText("pressRightClick", "Now press right click again");
    const isRisky = !find(".gestures-warning").hidden;
    tipEl.textContent = hasZoomed
      ? isRisky
        ? getText("goesBack", "The page goes back to normal.")
        : getText("lookAround", "Or move the mouse to look around first.")
      : getText("tryHere", "Try it right here. It zooms toward the cursor.");
    tipEl.classList.remove("important");
    tryEl.classList.toggle("zoomed", hasZoomed);
    tryEl.classList.toggle("with-right-click", activationKey == "rightClick");
    find(".for-right-click").hidden = !!key;
    find(".for-key").hidden = !key;
    find(".key-name").textContent = key;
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
/* For devices without a mouse */
function showPhonePage() {
  const sendEl = document.querySelector("#send") as HTMLElement;
  const url = location.origin;
  const canShare = "share" in navigator;
  document.body.classList.add("phone");
  const nameButton = () => {
    if (!canShare) sendEl.textContent = getText("copyLink", "Copy the link");
  };
  nameButton();
  pageLanguage.onChange(nameButton);
  sendEl.onclick = async () => {
    // It also fails if it gets closed without sending
    if (canShare) return navigator.share({ title: "SmoothZoom", url }).catch(() => {});
    try {
      await navigator.clipboard.writeText(url);
      sendEl.textContent = getText("linkCopied", "Link copied");
    } catch {
      sendEl.textContent = location.host;
    }
  };
  // A tablet can still get one
  window.addEventListener("pointermove", ({ pointerType }) => {
    if (pointerType == "mouse") document.body.classList.remove("phone");
  });
}
/* The cat grabs the page as soon as it gets smaller, and is hidden before */
function updatePaws() {
  const [, scale] = /scale\(([\d.]+)/.exec(document.documentElement.style.transform) || [];
  for (const el of outsideEls) el.classList.toggle("holding", Number(scale) < 1);
}
/* The eyes of the cat follow the cursor. They are outside of the page, so only
while it's zoomed. */
function lookAt({ clientX, clientY }: PointerEvent) {
  if (!document.documentElement.hasAttribute("in-zoom")) return;
  // Its middle is 120 units below the eyes, and it's 8 units wide
  const { left, top, width } = catEl.getBoundingClientRect();
  const unit = width / 8;
  const deltaX = (clientX - left) / unit - 4;
  const deltaY = (clientY - top) / unit - 4 + 120;
  const distance = Math.hypot(deltaX, deltaY) || 1;
  const reach = Math.min(1, distance / 150);
  catEl.style.setProperty("--look-x", `${(deltaX / distance) * 11 * reach}px`);
  catEl.style.setProperty("--look-y", `${(deltaY / distance) * 7 * reach}px`);
}
function showAuthor() {
  showOverlay().then(() => {
    authorEl.style.opacity = "1";
    authorEl.style.transform = "none";
  });
}
function showDates() {
  const { lang } = document.documentElement;
  for (const el of versionEl.options)
    el.text = new Date(el.value + "T00:00").toLocaleDateString(lang, {
      day: "numeric",
      month: "long",
      year: "numeric",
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
}
