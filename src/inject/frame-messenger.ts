/* "run_at": "document_start" is removed because window
listeners don't get registered on dynamically created frames. */

if (window.self != window.top) run();

function run() {
  /* setInterval(() => document.body.innerHTML = "", 1000) */
  let state = {
    inZoom: false,
    isPreparingZoom: false,
    isExitingZoom: false,
    isRightClickPressed: false,
  };
  const topOrigin = [...location.ancestorOrigins].pop() || "";
  const topHostname = topOrigin.replace(/^.*:\/\/|:\d+$/g, "");

  /* Storage */

  let storage = {
    activationKey: "rightClick",
    holdToZoom: true,
    alwaysFollowCursor: true,
    scrollInZoom: false,
    disableInteractivity: false,
    disableJavascript: false,
    useScreenshot: false,
    showOutline: true,
    outlineColor: "#ff0000",
    customBackground: false,
    backgroundColor: "#000000",
    disabledSites: [],
    strength: 0.5,
    transition: 200,
  } as DefaultStorage as ChromeStorage;
  chrome.storage.sync.get(null, (response) => {
    storage = { ...storage, ...(response as ChromeStorage) };
  });
  chrome.storage.onChanged.addListener((changes) => {
    for (const key of Object.keys(changes))
      helpers.updateStorage(key as keyof ChromeStorage, changes[key].newValue);
  });

  /* Functions */

  const listeners = {
    onWheel(e: WheelEvent) {
      const isKeyPressed = helpers.isZoomReady(e);
      if (!(isKeyPressed || state.inZoom)) return;
      if (!isKeyPressed && helpers.isScrollMode()) return;
      listeners.stopEvent(e, true);
      const customEvent = utils.pick(e, [
        "altKey",
        "ctrlKey",
        "shiftKey",
        "deltaY",
        "clientX",
        "clientY",
      ]);
      messenger.createMessage("onWheel", customEvent);
    },
    onMousemove(e: MouseEvent) {
      if (!state.inZoom || state.isExitingZoom || !storage.alwaysFollowCursor)
        return;
      // nosonar throttle = true; setTimeout(() => (throttle = false), 10);
      const customEvent = utils.pick(e, ["clientX", "clientY"]);
      messenger.createMessage("onMousemove", customEvent);
    },
    onMousedown(e: MouseEvent) {
      messenger.createMessage("onMousedown", { button: e.button });
    },
    onMouseup(e: MouseEvent) {
      messenger.createMessage("onMouseup", { button: e.button });
    },
    onContextmenu(e: Event) {
      if (storage.activationKey == "rightClick") listeners.stopEvent(e);
    },
    onKeyup(e: KeyboardEvent) {
      if (!helpers.isZoomOver(e)) return;
      listeners.stopEvent(e);
      messenger.createMessage("onKeyup", { key: e.key });
    },
    stopEvent(e: Event, force?: boolean) {
      const { inZoom, isPreparingZoom, isExitingZoom } = state;
      if (inZoom || isPreparingZoom || isExitingZoom || force) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
  };
  const helpers = {
    isZoomReady(e: WheelEvent) {
      if (storage.disabledSites.includes(topHostname)) return false;
      return (
        (state.isRightClickPressed && storage.activationKey == "rightClick") ||
        (e.altKey && storage.activationKey == "altKey") ||
        (e.ctrlKey && storage.activationKey == "ctrlKey") ||
        (e.shiftKey && storage.activationKey == "shiftKey")
      );
    },
    isZoomOver(e: KeyboardEvent) {
      return (
        (e.key == "Alt" && storage.activationKey == "altKey") ||
        (e.key == "Control" && storage.activationKey == "ctrlKey") ||
        (e.key == "Shift" && storage.activationKey == "shiftKey")
      );
    },
    isScrollMode() {
      const { scrollInZoom, holdToZoom, useScreenshot } = storage;
      return scrollInZoom && !holdToZoom && !useScreenshot;
    },
    updateStorage<Key extends keyof ChromeStorage>(
      key: Key,
      value: ChromeStorage[Key]
    ) {
      storage[key] = value;
    },
  };
  const messenger = {
    createMessage(listener: MessageData["listener"], event: any) {
      event.isFrameEvent = true;
      this.propagateUp({ data: { listener, event } });
    },
    propagateUp({ data, source }: { data: MessageData; source?: WindowProxy }) {
      if (source && /onWheel|onMousemove/.test(data.listener)) {
        const frame = utils.findFrame(source);
        if (!frame) return;
        const { x, y } = utils.getFramePoint(frame, data.event);
        data.event.clientX = x;
        data.event.clientY = y;
      }
      window.parent.postMessage(data, "*");
    },
    propagateDown(newState: typeof state) {
      state = newState;
      for (const frame of document.querySelectorAll("frame, iframe")) {
        const { contentWindow } = frame as HTMLIFrameElement;
        if (contentWindow) contentWindow.postMessage(newState, "*");
      }
    },
    onMessage(e: MessageEvent) {
      if (e.data?.listener != undefined) messenger.propagateUp(e as any);
      else if (e.data?.inZoom != undefined) messenger.propagateDown(e.data);
    },
  };
  const utils = {
    findFrame(source: WindowProxy) {
      for (const frame of document.querySelectorAll("frame, iframe"))
        if ((frame as HTMLIFrameElement).contentWindow == source)
          return frame as HTMLElement;
    },
    /* Converts the cursor position inside a frame to one in this document */
    getFramePoint(frame: HTMLElement, { clientX, clientY }: MouseEvent) {
      const rect = frame.getBoundingClientRect();
      const scale = rect.width / frame.offsetWidth || 1;
      const style = getComputedStyle(frame);
      const left = frame.clientLeft + (parseFloat(style.paddingLeft) || 0);
      const top = frame.clientTop + (parseFloat(style.paddingTop) || 0);
      return {
        x: rect.left + (left + clientX) * scale,
        y: rect.top + (top + clientY) * scale,
      };
    },
    pick<T extends object, U extends keyof T>(
      obj: T,
      paths: Array<U>
    ): Pick<T, U> {
      const ret = Object.create(null);
      for (const k of paths) ret[k] = obj[k];
      return ret;
    },
  };

  /* Listeners Registration */

  const options = { passive: false, capture: true };
  window.addEventListener("wheel", listeners.onWheel, options);
  window.addEventListener("mousemove", listeners.onMousemove);
  window.addEventListener("mousedown", listeners.onMousedown);
  window.addEventListener("mouseup", listeners.onMouseup);
  window.addEventListener("contextmenu", listeners.onContextmenu, true);
  window.addEventListener("keyup", listeners.onKeyup, true);
  window.addEventListener("message", messenger.onMessage);
}
