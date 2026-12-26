/* Shows the warnings of the popup and of the tour after installing, as long as they
are true. They are about features of Opera that get in the way of the zoom. */
if (thisBrowser.isOpera)
  (() => {
    const defaults = {
      // Mac and Linux open the menu as soon as the right button is pressed
      activationKey: /^Win/.test(navigator.platform) ? "rightClick" : "altKey",
      // Until a page notices it, see inject/opera.ts. Opera GX has them too, but they
      // are off unless the user turns them on.
      hasMouseGestures: thisBrowser.name == "Opera",
    };
    const state = { ...defaults };
    const find = (selector: string) => document.querySelectorAll<HTMLElement>(selector);

    chrome.storage.sync.get("activationKey", update);
    chrome.storage.local.get("hasMouseGestures", update);
    chrome.storage.onChanged.addListener((changes) => {
      const saved: Partial<typeof state> = {};
      for (const key of Object.keys(defaults) as (keyof typeof defaults)[])
        if (key in changes) saved[key] = changes[key].newValue ?? defaults[key];
      update(saved);
    });
    for (const el of find(".gestures-warning button"))
      // Pages can't link to it, and at zoom.k1k1.dev there's no other way
      if (!chrome.tabs) el.parentElement!.remove();
      else el.onclick = () => chrome.tabs.create({ url: "opera://settings/features" });

    function update(saved: Partial<typeof state>) {
      Object.assign(state, saved);
      const { activationKey, hasMouseGestures } = state;
      show(".gestures-warning", activationKey == "rightClick" && hasMouseGestures);
    }
    function show(selector: string, isShown: boolean) {
      for (const el of find(selector)) {
        el.hidden = !isShown;
        // The tour keeps its place then
        if (isShown) el.classList.add("was-shown");
      }
    }
  })();
