/* Shows the warnings of the popup and of the tour after installing, as long as they
are true. They are about features of Opera that get in the way of the zoom. */
if (thisBrowser.isOpera)
  (() => {
    const defaults = {
      // Mac and Linux open the menu as soon as the right button is pressed
      activationKey: /^Win/.test(navigator.platform) ? "rightClick" : "altKey",
      // Nothing tells if the gestures are on. They are off in Opera GX, unless the user
      // turns them on.
      isGesturesWarningHidden: thisBrowser.name != "Opera",
      isSearchBlocked: false,
      // Since the last time that the setting could change, see saveSearchTest()
      isSearchTested: false,
    };
    const state = { ...defaults };
    const find = (selector: string) => document.querySelectorAll<HTMLElement>(selector);

    chrome.storage.sync.get("activationKey", update);
    chrome.storage.local.get(["isGesturesWarningHidden", "isSearchBlocked"], update);
    // Not at zoom.k1k1.dev
    (chrome.storage as any).session?.get("isSearchTested", update);
    chrome.storage.onChanged.addListener((changes) => {
      const saved: Partial<typeof state> = {};
      for (const key of Object.keys(defaults) as (keyof typeof defaults)[])
        if (key in changes) saved[key] = changes[key].newValue ?? defaults[key];
      update(saved);
    });
    for (const el of find(".gestures-warning > button"))
      el.onclick = () => {
        const saved = { isGesturesWarningHidden: true };
        chrome.storage.local.set(saved);
        update(saved);
      };
    for (const el of find(".gestures-warning span button"))
      // Pages can't link to it, and at zoom.k1k1.dev there's no other way
      if (!chrome.tabs) el.parentElement!.hidden = true;
      else el.onclick = () => chrome.tabs.create({ url: "opera://settings/features" });
    for (const el of find(".search-warning button"))
      el.onclick = () =>
        chrome.tabs.create({ url: "chrome://extensions/?id=" + chrome.runtime.id });
    if (chrome.scripting) testSearch();

    function update(saved: Partial<typeof state>) {
      Object.assign(state, saved);
      const { activationKey, isGesturesWarningHidden } = state;
      show(".gestures-warning", activationKey == "rightClick" && !isGesturesWarningHidden);
      show(".search-warning", state.isSearchTested && state.isSearchBlocked);
    }
    function show(selector: string, isShown: boolean) {
      for (const el of find(selector)) {
        el.hidden = !isShown;
        // The tour keeps its place then
        if (isShown) el.classList.add("was-shown");
      }
    }
    /* Opera doesn't run extensions on search pages, e.g. Google, unless the user allows
    it. Nothing tells if that's the case, but it's the same for a frame in our own page.
    This one never sends anything, because browsers refuse to use port 1. It shows an
    error instead, and what matters is why we can't run a script in it. */
    async function testSearch() {
      const tab = await chrome.tabs.getCurrent();
      if (!tab?.id) return; // The popup isn't in a tab
      const frameEl = document.createElement("iframe");
      frameEl.hidden = true;
      frameEl.src = "/img/icon.svg"; // Any file of ours, to get the id of the frame
      await load(frameEl, () => document.body.append(frameEl));
      const target = { tabId: tab.id, frameIds: [await getFrameId(frameEl, tab.id)] };
      const { location } = frameEl.contentWindow!;
      await load(frameEl, () => location.replace("https://www.google.com:1/"));
      const script = { target, func: () => {} };
      const error = await chrome.scripting.executeScript(script).catch(String);
      frameEl.remove();
      if (/ExtensionsSettings/.test(String(error))) saveSearchTest(true);
      else if (/error page/.test(String(error))) saveSearchTest(false);
    }
    function load(frameEl: HTMLIFrameElement, start: () => void) {
      return new Promise((resolve) => {
        frameEl.onload = resolve;
        start();
      });
    }
    function getFrameId(frameEl: HTMLIFrameElement, tabId: number) {
      return new Promise<number>((resolve) => {
        const { onMessage } = chrome.runtime;
        onMessage.addListener(function listener({ message }, { tab, frameId }) {
          if (message != "GET_FRAME_ID" || tab?.id != tabId) return;
          onMessage.removeListener(listener);
          resolve(frameId!);
        });
        const { runtime } = (frameEl.contentWindow as any).chrome as typeof chrome;
        const ignore = () => void runtime.lastError; // Nobody answers
        runtime.sendMessage({ message: "GET_FRAME_ID" }, ignore);
      });
    }
  })();

/* Changing the setting reloads the extension, and that clears the session. So the
result can't get outdated, and after a reload there's no warning until the next test. */
function saveSearchTest(isSearchBlocked: boolean) {
  chrome.storage.local.set({ isSearchBlocked });
  (chrome.storage as any).session.set({ isSearchTested: true });
}
