/* "run_at": "document_start" is removed because window
listeners don't get registered on dynamically created frames. */

if (window.self != window.top) run();

function run() {
  // The same as in content-script.ts
  if ((document as any).hasSmoothZoom) return;
  (document as any).hasSmoothZoom = true;
  const abandoned = new AbortController();
  /* setInterval(() => document.body.innerHTML = "", 1000) */
  let isShortcut = false;
  /* The same as in content-script.ts */
  let isWheelIgnored = false;
  let shortcut: Shortcut | null = null;
  let isAltGraph = false;
  /* The last wheel event, see isGestureReady() */
  let gesture = { time: -1e5, isRegular: true, isReady: false };
  let state = {
    inZoom: false,
    isPreparingZoom: false,
    isExitingZoom: false,
    isRightClickPressed: false,
    inFullscreenZoom: false,
    canScroll: true,
    isDoubleClick: false,
  };
  const topOrigin = [...location.ancestorOrigins].pop() || "";
  const topHostname = topOrigin.replace(/^.*:\/\/|:\d+$/g, "");

  /* Frames that sent a message. This includes the ones in shadow roots, which
  can't be found with document.querySelectorAll(). */
  const frames = new Map<WindowProxy, HTMLElement | undefined>();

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
  chrome.storage.sync.get(null, (response) => {
    storage = { ...storage, ...(response as ChromeStorage) };
  });
  chrome.storage.sync.onChanged.addListener((changes) => {
    for (const key of Object.keys(changes))
      helpers.updateStorage(key as keyof ChromeStorage, changes[key].newValue);
  });

  /* Functions */

  const listeners = {
    onWheel(e: WheelEvent) {
      if (helpers.isAbandoned()) return;
      if (!e.isTrusted) return; // Created by the page
      const isPressed = helpers.isZoomReady(e);
      const isReady = helpers.isGestureReady(e, isPressed);
      if (!(isReady || state.inZoom)) {
        if (state.isPreparingZoom) listeners.stopEvent(e);
        return;
      }
      if (!isReady && helpers.isScrollMode()) return;
      listeners.stopEvent(e, true);
      const isZoomOut = helpers.isZoomOut(e);
      if (isPressed && !state.inZoom && storage.noZoomOut && isZoomOut)
        isWheelIgnored = true;
      if (!isPressed && !state.inZoom) return;
      const customEvent = utils.pick(e as any, [
        "altKey",
        "ctrlKey",
        "shiftKey",
        "deltaX",
        "deltaY",
        "deltaMode",
        "wheelDeltaX",
        "wheelDeltaY",
        "clientX",
        "clientY",
      ]);
      messenger.createMessage("onWheel", customEvent);
    },
    onMousemove(e: MouseEvent) {
      if ((e as PointerEvent).pointerType == "touch") return;
      const isFollowing =
        state.inZoom && !state.isExitingZoom && storage.alwaysFollowCursor;
      if (!isFollowing && !helpers.isReleaseMissed(e)) return;
      // nosonar throttle = true; setTimeout(() => (throttle = false), 10);
      const customEvent = utils.pick(e, [
        "altKey",
        "ctrlKey",
        "shiftKey",
        "buttons",
        "clientX",
        "clientY",
      ]);
      messenger.createMessage("onMousemove", customEvent);
    },
    onMousedown(e: MouseEvent) {
      if (!e.isTrusted) return;
      isWheelIgnored = false;
      messenger.createMessage("onMousedown", { button: e.button });
    },
    onMouseup(e: MouseEvent) {
      messenger.createMessage("onMouseup", { button: e.button });
    },
    async onContextmenu(e: Event) {
      if (storage.activationKey != "rightClick") return;
      listeners.stopEvent(e);
      await new Promise((resolve) => setTimeout(resolve));
      // The menu gets the release on Mac and Linux
      if (!e.defaultPrevented) messenger.createMessage("onMouseup", { button: 2 });
    },
    onKeydown(e: KeyboardEvent) {
      if (!e.repeat) isWheelIgnored = false;
      isShortcut = !helpers.isZoomOver(e);
      if (!e.repeat && !isShortcut) messenger.createMessage("onPrepareSound", {});
      if (/^Alt/.test(e.key)) isAltGraph = e.key == "AltGraph";
      if (helpers.isFollowShortcut(e)) {
        listeners.stopEvent(e);
        // Not with a message, because pages could send it too
        if (!e.repeat)
          chrome.storage.sync.set({ alwaysFollowCursor: !storage.alwaysFollowCursor });
        return;
      }
      const isModifier = /^(Alt|AltGraph|Control|Meta|Shift)$/.test(e.key);
      if (isModifier && !e.repeat && state.inZoom) helpers.updateShortcut();
    },
    onKeyup(e: KeyboardEvent) {
      if (helpers.isFollowShortcut(e)) return listeners.stopEvent(e);
      // It would open the menu of the browser
      if (e.key == "Alt" && helpers.isZoomKept()) return listeners.stopEvent(e);
      if (!helpers.isZoomOver(e)) return;
      const isIgnored = state.inZoom && isShortcut && !helpers.isHoldMode();
      if (!isIgnored) listeners.stopEvent(e);
      const customEvent = { key: e.key, isFrameShortcut: isShortcut };
      messenger.createMessage("onKeyup", customEvent);
    },
    stopEvent(e: Event, force?: boolean) {
      const { inZoom, isPreparingZoom, isExitingZoom } = state;
      const isActive = inZoom || isPreparingZoom || isExitingZoom;
      if (isActive || isWheelIgnored || force) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
  };
  const helpers = {
    isZoomOut({ shiftKey, deltaX, deltaY }: WheelEvent) {
      return (deltaY || (shiftKey ? deltaX : 0)) > 0;
    },
    /* The same as in content-script.ts */
    isAbandoned() {
      if (chrome.runtime?.id || state.inZoom) return false;
      abandoned.abort();
      return true;
    },
    isZoomReady(e: WheelEvent) {
      if (storage.disabledSites.includes(topHostname)) return false;
      return (
        (state.isRightClickPressed && storage.activationKey == "rightClick") ||
        (e.altKey && storage.activationKey == "altKey") ||
        (e.ctrlKey && storage.activationKey == "ctrlKey") ||
        (storage.activationKey == "shiftKey" &&
          (helpers.isZoomKept() ? e.altKey : e.shiftKey))
      );
    },
    /* Shift is also needed to scroll sideways. So after its release, it only does
    that, and Alt changes the zoom. */
    isZoomKept() {
      return (
        state.isDoubleClick &&
        state.inZoom &&
        storage.activationKey == "shiftKey" &&
        helpers.isScrollMode()
      );
    },
    /* Touchpads and Magic Mouse keep sending events for a while after the fingers
    lift. If the key was pressed or released in the meantime, those still belong
    to what the gesture did before. */
    isGestureReady(e: WheelEvent, isKeyPressed: boolean) {
      const time = performance.now();
      const isRecent = time - gesture.time < 200;
      const isRegular =
        (isKeyPressed && helpers.isMacWheel(e)) ||
        helpers.isRegularWheel(e, isRecent && !gesture.isRegular);
      const isContinued = isRecent && !isRegular;
      const isReady = isContinued ? gesture.isReady : isKeyPressed;
      if (e.shiftKey && !isContinued && helpers.isZoomKept())
        messenger.createMessage("onShiftScroll", {});
      gesture = { time, isRegular, isReady };
      return isReady;
    },
    /* In Firefox on Mac, only wheels send lines. If the distance was read first, it
    would be pixels, for the page too. So this is only for events that zoom. */
    isMacWheel({ deltaMode }: WheelEvent) {
      return /^Mac/.test(navigator.platform) && deltaMode > 0;
    },
    isRegularWheel(e: WheelEvent, isAfterTouchpad: boolean) {
      const distance = Math.abs(e.deltaY || e.deltaX);
      const { devicePixelRatio: ratio } = window;
      // On Mac, they are accelerated and always send multiples of this
      const steps = (distance * ratio) / 4.000244140625;
      const isMultiple = steps > 0.5 && Math.abs(steps - Math.round(steps)) < 1e-5;
      if (e.deltaMode || isMultiple) return true;
      // On other systems, however far they scroll. Pinching sends it as 120 too,
      // but with a small deltaY. Touchpads can also send it by chance.
      if (distance < 20 || isAfterTouchpad) return false;
      const { wheelDeltaX, wheelDeltaY } = e as any;
      const wheelDelta = Math.abs(wheelDeltaY || wheelDeltaX);
      // Chrome divides it by the zoom of the page and rounds it down. The scale of
      // the display is also a part of the ratio, so more than one zoom can fit.
      const scales = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3];
      const zooms = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500];
      return [1, ...scales.map((scale) => ratio / scale)].some((zoom) => {
        if (!zooms.includes(Math.round(zoom * 100))) return false;
        const step = Math.round((wheelDelta * zoom) / 120) * 120;
        return step && wheelDelta == Math.floor(step / zoom + 1e-3);
      });
    },
    /* E.g. the key was released in another tab or window */
    isReleaseMissed(e: MouseEvent) {
      if (!e.isTrusted) return false;
      if (storage.activationKey == "rightClick")
        return state.isRightClickPressed && !(e.buttons & 2);
      return state.inZoom && !e[storage.activationKey];
    },
    isZoomOver(e: KeyboardEvent) {
      return (
        (e.key == "Alt" && storage.activationKey == "altKey") ||
        (e.key == "Control" && storage.activationKey == "ctrlKey") ||
        (e.key == "Shift" && storage.activationKey == "shiftKey")
      );
    },
    /* The same as in content-script.ts. It doesn't come with the state, because the page
    could read it there. */
    async updateShortcut() {
      if (storage.activationKey == "rightClick") return;
      try {
        shortcut = await (chrome.runtime as any).sendMessage({ message: "GET_SHORTCUT" });
      } catch {} // On the demo page, or after an update of the extension
    },
    /* The same as in content-script.ts */
    isFollowShortcut(e: KeyboardEvent) {
      const { activationKey } = storage;
      if (!e.isTrusted || !state.inZoom || activationKey == "rightClick") return false;
      if (e.keyCode != shortcut?.keyCode || shortcut[activationKey]) return false;
      const isCtrlAlt = !isAltGraph && e.getModifierState("AltGraph");
      return (["altKey", "ctrlKey", "shiftKey", "metaKey"] as const).every((key) => {
        const isPressed = e[key] || (isCtrlAlt && /alt|ctrl/.test(key));
        return isPressed == (shortcut![key] || key == activationKey);
      });
    },
    isHoldMode() {
      return storage.holdToZoom && !storage.scrollInZoom;
    },
    isScrollMode() {
      return storage.scrollInZoom && state.canScroll;
    },
    updateStorage<Key extends keyof ChromeStorage>(
      key: Key,
      value: ChromeStorage[Key]
    ) {
      storage[key] = value ?? defaultStorage[key]; // Empty after a reset
    },
  };
  const messenger = {
    createMessage(listener: MessageData["listener"], event: any) {
      event.isFrameEvent = true;
      this.propagateUp({ data: { listener, event } });
    },
    propagateUp({ data, source }: { data: MessageData; source?: WindowProxy }) {
      if (source && !frames.has(source)) frames.set(source, undefined);
      if (data.listener == "onFrameReady") {
        source?.postMessage(state, "*");
        return;
      }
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
      const isStart = newState.inZoom && !state.inZoom;
      state = newState;
      // Only one frame gets the keys
      if (isStart && document.hasFocus()) helpers.updateShortcut();
      utils.shareState(newState);
    },
    onMessage(e: MessageEvent) {
      if (helpers.isAbandoned()) return;
      const isFromParent = e.source == window.parent;
      // Messages of the page could otherwise circulate between frames forever
      if (e.data?.event?.isFrameEvent) {
        if (!isFromParent && e.source != window) messenger.propagateUp(e as any);
      } else if (isFromParent && e.data?.inZoom != undefined)
        messenger.propagateDown(e.data);
    },
  };
  const utils = {
    /* Yields the document and all open shadow roots */
    getRoots: function* getRoots(
      root: Document | ShadowRoot = document
    ): Generator<Document | ShadowRoot> {
      yield root;
      for (const { shadowRoot } of root.querySelectorAll("*"))
        if (shadowRoot) yield* getRoots(shadowRoot);
    },
    findFrame(source: WindowProxy) {
      let frame = frames.get(source);
      if (frame?.isConnected) return frame;
      for (const root of utils.getRoots())
        for (const el of root.querySelectorAll("frame, iframe"))
          if ((el as HTMLIFrameElement).contentWindow == source) {
            frame = el as HTMLElement;
            frames.set(source, frame);
            return frame;
          }
    },
    shareState(newState: typeof state) {
      const windows = new Set(frames.keys());
      for (const frame of document.querySelectorAll("frame, iframe")) {
        const { contentWindow } = frame as HTMLIFrameElement;
        if (contentWindow) windows.add(contentWindow);
      }
      for (const frameWindow of windows)
        try {
          if (frameWindow.closed) frames.delete(frameWindow);
          else frameWindow.postMessage(newState, "*");
        } catch {
          frames.delete(frameWindow); // Firefox throws if the frame was removed
        }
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

  const { signal } = abandoned;
  const capture = { capture: true, signal };
  const options = { ...capture, passive: false };
  function addListeners() {
    window.addEventListener("wheel", listeners.onWheel, options);
    /* Mouse events don't fire if the page cancels pointerdown, and pointerdown
    and pointerup don't fire while another button is pressed. */
    window.addEventListener("pointermove", listeners.onMousemove, capture);
    // Pointer events don't fire while something is dragged
    window.addEventListener("dragover", listeners.onMousemove, capture);
    window.addEventListener("pointerdown", listeners.onMousedown, capture);
    window.addEventListener("mousedown", listeners.onMousedown, capture);
    window.addEventListener("pointerup", listeners.onMouseup, capture);
    window.addEventListener("mouseup", listeners.onMouseup, capture);
    window.addEventListener("contextmenu", listeners.onContextmenu, capture);
    window.addEventListener("keydown", listeners.onKeydown, capture);
    window.addEventListener("keyup", listeners.onKeyup, capture);
    window.addEventListener("message", messenger.onMessage, { signal });
  }
  addListeners();
  // document.open() removes them. Adding the same ones twice does nothing.
  new MutationObserver(addListeners).observe(document, { childList: true });
  const event = { isFrameEvent: true };
  window.parent.postMessage({ listener: "onFrameReady", event }, "*");
}
