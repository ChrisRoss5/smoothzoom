/* Author: Kristijan Rosandić */

interface FixedElement {
  el: HTMLElement;
  top: number;
  left: number;
}
interface MeasuredElement extends FixedElement {
  width: string;
  height: string;
  padding: string;
  zoom: number;
}
interface TopLayerElement {
  el: HTMLElement;
  originX: number;
  originY: number;
  translateX: number;
  translateY: number;
  scale: number[];
  /* How much it moved because the scrollbars were hidden */
  shiftX: number;
  shiftY: number;
}
interface WheelStep {
  x: number;
  y: number;
  duration: number;
  /* Time of the first frame */
  start?: number;
  /* From 0 to 1 */
  progress: number;
}
interface ChangedStyle {
  original: string | null;
  properties: Map<string, string>;
  /* All values that were ever set, as "key: value" */
  history: Set<string>;
}

// The website is a copy of our own pages, which have the user's real options.
// Firefox doesn't have window.chrome here.
if (typeof chrome != "undefined" && chrome.runtime?.id && location.hostname == "zoom.k1k1.dev") {
  const openOwnPage = () => chrome.runtime.sendMessage({ message: "OPEN_OWN_PAGE" });
  // Chrome can load it before the user goes there, while another page is still open
  if ((document as any).prerendering)
    document.addEventListener("prerenderingchange", openOwnPage, { once: true });
  else openOwnPage();
  window.stop();
}

(() => {
  // E.g. if a page was still loading during the installation, see injectIntoOpenTabs()
  if ((document as any).hasSmoothZoom) return;
  (document as any).hasSmoothZoom = true;
  /* Ends all listeners, see isAbandoned(). The demo page never had an extension. */
  const abandoned = new AbortController();
  const isExtension = !!chrome.runtime?.id;
  let html = document.documentElement;
  const changedStyles = new Map<HTMLElement, ChangedStyle>();
  let targetEl = html;
  let screenshotEl: HTMLElement | undefined;
  /* The image inside of screenshotEl */
  let screenshotImg: HTMLElement | undefined;
  /* The one that the page will replace when it stands still, see leaveScreenshot() */
  let leavingEl: HTMLElement | undefined;
  /* Copies of the events while the picture was still moving, see scrollScreenshot() */
  let waitingWheels: WheelEvent[] = [];
  /* One of them, while the page gets it instead of the picture */
  let passedWheel: WheelEvent | undefined;
  /* Filters the page around the viewport, because a box-shadow can't do it */
  let backdropEl: HTMLElement | undefined;
  /* Keeps the end of the page in reach in Firefox, see resizeSpacer() */
  let spacerEl: HTMLElement | undefined;
  let zoomLevel = 0;
  let lastZoomOrigin = { x: 0, y: 0 };
  let lastScroll = { x: 0, y: 0 };
  /* The page gets shorter by the bottom margin of body, so it can scroll up */
  let scrollShift = { from: 0, to: 0 };
  let isTabPressed = false;
  let lastClickTime = -1e5;
  /* If another key was pressed along with the activation key, e.g. Ctrl + C */
  let isShortcut = false;
  /* Of "Always follow cursor", see isFollowShortcut() */
  let shortcut: Shortcut | null = null;
  /* If the last Alt key was AltGr */
  let isAltGraph = false;
  /* If Shift scrolled sideways, so its release keeps the zoom, see isZoomKept() */
  let isShiftScroll = false;
  /* The key was used for zooming, so its release still shouldn't open a menu */
  let isWheelIgnored = false;
  /* Wheel steps that are still moving the page, see glide() */
  let wheelSteps: WheelStep[] = [];
  /* Animations start this many ms ahead. Their first frame would otherwise still show
  the page as it was, so everything would start one frame later. */
  const headStart = 16;
  let glideFrame = 0;
  /* Updated on each wheel step and not in each frame, because it's slow */
  let scrollLimits = { x: { min: 0, max: 0 }, y: { min: 0, max: 0 } };
  let isPageLocked = { x: false, y: false };
  /* Chrome rounds the scroll position, so this is added to the next step */
  let scrollRest = { x: 0, y: 0 };
  /* The previous wheel event, and the element that it scrolled in the page */
  let lastWheel = { time: -1e5, x: 0, y: 0, nestedEl: null as Element | null };
  /* The last wheel event, see isGestureReady() */
  let gesture = { time: -1e5, isRegular: true, isReady: false };
  /* The wheelDelta of a single step, see getStepSize() */
  let wheelStep = { size: Infinity, ratio: 0 };
  /* When the audio device was used, see onMousemove() */
  let lastSoundTime = -1e5;
  /* How far the wheel moved the view from the cursor, see moveView() */
  let viewOffset = { x: 0, y: 0 };
  let lastCursor = { x: 0, y: 0 };
  let maxScroll = { x: 0, y: 0 };
  /* Where the content ended when the zoom started, see getScrollLimits() */
  let startBottom = 0;
  /* Page coordinates of the area inside html, which can have its own margin */
  let htmlOffset = { x: 0, y: 0 };
  /* In Firefox, clientLeft and clientTop of html don't include it */
  let htmlBorder = { x: 0, y: 0 };
  /* Its CSS zoom. Reading it after a change would first update the styles. */
  let htmlZoom = 1;
  /* If it had its own CSS transition when the zoom started. Not measured in fullscreen,
  or if a screenshot is zoomed. */
  let hasHtmlTransition = true;
  /* Space on the left of the viewport, with "scrollbar-gutter: both-edges" */
  let leftGutter = 0;
  /* While it's open, the service worker animates the icon in the toolbar. It
  closes on its own if the page is gone, so the icon can't get stuck. */
  let iconPort: chrome.runtime.Port | undefined;
  /* Steps of the wheel since then. Zooming out counts backwards. */
  let iconTurn = 0;
  let sentTurn = 0;
  let isIconUpdating = false;
  /* Values that are being picked in the popup and aren't saved yet */
  let preview: Partial<ChromeStorage> = {};
  /* Frames problem */
  const sharedState = {
    inZoom: false,
    isPreparingZoom: false,
    isExitingZoom: false,
    isRightClickPressed: false,
    inFullscreenZoom: false,
    /* False in fullscreen, where the wheel always zooms */
    canScroll: true,
    /* The key was released, but the zoom stays until its next release */
    isDoubleClick: false,
  };
  /* Frames that sent a message. This includes the ones in shadow roots, which
  can't be found with document.querySelectorAll(). */
  const frames = new Map<WindowProxy, HTMLElement | undefined>();
  /* The element that was fullscreen when the zoom started, or html */
  let fullscreenEl: HTMLElement;
  /* Elements with fixed position problem */
  let fixedElements: FixedElement[] = [];
  /* The document and its shadow roots, found when the zoom started */
  let roots: (Document | ShadowRoot)[] = [];
  let selectorCache = new WeakMap<
    Document | ShadowRoot,
    { signature: string; ruleCount: number; selectors?: string }
  >();
  /* Open modal dialogs and popovers. They are rendered above the page, so the
  zoom of html doesn't affect them and they have to be zoomed separately. */
  let topLayer: TopLayerElement[] = [];
  const { isFirefox } = thisBrowser;
  const extensionDOM = (chrome as any).dom;
  const topLayerSelector = [":modal:not(:fullscreen)", ":popover-open"]
    .filter((selector) => CSS.supports(`selector(${selector})`))
    .join(",");

  /* Setting CSS variables on html instead would recalculate the style of every
  element, which takes a second on large pages */
  const outlineSheet = new CSSStyleSheet();
  /* The position changes in each frame while scrolling, and then changing the
  stylesheet is also slow. Variables that aren't inherited are faster. */
  const outlinePosition = ["top", "left"].map((key) => {
    const name = "--smoothzoom-" + key;
    const syntax = "<length>";
    try {
      const options = { name, syntax, inherits: false, initialValue: "0px" };
      (CSS as any).registerProperty(options);
    } catch {} // Already registered, e.g. before the extension was updated
    return `${key}: var(${name}) !important;`;
  });
  const inherited = "--smoothzoom-top: inherit; --smoothzoom-left: inherit;";
  outlineSheet.insertRule(
    `:root[in-zoom][in-zoom]::before { ${inherited} ${outlinePosition.join(" ")} }`
  );
  // For the pseudo-elements of body, see freezePseudoElements()
  outlineSheet.insertRule(`:root[in-zoom][in-zoom] > body { ${inherited} }`, 1);

  /* Moves html while it scrolls, or while the zoom follows the cursor. It's paused and
  only holds the last values. Changing the style attribute in each frame instead would
  take 50 ms on pages with selectors like [style*="color"], e.g. on Wikipedia. */
  const htmlAnimation = new Animation(
    new KeyframeEffect(html, null, { duration: 1, fill: "both" })
  );
  /* Used by utils.ease() */
  const easing = new Animation(
    new KeyframeEffect(null, null, { duration: 1, easing: "ease", fill: "both" })
  );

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
    const wasHoldMode = helpers.isHoldMode();
    for (const key of Object.keys(changes))
      helpers.updateStorage(key as keyof ChromeStorage, changes[key].newValue);
    control.updateOutline();
    control.updateIcon();
    // Not after other changes, the page about 2.0 could be playing a sample
    if (changes.playSounds && !storage.playSounds) zoomSounds.close();
    if (state.inZoom || state.isPreparingZoom) helpers.applyInteractivity();
    // No key is held, so there is no release that would exit the zoom
    if (state.inZoom && !wasHoldMode && helpers.isHoldMode())
      control.exitZoom(true);
    // It could already stand still
    else if (state.inZoom) control.leaveScreenshot();
  });
  // In our own pages, the popup is in the same document
  const isOwnPage = /-extension:$/.test(location.protocol);
  if (isOwnPage || !chrome.runtime?.onConnect)
    window.addEventListener("preview-options", (e) =>
      control.previewOptions((e as CustomEvent).detail)
    );
  else
    chrome.runtime.onConnect.addListener((port) => {
      port.onMessage.addListener(control.previewOptions);
      port.onDisconnect.addListener(control.endPreview);
    });

  /* Functions */

  const listeners = {
    async onWheel(e: WheelEvent) {
      if (helpers.isAbandoned()) return;
      if (e.isTrusted === false) return; // Created by the page
      const isPressed = helpers.isZoomReady(e);
      const isReady = helpers.isGestureReady(e, isPressed);
      const isKeyPressed = isPressed && isReady;
      if (!(isReady || state.inZoom)) {
        // The page would scroll away from the screenshot
        if (state.isPreparingZoom) listeners.stopEvent(e);
        return;
      }
      // Chrome replaces the root of XML documents
      if (!html.isConnected || !html.style) return;
      if (helpers.isScrollMode()) {
        if (!isReady) {
          if (screenshotEl) return control.scrollScreenshot(e);
          return control.listenLast(); // The page scrolls instead
        }
        // Stay in zoom when the key is released
        if (isKeyPressed && !helpers.isZoomKept()) state.isDoubleClick = false;
      }
      listeners.stopEvent(e, true);
      if (state.isPreparingZoom || state.isExitingZoom) return;
      // The key was released in another window
      if (state.inZoom && !isKeyPressed && helpers.isHoldMode())
        return control.exitZoom(true);
      if (isReady && !isPressed) return;
      const zoomDelta = helpers.getZoomDelta(e);
      if (!zoomDelta) return; // Sideways
      const isStart = !state.inZoom;
      if (isStart) {
        if (storage.noZoomOut && zoomDelta > 0) {
          isWheelIgnored = true;
          return;
        }
        // Before the page is measured, which can take a while
        control.playSound(helpers.getSoundSteps(e), helpers.getNextLevel(e));
        try {
          await control.prepareZoom(zoomDelta > 0);
        } catch (error) {
          // Zoom and the context menu would otherwise stay blocked
          control.disableZoom();
          state.isPreparingZoom = false;
          throw error;
        }
        // The key was released before the screenshot was ready
        if (state.isDoubleClick && helpers.isHoldMode())
          return control.exitZoom(true);
      }
      control.scale(e, isStart);
      control.leaveScreenshot();
      if (isStart) control.updateShortcut();
    },
    onMousemove(e: MouseEvent) {
      if ((e as PointerEvent).pointerType == "touch") return;
      if (helpers.isReleaseMissed(e)) {
        // It can also just arrive later than this event
        if (state.isRightClickPressed)
          listeners.onMouseup({ button: 2 } as MouseEvent);
        else if (helpers.isHoldMode())
          control.exitZoom(true);
        else if (!state.isExitingZoom) state.isDoubleClick = true; // As if released
      }
      if (!state.inZoom || state.isExitingZoom) return;
      // After a pause, the wheel often turns after the cursor moved
      if (performance.now() - lastSoundTime > 5000) control.prepareSound(10);
      if (!storage.alwaysFollowCursor) return;
      control.followCursor(e);
      control.zoomTopLayer("none");
    },
    onMousedown(e: MouseEvent) {
      if (e.isTrusted === false) return;
      isWheelIgnored = false;
      if (e.button != 2) return;
      if (!state.isRightClickPressed) state.isRightClickPressed = true;
      if (storage.activationKey == "rightClick") control.prepareSound();
    },
    onMouseup(e: MouseEvent) {
      if (e.isTrusted === false) return;
      if (e.type == "mouseup") listeners.hideRelease(e);
      if (!(state.isRightClickPressed && e.button == 2)) return;
      state.isRightClickPressed = false;
      if (storage.activationKey != "rightClick") return;
      // Using sleep to allow onContextmenu() before state.inZoom == false. With 0,
      // it would continue before the next event if the transition is also 0.
      if (state.inZoom) utils.sleep(1).then(() => control.exitZoom());
      else if (state.isPreparingZoom) state.isDoubleClick = true;
    },
    /* Some pages open their own menu here instead of on contextmenu, e.g. Google
    Maps. They still get the event on html, because it can end dragging. */
    hideRelease(e: MouseEvent) {
      if (e.button != 2 || storage.activationKey != "rightClick") return;
      listeners.stopEvent(e);
      if (e.defaultPrevented) html.dispatchEvent(new MouseEvent(e.type, e));
    },
    async onContextmenu(e: Event) {
      if (storage.activationKey != "rightClick") return;
      listeners.stopEvent(e);
      await utils.sleep(1); // Until the page had a chance to prevent it
      // On Mac and Linux, the button is still pressed, but the menu gets its
      // release. The next wheel would zoom on its own.
      if (!e.defaultPrevented) state.isRightClickPressed = false;
    },
    onKeydown(e: KeyboardEvent) {
      if (!e.repeat) isWheelIgnored = isShiftScroll = false;
      if (!e.repeat && helpers.isZoomOver(e)) control.prepareSound();
      isTabPressed = e.key == "Tab";
      isShortcut = !helpers.isZoomOver(e);
      if (/^Alt/.test(e.key)) isAltGraph = e.key == "AltGraph";
      if (helpers.isFollowShortcut(e)) {
        listeners.stopEvent(e);
        if (!e.repeat) control.toggleFollowing();
        return;
      }
      const isModifier = /^(Alt|AltGraph|Control|Meta|Shift)$/.test(e.key);
      if (isModifier && !e.repeat && state.inZoom) control.updateShortcut();
      if (!isModifier) control.stopGlide(); // The key can scroll the page
    },
    /* The key was pressed in a frame */
    onPrepareSound() {
      isShiftScroll = false;
      control.prepareSound();
    },
    onShiftScroll() {
      isShiftScroll = true;
    },
    /* Links can scroll the page */
    onClick(e: MouseEvent) {
      control.stopGlide();
      lastClickTime = e.timeStamp;
    },
    /* Chrome measures the distance on the zoomed page, so it scrolls too far. It
    also happens when going back, but then it restores the scroll position. */
    onHashchange(e: Event) {
      if (!state.inZoom || state.isExitingZoom) return;
      if (e.timeStamp - lastClickTime > 500) return;
      if (!helpers.isScrollMode() || targetEl != html) return;
      const el = document.querySelector(":target");
      if (!el || fixedElements.some((fixed) => fixed.el.contains(el))) return;
      control.followPage();
      const { scrollMarginTop } = getComputedStyle(el);
      const { scrollPaddingTop } = getComputedStyle(html);
      const margin =
        (parseFloat(scrollMarginTop) || 0) + (parseFloat(scrollPaddingTop) || 0);
      const distance = el.getBoundingClientRect().top / (1 + zoomLevel) - margin;
      window.scrollTo({ top: window.scrollY + distance });
    },
    async onKeyup(e: KeyboardEvent) {
      isTabPressed = false;
      if (helpers.isFollowShortcut(e)) return listeners.stopEvent(e);
      // It would open the menu of the browser
      if (e.key == "Alt" && helpers.isZoomKept()) return listeners.stopEvent(e);
      if (!helpers.isZoomOver(e)) return;
      if (isShiftScroll && helpers.isZoomKept()) {
        isShiftScroll = false;
        return;
      }
      const { isFrameEvent, isFrameShortcut } = e as any;
      const isIgnored = isFrameEvent ? isFrameShortcut : isShortcut;
      if (state.inZoom && isIgnored && !helpers.isHoldMode()) {
        state.isDoubleClick = true; // The next release exits the zoom
        return;
      }
      listeners.stopEvent(e);
      if (state.inZoom) control.exitZoom();
      else if (state.isPreparingZoom) state.isDoubleClick = true;
    },
    onScroll(e: Event) {
      if (!state.inZoom || targetEl != html) return;
      if (e.target != document) return control.endPageScroll(e.target);
      if (helpers.isScrollMode() && !state.isExitingZoom) {
        control.followPage();
        return;
      }
      // Firefox also sends it if only the styles of html change. The page would react
      // to the zoomed positions, e.g. highlight another chapter.
      const { x, y } = lastScroll;
      if (isFirefox && window.scrollX == x && window.scrollY == y)
        return e.stopImmediatePropagation();
      // The zoomed page is wider, so scrollIntoView() can also scroll sideways
      const excess = Math.abs(window.scrollX) - maxScroll.x;
      if (excess > 0) control.undoScroll();
      helpers.stopHtmlAnimation();
      control.moveOutline();
      lastScroll = { x: window.scrollX, y: window.scrollY };
    },
    /* Runs after listeners of the page, which can use the wheel on their own */
    onScrollWheel(e: WheelEvent) {
      const isPassed = e == passedWheel;
      if (e.isTrusted === false && !isPassed) return; // Created by the page
      if (!state.inZoom || state.isExitingZoom || !helpers.isScrollMode())
        return;
      if (e.defaultPrevented || e.ctrlKey) return;
      const { timeStamp: time, clientX: x, clientY: y } = e;
      // Chrome keeps scrolling the same element until the wheel or the cursor
      // moves away from it, even if another one ends up under the cursor
      const isSameScroll =
        time - lastWheel.time < 500 &&
        Math.hypot(x - lastWheel.x, y - lastWheel.y) < 10;
      const isBodyScroller = helpers.isBodyScroller() && helpers.getPageLock().y;
      if (!isSameScroll || isBodyScroller)
        lastWheel = { time, x, y, nestedEl: helpers.getNestedScroller(e) };
      lastWheel.time = time;
      if (lastWheel.nestedEl) {
        // Browsers only do it for their own events
        if (isPassed) control.scrollNested(e, lastWheel.nestedEl);
        return;
      }
      // Chrome already started to scroll the page, e.g. before the zoom
      if (!e.cancelable && !isBodyScroller) return;
      control.scrollView(e);
    },
    /* Chrome scrolls to focused elements that are out of view before this event,
    e.g. when a page focuses its chat, which would move the view away */
    onFocus(e: Event) {
      if (!state.inZoom || targetEl != html) return;
      const el = e.composedPath()[0];
      if (!(el instanceof HTMLElement)) return;
      // Fixed elements are always in view, so the page never has to scroll
      let parent: HTMLElement | null = el;
      while (parent && getComputedStyle(parent).position != "fixed")
        parent = parent.parentElement;
      const isField =
        /^(INPUT|TEXTAREA)$/.test(el.nodeName) || el.isContentEditable;
      const isLocked =
        !helpers.isScrollMode() && !state.isExitingZoom && !isTabPressed;
      if (parent || (isField && isLocked)) control.undoScroll();
    },
    /* Handles fixed elements that appear or change while zoomed */
    onMutation(records: MutationRecord[]) {
      if (!state.inZoom || state.isExitingZoom) return;
      // E.g. when a router replaces all attributes of html
      const isReplaced = zoomLevel && !html.style.transform;
      if (isReplaced || !html.hasAttribute("in-zoom"))
        return control.stopZoom();
      const elements = new Set<HTMLElement>();
      const trees = new Set<Element>();
      const isBlock = (style: string | null) =>
        /transform|filter|perspective|contain|will-change/.test(style || "");
      let isTopLayerChanged = false;
      for (const record of records) {
        const { type, target, addedNodes, attributeName, oldValue } = record;
        if (attributeName == "open") isTopLayerChanged = true;
        const el = target as HTMLElement;
        if (type == "childList") {
          for (const node of addedNodes)
            if (node instanceof Element && node != backdropEl) trees.add(node);
          // Ones at the bottom have to grow upwards, e.g. lists of messages
          const parents = fixedElements
            .map((fixed) => fixed.el)
            .filter((fixedEl) => fixedEl.contains(target))
            .filter((fixedEl) => fixedEl.style.height == "auto");
          for (const fixedEl of control.unfreeze(parents)) elements.add(fixedEl);
        } else if (attributeName == "style") {
          // Its children can be fixed too, e.g. in modals shown by jQuery
          const wasHidden = /display:\s*none/.test(oldValue || "");
          if (wasHidden && el.style.display != "none") trees.add(el);
          if (!changedStyles.has(el)) elements.add(el);
          else if (
            fixedElements.some((fixed) => fixed.el == el) &&
            helpers.isStyleReplaced(el)
          )
            // E.g. a header that returns, or a section that isn't pinned anymore
            control.unfreeze([el]).forEach((fixedEl) => elements.add(fixedEl));
          // Their containing block could have changed
          const current = el.getAttribute("style");
          if (el != html && isBlock(oldValue) != isBlock(current))
            control
              .unfreeze(helpers.getFixedInside(el))
              .forEach((fixedEl) => elements.add(fixedEl));
        } else if (el == html || el == document.body) {
          for (const fixedEl of helpers.getFixedElements(roots))
            elements.add(fixedEl);
        } else {
          if (el != targetEl && changedStyles.has(el)) {
            helpers.restoreStyle(el);
            fixedElements = fixedElements.filter((fixed) => fixed.el != el);
            topLayer = topLayer.filter((known) => known.el != el);
            isTopLayerChanged = true;
          }
          // Their containing block could have changed
          for (const { el: child } of fixedElements)
            if (child != el && el.contains(child)) helpers.restoreStyle(child);
          fixedElements = fixedElements.filter((fixed) =>
            changedStyles.has(fixed.el)
          );
          trees.add(el);
        }
      }
      for (const el of trees) {
        if (!el.isConnected) continue; // Already removed again
        let parent = el.parentElement;
        while (parent && !trees.has(parent)) parent = parent.parentElement;
        if (parent) continue; // Already included
        elements.add(el as HTMLElement);
        const root = el.getRootNode() as Document | ShadowRoot;
        for (const child of helpers.queryFixed(root, el)) elements.add(child);
        // Custom elements that appeared can have fixed elements inside
        const appeared = [];
        for (const child of [el, ...el.querySelectorAll("*")]) {
          const shadowRoot = utils.getShadowRoot(child);
          if (shadowRoot && !roots.includes(shadowRoot))
            appeared.push(...utils.getRoots(shadowRoot));
        }
        if (!appeared.length) continue;
        appeared.forEach(control.observe);
        roots.push(...appeared);
        for (const child of helpers.getFixedElements(appeared))
          elements.add(child);
      }
      if (isTopLayerChanged) listeners.onToggle();
      control.freezeAppeared(elements);
    },
    /* Elements that slide in were measured at the start of their animation */
    onAnimationend({ target }: Event) {
      if (!state.inZoom || state.isExitingZoom) return;
      const el = target as HTMLElement;
      if (topLayer.some((known) => known.el == el)) control.remeasureTopLayer();
      if (!fixedElements.some((fixed) => fixed.el == el)) return;
      helpers.restoreStyle(el);
      fixedElements = fixedElements.filter((fixed) => fixed.el != el);
      control.freezeAppeared([el]);
    },
    /* E.g. when Escape is pressed while zoomed */
    onFullscreenchange() {
      if (!state.inZoom || helpers.getFullscreenEl() == fullscreenEl) return;
      control.stopZoom();
    },
    /* A dialog or popover was opened or closed */
    onToggle() {
      if (!state.inZoom || state.isExitingZoom || targetEl != html) return;
      control.updateTopLayer();
      control.zoomTopLayer("none");
    },
    onResize() {
      control.resizeBackdrop();
    },
    onBeforeprint() {
      if (state.inZoom) control.stopZoom();
    },
    /* E.g. after document.open(), or when the page replaces its root */
    onRootReplaced() {
      addListeners();
      const { documentElement } = document;
      if (!documentElement || documentElement == html) return;
      if (state.inZoom) control.stopZoom();
      targetEl = html = documentElement;
      (htmlAnimation.effect as KeyframeEffect).target = html;
    },
    /* The page can be shown again later in the same state, by going back */
    onPagehide() {
      if (state.inZoom) control.stopZoom();
      state.isRightClickPressed = false;
    },
    /* The page can stay zoomed in the background, but nobody sees its icon */
    onVisibilitychange() {
      control.updateIcon();
    },
    onStopZoom() {
      control
        .exitZoom(true)
        .then(() => window.dispatchEvent(new Event("zoom-stopped")));
    },
    onMessage({ data, source }: { data: MessageData; source?: WindowProxy }) {
      if (!data?.event?.isFrameEvent || !source || helpers.isAbandoned()) return;
      // Pages can send messages too
      const isAllowed =
        /^on(Wheel|Mousemove|Mousedown|Mouseup|Keyup|PrepareSound|ShiftScroll|FrameReady)$/;
      if (!isAllowed.test(data.listener)) return;
      if (!frames.has(source)) frames.set(source, undefined);
      if (data.listener == "onFrameReady") {
        source.postMessage(sharedState, "*");
        return;
      }
      if (/onWheel|onMousemove/.test(data.listener)) {
        const frame = utils.findFrame(source);
        if (!frame) return;
        Object.assign(data.event, helpers.getFrameCursor(frame, data.event));
      }
      listeners[data.listener](data.event);
    },
    onStateChange(target: typeof sharedState, key: string, value: boolean) {
      if (target[key as keyof typeof target] == value) return true;
      target[key as keyof typeof target] = value;
      utils.shareState(target);
      control.updateIcon();
      return true;
    },
    stopEvent(e: Event, force?: boolean) {
      if ((e as any).isFrameEvent) return;
      const { inZoom, isPreparingZoom, isExitingZoom } = state;
      const isActive = inZoom || isPreparingZoom || isExitingZoom;
      if (isActive || isWheelIgnored || force) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
  };
  const control = {
    async prepareZoom(isZoomOut: boolean) {
      state.isPreparingZoom = true;
      // Around a smaller picture, the page would change when it replaces the picture
      const isUseful = !(isZoomOut && storage.screenshotOnlyMoving);
      // SVG documents can't contain it
      const hasScreenshot =
        storage.useScreenshot && isUseful && html instanceof HTMLElement;
      if (hasScreenshot) await control.createScreenshot();
      fullscreenEl = helpers.getFullscreenEl();
      state.canScroll = fullscreenEl == html;
      helpers.applyInteractivity();
      if (!hasScreenshot) control.enableZoom();
      state.isPreparingZoom = false;
      state.inZoom = true;
    },
    enableZoom() {
      if (fullscreenEl == html) return control.enablePageZoom();
      state.inFullscreenZoom = true;
      targetEl = fullscreenEl;
      helpers.applyOutline();
    },
    enablePageZoom() {
      // Measured before the scrollbars get hidden, because that moves elements
      scrollRest = { x: 0, y: 0 };
      viewOffset = { x: 0, y: 0 };
      roots = utils.getRoots();
      htmlZoom = utils.getCSSZoom(html);
      selectorCache = new WeakMap(); // Styles could have changed in the meantime
      const measured = control.measureFixedElements(
        helpers.getFixedElements(roots)
      );
      const topLayerBefore = helpers.getTopLayer().map(control.measureTopLayer);
      control.freezePseudoElements();
      const { scrollY } = window;
      const scroller = document.scrollingElement || html;
      maxScroll = {
        x: scroller.scrollWidth - scroller.clientWidth,
        y: scroller.scrollHeight - scroller.clientHeight,
      };
      const { x, y } = utils.getHTMLScrollbarsWidth();
      const reserved = helpers.getReservedSpace();
      const isReserved = reserved.x >= 1 || reserved.y >= 1;
      const htmlStyle = getComputedStyle(html);
      const { width, marginLeft, marginRight, direction } = htmlStyle;
      // Elements at the bottom of the page can be positioned relative to it
      const isPositioned = htmlStyle.position != "static";
      hasHtmlTransition = /[1-9]/.test(htmlStyle.transitionDuration);
      // Another height would change the scale of an SVG file
      const isSVG = html instanceof SVGElement;
      const height = isPositioned || isSVG
        ? htmlStyle.height
        : "calc(100vh - " + (isReserved ? y - reserved.y : y) + "px)";
      // In right-to-left pages, content would move by the hidden scrollbar
      const isMoved = direction == "rtl" && !isReserved;
      const right = parseFloat(marginRight) + (isMoved ? x : 0);
      // If not visible, body scrolls on its own and has to keep its scrollbar
      const isBodyScroller = htmlStyle.overflowY != "visible";
      const top = html.getBoundingClientRect().top + scrollY;
      htmlBorder = {
        x: parseFloat(htmlStyle.borderLeftWidth) || 0,
        y: parseFloat(htmlStyle.borderTopWidth) || 0,
      };
      const isContentBox = htmlStyle.boxSizing == "content-box";
      const edges = isContentBox
        ? html.offsetHeight - parseFloat(htmlStyle.height)
        : 0;
      const pageHeight = maxScroll.y + window.innerHeight - (isReserved ? y : 0);
      const bottom = (pageHeight - top) / htmlZoom - edges;
      const isBothEdges = /both/.test((htmlStyle as any).scrollbarGutter);
      const start = html.getBoundingClientRect().left + window.scrollX;
      const gutter = isBothEdges ? start - parseFloat(marginLeft) : 0;
      leftGutter = isReserved ? gutter : 0;
      const left = parseFloat(marginLeft) + gutter - leftGutter;
      if (isReserved) control.keepScrollbars();
      helpers.setStyleProperty("width", width);
      helpers.setStyleProperty("margin-left", left + "px");
      helpers.setStyleProperty("margin-right", right + "px");
      helpers.setStyleProperty("height", height);
      // It isn't scaled, so the end of the page stays in reach. Otherwise, Chrome
      // would scroll up when the page gets shorter, e.g. when zooming out.
      if (maxScroll.y >= 1)
        helpers.setStyleProperty(
          "margin-bottom",
          `max(0px, ${bottom}px - (${height}))`
        );
      control.addSpacer();
      html.setAttribute("in-zoom", isBodyScroller ? "body-scroller" : "");
      // Resizing html would snap to a different position
      helpers.setStyleProperty("scroll-snap-type", "none");
      // Everything until here changes the page, and the rest measures it only once,
      // because large pages take 40 ms to update their styles
      fixedElements = control.freezeFixedElements(measured);
      const rect = html.getBoundingClientRect();
      htmlOffset = {
        x: rect.left + window.scrollX + htmlBorder.x,
        y: rect.top + window.scrollY + htmlBorder.y,
      };
      lastScroll = { x: window.scrollX, y: window.scrollY };
      scrollShift = { from: scrollY, to: window.scrollY };
      startBottom = helpers.getContentBottom();
      const outline = helpers.getOutlinePosition();
      const positions = helpers.getFixedPositions();
      topLayer = topLayerBefore.map((before) => {
        const after = control.measureTopLayer(before.el);
        const shiftX = before.originX - after.originX;
        const shiftY = before.originY - after.originY;
        return { ...after, shiftX, shiftY };
      });
      control.moveOutline(outline);
      helpers.applyOutline();
      control.moveFixedElements(positions);
      for (const root of roots) control.observe(root == document ? html : root);
    },
    /* Makes them invisible instead of hiding them, so they still take space */
    keepScrollbars() {
      const { body } = document;
      const { overflowX, overflowY } = getComputedStyle(html);
      const isVisible = overflowX == "visible" && overflowY == "visible";
      // Chrome uses the overflow of body if html doesn't have its own
      const scroller = isVisible && body ? body : html;
      // The zoomed page is wider, so it would get another scrollbar
      const isWide = maxScroll.x >= 1;
      const isHidden = !isWide && getComputedStyle(scroller).overflowX != "scroll";
      // It's inherited, so this keeps the ones inside of the page visible
      const { scrollbarColor } = (body ? getComputedStyle(body) : {}) as any;
      if (isHidden) helpers.setStyleProperty("overflow-x", "hidden", scroller);
      if (body) helpers.setStyleProperty("scrollbar-color", scrollbarColor, body);
      html.setAttribute("keep-scrollbars", "");
      control.colorScrollbars();
    },
    /* The custom background can't cover the space of the scrollbars */
    colorScrollbars() {
      if (!html.hasAttribute("keep-scrollbars")) return;
      const isShown = helpers.getOptions().customBackground && zoomLevel < 0;
      const track = isShown ? helpers.getBackgroundColor() : "transparent";
      helpers.setStyleProperty("scrollbar-color", "transparent " + track, html);
    },
    observe(root: Node) {
      observer.observe(root, {
        subtree: true,
        childList: true,
        attributeOldValue: true,
        attributeFilter: ["class", "style", "hidden", "open"],
      });
    },
    unfreeze(elements: HTMLElement[]) {
      for (const el of elements) helpers.restoreStyle(el);
      fixedElements = fixedElements.filter(({ el }) => !elements.includes(el));
      return elements;
    },
    freezeAppeared(elements: Iterable<HTMLElement>) {
      const appeared = [...elements].filter(
        (el) => el.isConnected && !changedStyles.has(el) && helpers.isFixed(el)
      );
      if (!appeared.length) return;
      // Transitions would otherwise be measured halfway
      for (const el of appeared)
        helpers.setStyleProperty("transition", "none", el);
      const measured = control.measureFixedElements(appeared);
      fixedElements.push(...control.freezeFixedElements(measured));
      control.moveFixedElements();
    },
    measureFixedElements(elements: HTMLElement[]): MeasuredElement[] {
      return elements.map((el) => {
        const style = getComputedStyle(el);
        let { width, height } = style;
        const { padding } = style;
        if (style.boxSizing == "content-box") {
          // The computed size doesn't include the scrollbars
          const { borderLeftWidth, borderRightWidth } = style;
          const { borderTopWidth, borderBottomWidth } = style;
          const { offsetWidth, offsetHeight, clientWidth, clientHeight } = el;
          const x = parseFloat(borderLeftWidth) + parseFloat(borderRightWidth);
          const y = parseFloat(borderTopWidth) + parseFloat(borderBottomWidth);
          width = `calc(${width} + ${offsetWidth - clientWidth - x}px)`;
          height = `calc(${height} + ${offsetHeight - clientHeight - y}px)`;
        }
        // Otherwise, children with a percentage height would start to use it
        if (helpers.isAutoHeight(el)) height = "auto";
        const zoom = utils.getCSSZoom(el);
        return { el, ...helpers.getViewportOffset(el), width, height, padding, zoom };
      });
    },
    /* Locks the size and finds top and left values that keep each element where
    it was, regardless of its margin and transform */
    freezeFixedElements(measured: MeasuredElement[]): FixedElement[] {
      for (const { el, top, left, width, height, padding, zoom } of measured) {
        helpers.setStyleProperty("transition", "none", el);
        helpers.setStyleProperty("width", width, el);
        helpers.setStyleProperty("height", height, el);
        // Percentages would resolve differently once the page is transformed
        helpers.setStyleProperty("min-width", "0", el);
        helpers.setStyleProperty("max-width", "none", el);
        helpers.setStyleProperty("min-height", "0", el);
        helpers.setStyleProperty("max-height", "none", el);
        helpers.setStyleProperty("padding", padding, el);
        helpers.setStyleProperty("margin", "0", el);
        helpers.setStyleProperty("right", "auto", el);
        helpers.setStyleProperty("bottom", "auto", el);
        helpers.setStyleProperty("top", top / zoom + "px", el);
        helpers.setStyleProperty("left", left / zoom + "px", el);
      }
      // Once the page is transformed, elements aren't positioned in the viewport
      const gutter = helpers.isTransformed() ? 0 : leftGutter;
      return measured.map(({ el, top, left }) => {
        const rect = helpers.getViewportOffset(el);
        // Elements hidden below the viewport are parked above the page, where they
        // can't be scrolled to
        // Ones that appear while zoomed could be about to slide in
        const isBelow = !helpers.isTransformed() && top >= window.innerHeight;
        if (isBelow && !helpers.isContentVisible(el, top))
          return { el, top: -1e5, left: 0 };
        return { el, top: 2 * top - rect.top, left: 2 * left - rect.left + gutter };
      });
    },
    /* Starts zooming opened elements, and stops zooming closed ones */
    updateTopLayer() {
      // Popovers that open while zoomed are placed next to the zoomed button by
      // the page, so they keep their size
      const elements = helpers
        .getTopLayer()
        .filter(
          (el) =>
            el.matches(":modal") || topLayer.some((known) => known.el == el)
        );
      for (const { el } of topLayer)
        if (!elements.includes(el)) helpers.restoreStyle(el);
      topLayer = elements.map(
        (el) =>
          topLayer.find((known) => known.el == el) ||
          control.measureTopLayer(el)
      );
    },
    remeasureTopLayer() {
      if (!topLayer.length) return;
      topLayer = topLayer.map(({ el, shiftX, shiftY }) => ({
        ...control.measureTopLayer(el),
        shiftX,
        shiftY,
      }));
      control.zoomTopLayer("none");
    },
    measureTopLayer(el: HTMLElement): TopLayerElement {
      helpers.setStyleProperty("transition", "none", el);
      const { style } = el;
      const current = style.cssText;
      // Without our own values, because it can be already zoomed
      for (const key of ["translate", "scale"]) {
        const original = changedStyles.get(el)!.original || "";
        const originalStyle = utils.createStyle();
        originalStyle.cssText = original;
        const value = originalStyle.getPropertyValue(key);
        const priority = originalStyle.getPropertyPriority(key);
        style.setProperty(key, value, priority);
      }
      const computed = getComputedStyle(el);
      const [x, y] = computed.transformOrigin.split(" ").map(parseFloat);
      const ownScale = (computed as any).scale;
      const scale = /\d/.test(ownScale)
        ? ownScale.split(" ").map(parseFloat)
        : [1];
      for (const key of ["transform", "rotate", "scale"])
        style.setProperty(key, "none", "important");
      const translated = el.getBoundingClientRect();
      style.setProperty("translate", "none", "important");
      const rect = el.getBoundingClientRect();
      style.cssText = current;
      return {
        el,
        originX: rect.left + x,
        originY: rect.top + y,
        translateX: translated.left - rect.left,
        translateY: translated.top - rect.top,
        scale,
        shiftX: 0,
        shiftY: 0,
      };
    },
    /* Uses translate and scale, so that the element can keep its transform */
    zoomTopLayer(transition?: "none") {
      if (!topLayer.length || targetEl != html) return;
      const zoom = 1 + zoomLevel;
      const cursorX = lastZoomOrigin.x - window.scrollX;
      const cursorY = lastZoomOrigin.y - window.scrollY;
      const animated = helpers.getTransition("translate", "scale");
      for (const { el, originX, originY, ...own } of topLayer) {
        const x = (zoom - 1) * (originX - cursorX) + zoom * (own.translateX + own.shiftX);
        const y = (zoom - 1) * (originY - cursorY) + zoom * (own.translateY + own.shiftY);
        const scale = own.scale.map((value) => value * zoom).join(" ");
        helpers.setStyleProperty(
          "transition",
          transition || animated,
          el
        );
        helpers.setStyleProperty("translate", `${x}px ${y}px`, el);
        helpers.setStyleProperty("scale", scale, el);
      }
    },
    previewOptions(changes: Partial<ChromeStorage>) {
      preview = { ...preview, ...changes };
      control.updateOutline();
    },
    /* The popup was closed. It could have saved a value just before that, so
    the last saved one is read again instead of going back to the known one. */
    endPreview() {
      void chrome.runtime.lastError; // E.g. the page went into the bfcache
      const ended = preview;
      chrome.storage.sync.get(null, (response) => {
        storage = { ...storage, ...(response as ChromeStorage) };
        if (preview == ended) preview = {};
        control.updateOutline();
      });
    },
    updateOutline() {
      // Saved or canceled. Until then, the old value would show up for a moment.
      for (const key of Object.keys(preview) as (keyof ChromeStorage)[])
        if (preview[key] == storage[key]) delete preview[key];
      // Empty after the zoom ends, and before it starts
      if (!changedStyles.has(targetEl)) return;
      helpers.applyOutline();
      control.resizeBackdrop();
      control.colorScrollbars();
    },
    /* Creates or removes it, depending on the options */
    updateBackdrop() {
      const filter = helpers.getBackdropFilter();
      // SVG documents can't contain it. In fullscreen, the page isn't visible.
      const isPossible = html instanceof HTMLElement && !state.inFullscreenZoom;
      if (!filter || !isPossible) return control.removeBackdrop();
      if (!backdropEl?.isConnected) {
        backdropEl?.remove();
        backdropEl = document.createElement("smoothzoom-background");
        const zIndex = screenshotImg ? -1 : 2147483646; // Below the outline
        // Without "contain", it would extend the scrollable area
        backdropEl.style.cssText = `
          all: initial !important;
          --smoothzoom-top: inherit;
          --smoothzoom-left: inherit;
          position: absolute !important;
          top: var(--smoothzoom-top) !important;
          left: var(--smoothzoom-left) !important;
          width: 100vw !important;
          height: 100vh !important;
          z-index: ${zIndex} !important;
          contain: layout !important;
          pointer-events: none !important;
        `;
        const filterEl = document.createElement("div");
        filterEl.style.position = "absolute";
        backdropEl.attachShadow({ mode: "open" }).appendChild(filterEl);
        (screenshotImg?.parentNode || html).appendChild(backdropEl);
        control.resizeBackdrop();
      }
      const filterEl = backdropEl.shadowRoot!.firstChild as HTMLElement;
      filterEl.style.setProperty("backdrop-filter", filter);
    },
    /* Firefox doesn't count the bottom margin of html, so the page would scroll up
    at its end when it gets shorter */
    addSpacer() {
      if (!isFirefox || maxScroll.y < 1 || !(html instanceof HTMLElement)) return;
      spacerEl = document.createElement("smoothzoom-spacer");
      spacerEl.style.cssText = `
        all: initial !important;
        position: absolute !important;
        top: 0 !important;
        width: 1px !important;
        pointer-events: none !important;
      `;
      control.resizeSpacer();
      html.appendChild(spacerEl);
    },
    /* It gets scaled too, and has to reach the same point */
    resizeSpacer(isZoomingIn?: boolean) {
      if (!spacerEl) return;
      const { style } = spacerEl;
      const bottom = maxScroll.y + window.innerHeight;
      const scale = htmlZoom * Math.min(1, 1 + zoomLevel);
      // Until the page stops moving, the old size is still needed
      const delay = isZoomingIn ? helpers.getDuration() : 0;
      style.setProperty("transition", `height 0s ${delay}ms`, "important");
      style.setProperty("height", bottom / scale + "px", "important");
    },
    removeBackdrop() {
      backdropEl?.remove();
      backdropEl = undefined;
    },
    /* Chrome can't cut a hole in an area much bigger than the window, so it's
    only as big as the window can show at the current zoom level */
    resizeBackdrop(isZoomingIn?: boolean) {
      if (!backdropEl) return;
      const { style } = backdropEl.shadowRoot!.firstChild as HTMLElement;
      // Until the page stops moving, the old size is still needed
      const transition = `all 0s ${helpers.getDuration()}ms`;
      style.transition = isZoomingIn ? transition : "none";
      style.visibility = zoomLevel < 0 ? "visible" : "hidden";
      if (zoomLevel >= 0) return;
      const size = 1.02 * (1 / (1 + zoomLevel) - 1);
      style.setProperty("inset", -100 * size + "%");
      if (screenshotImg) return; // It covers the middle on its own
      const { offsetWidth: width, offsetHeight: height } = backdropEl;
      const radius = helpers.getCornerRadius();
      const hole = utils.getHolePath(width, height, size, radius);
      style.setProperty("clip-path", `path(evenodd, "${hole}")`);
    },
    moveOutline({ top, left } = helpers.getOutlinePosition()) {
      helpers.addOutlineSheet();
      helpers.setStyleProperty("--smoothzoom-top", top + "px", html);
      helpers.setStyleProperty("--smoothzoom-left", left + "px", html);
    },
    /* Backgrounds are often made with these. They become fixed to the page
    instead of the viewport, but can't have inline styles. */
    freezePseudoElements() {
      while (outlineSheet.cssRules.length > 2) outlineSheet.deleteRule(2);
      const { body } = document;
      if (!body) return;
      const { transform, filter } = getComputedStyle(body);
      const isContainingBlock = transform != "none" || filter != "none";
      for (const [el, pseudo, selector] of [
        [html, "::after", ""],
        [body, "::before", " > body"],
        [body, "::after", " > body"],
      ] as const) {
        const { content, position, translate } = getComputedStyle(el, pseudo) as any;
        if (content == "none" || position != "fixed") continue;
        if (translate != "none" || (el == body && isContainingBlock)) continue;
        outlineSheet.insertRule(
          `:root[in-zoom][in-zoom]${selector}${pseudo} {
            ${inherited}
            translate: var(--smoothzoom-left) var(--smoothzoom-top) !important;
            transition: none !important;
          }`,
          outlineSheet.cssRules.length
        );
      }
    },
    moveFixedElements(positions = helpers.getFixedPositions()) {
      for (const { el, top, left } of positions) {
        helpers.setStyleProperty("top", top + "px", el);
        helpers.setStyleProperty("left", left + "px", el);
      }
    },
    /* The zoomed page and its outline extend the scrollable area, which would
    make it scroll endlessly. Content loaded while zoomed raises the limit. */
    undoScroll() {
      const { x: left, y: top } = lastScroll;
      window.scrollTo({ left, top, behavior: "instant" as ScrollBehavior });
    },
    /* Adding the listener again moves it after the ones that the page added to window */
    listenLast() {
      window.removeEventListener("wheel", listeners.onScrollWheel);
      window.addEventListener("wheel", listeners.onScrollWheel, {
        passive: false,
        signal: abandoned.signal,
      });
    },
    /* If Chrome scrolled the page, it would show some frames before the zoom
    origin and fixed elements are moved, and it wouldn't be animated the same as
    the view, or at all if animations are disabled in the system. */
    scrollView(e: WheelEvent) {
      e.preventDefault();
      control.followPage();
      if (!glideFrame) {
        // Ends a smooth scroll that something else started
        const { scrollX: left, scrollY: top } = window;
        window.scrollTo({ left, top, behavior: "instant" as ScrollBehavior });
      }
      const delta = helpers.getWheelDelta(e);
      scrollLimits = control.getScrollLimits();
      isPageLocked = helpers.getPageLock();
      // Touchpads send many small steps, which are already smooth
      const isSmooth = Math.max(Math.abs(delta.x), Math.abs(delta.y)) >= 50;
      const duration = isSmooth ? storage.transition : 0;
      wheelSteps.push({ ...delta, duration, progress: 0 });
      if (!glideFrame) glideFrame = requestAnimationFrame(control.glide);
    },
    /* Some pages scroll an element with their own wheel listener, but don't
    cancel the event, e.g. Google Sheets. The view would otherwise move too. */
    endPageScroll(target: EventTarget | null) {
      if (!wheelSteps.length || !(target instanceof Element)) return;
      const canPageScroll = (["x", "y"] as const).some((axis) => {
        const { min, max } = scrollLimits[axis];
        const isUsed = wheelSteps.some((step) => step[axis]);
        return isUsed && max - min >= 1 && !isPageLocked[axis];
      });
      if (canPageScroll) return;
      control.stopGlide();
      lastWheel.nestedEl = target; // Until the wheel stops, see onScrollWheel()
    },
    /* Runs in each frame until all wheel steps are done. Steps are added up, so
    the speed doesn't jump when a new one starts before the last one ends. */
    glide(now: number) {
      glideFrame = 0;
      control.followPage(); // Can also stop it
      const delta = { x: 0, y: 0 };
      for (const step of wheelSteps) {
        step.start = step.start ?? now - headStart;
        const { start, duration } = step;
        const progress = duration ? utils.ease((now - start) / duration) : 1;
        delta.x += step.x * (progress - step.progress);
        delta.y += step.y * (progress - step.progress);
        step.progress = progress;
      }
      control.moveView(delta);
      wheelSteps = wheelSteps.filter(({ progress }) => progress < 1);
      if (wheelSteps.length) glideFrame = requestAnimationFrame(control.glide);
    },
    stopGlide() {
      cancelAnimationFrame(glideFrame);
      glideFrame = 0;
      wheelSteps = [];
    },
    /* The page can only scroll as far as it can without zoom. After that, the
    wheel moves the view, like the cursor does. Otherwise, the page would scroll
    too far and jump back, and pages that fit in the window couldn't scroll. */
    moveView(delta: { x: number; y: number }) {
      const { scrollX, scrollY, innerWidth, innerHeight } = window;
      const target = { x: scrollX, y: scrollY };
      const viewDelta = { x: 0, y: 0 };
      const sizes = { x: innerWidth, y: innerHeight };
      // Makes the content move at the same speed as when the page scrolls
      const speed = zoomLevel > 0 ? (1 + zoomLevel) / zoomLevel : 0;
      for (const axis of ["x", "y"] as const) {
        let rest = delta[axis];
        if (!rest) continue;
        if (speed && rest * viewOffset[axis] < 0) {
          // Scrolling back starts with the view
          const available = Math.abs(viewOffset[axis]) / speed;
          const used = Math.sign(rest) * Math.min(Math.abs(rest), available);
          viewDelta[axis] += used * speed;
          rest -= used;
        }
        const start = target[axis] + scrollRest[axis];
        const end = start + rest;
        const { min, max } = scrollLimits[axis];
        target[axis] = Math.max(min, Math.min(end, max));
        if (isPageLocked[axis]) target[axis] = start;
        rest = end - target[axis];
        if (!rest) continue;
        const view = lastZoomOrigin[axis] - lastScroll[axis] + viewDelta[axis];
        const moved = Math.max(0, Math.min(view + rest * speed, sizes[axis]));
        viewDelta[axis] += moved - view;
        if (speed && moved == view + rest * speed) continue;
        // Nothing can move further, so scrolling back shouldn't have to wait
        for (const step of wheelSteps)
          if (step[axis] * rest > 0) step[axis] = 0;
      }
      if (target.x != scrollX || target.y != scrollY) {
        const behavior = "instant" as ScrollBehavior;
        window.scrollTo({ left: target.x, top: target.y, behavior });
        for (const axis of ["x", "y"] as const) {
          const position = axis == "x" ? window.scrollX : window.scrollY;
          const rest = target[axis] - position;
          scrollRest[axis] = Math.abs(rest) < 1 ? rest : 0;
        }
      }
      viewOffset = {
        x: viewOffset.x + viewDelta.x,
        y: viewOffset.y + viewDelta.y,
      };
      control.followScroll(viewDelta);
    },
    getScrollLimits() {
      const { innerHeight } = window;
      const bottom = helpers.getContentBottom();
      let max = maxScroll.y;
      // The page can get shorter while zoomed, e.g. when a section is collapsed.
      // Its end is somewhere else if something other than its content extends it.
      const isContentEnd = Math.abs(max + innerHeight - startBottom) < 200;
      if (isContentEnd) max += Math.min(0, bottom - startBottom);
      // It is negative in right-to-left pages
      const isRtl = getComputedStyle(html).direction == "rtl";
      return {
        x: { min: isRtl ? -maxScroll.x : 0, max: isRtl ? 0 : maxScroll.x },
        y: { min: 0, max: Math.max(0, max, bottom - innerHeight) },
      };
    },
    /* Something else scrolled the page, e.g. the keyboard or a script */
    followPage() {
      const movedX = window.scrollX - lastScroll.x;
      const movedY = window.scrollY - lastScroll.y;
      if (!movedX && !movedY) return;
      const limits = control.getScrollLimits();
      // Pages also do it when they add content above the view, to keep it in
      // place, and then the wheel should continue
      const growth = limits.y.max - scrollLimits.y.max;
      const isViewKept = !movedX && Math.abs(movedY - growth) <= 1;
      const left = { x: 0, y: 0 };
      for (const { x, y, progress } of wheelSteps) {
        left.x += x * (1 - progress);
        left.y += y * (1 - progress);
      }
      const isJump =
        Math.abs(movedX) > Math.abs(left.x) ||
        Math.abs(movedY) > Math.abs(left.y);
      if (isJump && !isViewKept) control.stopGlide();
      scrollLimits = limits;
      control.limitScroll();
      control.followScroll();
    },
    limitScroll() {
      const { x, y } = scrollLimits;
      const left = Math.max(x.min, Math.min(window.scrollX, x.max));
      const top = Math.max(y.min, Math.min(window.scrollY, y.max));
      if (left == window.scrollX && top == window.scrollY) return;
      window.scrollTo({ left, top, behavior: "instant" as ScrollBehavior });
    },
    disableZoom() {
      const { scrollX: left, scrollY } = window;
      const isShifted = state.inZoom && scrollY == scrollShift.to;
      const top = isShifted ? scrollShift.from : scrollY;
      control.stopGlide();
      htmlAnimation.cancel();
      observer.disconnect();
      state.inZoom = false;
      state.canScroll = true;
      zoomLevel = 0;
      waitingWheels = [];
      html.removeAttribute("no-events");
      control.restorePage(left, top);
    },
    restorePage(left: number, top: number) {
      scrollShift = { from: 0, to: 0 };
      html.removeAttribute("in-zoom");
      html.removeAttribute("keep-scrollbars");
      const { adoptedStyleSheets = [] } = document as any;
      if (adoptedStyleSheets.includes(outlineSheet))
        (document as any).adoptedStyleSheets = [...adoptedStyleSheets].filter(
          (sheet) => sheet != outlineSheet
        );
      control.removeBackdrop();
      spacerEl?.remove();
      spacerEl = undefined;
      topLayer = [];
      roots = [];
      const elements = [...changedStyles.keys()];
      for (const el of elements) helpers.restoreStyle(el);
      // Changing html once more would update the whole page again on some sites
      const isChangedAgain = (el: HTMLElement) => el != html || hasHtmlTransition;
      helpers.skipTransitions(elements.filter(isChangedAgain), () => {
        // Chrome first lays out the page without its scrollbar, which can make it
        // shorter, so it scrolls up if it was at the end
        if (window.scrollY != top)
          window.scrollTo({ left, top, behavior: "instant" as ScrollBehavior });
      });
      hasHtmlTransition = true;
      fixedElements = [];
    },
    /* Exits immediately, without the animation */
    stopZoom() {
      control.disableZoom();
      control.removeScreenshot();
      state.inFullscreenZoom = false;
      state.isDoubleClick = false;
    },
    scale(e: WheelEvent, isStart: boolean) {
      control.stopGlide();
      const isPage = targetEl == html;
      // Before the page changes. At the start, it's already in its place.
      const outline = isPage && !isStart ? helpers.getOutlinePosition() : null;
      const started = !zoomLevel;
      const zoomType = -Math.sign(helpers.getZoomDelta(e)) as -1 | 1;
      if (zoomLevel <= 0) viewOffset = { x: 0, y: 0 };
      const newLevel = helpers.getNextLevel(e);
      const isChanged = newLevel != zoomLevel;
      if (isChanged && !isStart) control.playSound(helpers.getSoundSteps(e), newLevel);
      control.changeZoomLevel(newLevel);
      this.transformOrigin(e, zoomType, started);
      control.applyZoomLevel();
      control.zoomTopLayer();
      // The page could have replaced its stylesheets, including ours
      if (outline) control.moveOutline(outline);
      control.colorScrollbars();
      // Firefox scrolls to the top and back when html gets a transform. Without this, it
      // would be too late for onScroll() to hide it from the page.
      if (isFirefox && isStart && isPage) html.getBoundingClientRect();
      if (isChanged) control.turnIcon(zoomType * helpers.getStepSize(e));
    },
    applyZoomLevel() {
      const zoom = 1 + zoomLevel;
      const value = state.inFullscreenZoom ? `${zoom}` : `scale(${zoom})`;
      helpers.setStyleProperty(helpers.getZoomProperty(), value);
    },
    changeZoomLevel(level: number) {
      const lastLevel = zoomLevel;
      zoomLevel = level;
      // The corners are only rounded while zoomed out
      const isCrossed = lastLevel < 0 != level < 0;
      if (isCrossed && helpers.hasCorners()) helpers.applyOutline();
      control.resizeBackdrop(level > lastLevel);
      control.resizeSpacer(level > lastLevel);
    },
    transformOrigin(e: MouseEvent, zoomType: -1 | 1, started: boolean) {
      const isPage = targetEl == html;
      let [x, y] = isPage ? [e.pageX, e.pageY] : [e.clientX, e.clientY];
      const property = helpers.getZoomProperty();
      let transition = helpers.getTransition(property);
      if (!storage.alwaysFollowCursor && (zoomLevel < 0 || !started)) {
        const { clientWidth, clientHeight } = targetEl;
        // The origin doesn't depend on how far other elements are scrolled
        const { scrollLeft, scrollTop } = isPage
          ? targetEl
          : { scrollLeft: 0, scrollTop: 0 };
        if (zoomLevel < 0) {
          x = scrollLeft + clientWidth / 2;
          y = scrollTop + clientHeight / 2;
        } else {
          const [lastX, lastY] = [lastZoomOrigin.x, lastZoomOrigin.y];
          x = lastX - ((lastX - x) / (1 + zoomLevel ** 2)) * zoomType;
          y = lastY - ((lastY - y) / (1 + zoomLevel ** 2)) * zoomType;
          const right = scrollLeft + clientWidth;
          const bottom = scrollTop + clientHeight;
          x = Math.max(scrollLeft - 3, Math.min(x, right + 3));
          y = Math.max(scrollTop - 3, Math.min(y, bottom + 3));
          transition = helpers.getTransition(property, "transform-origin");
        }
      }
      if (storage.alwaysFollowCursor) ({ x, y } = control.getCursorOrigin(e));
      lastZoomOrigin = { x, y };
      helpers.setStyleProperty("transition", transition);
      helpers.setTransformOrigin(x, y);
    },
    /* The last zoom step continues in the meantime. This runs in each frame, so it
    doesn't measure anything. */
    followCursor(e: MouseEvent) {
      const { x, y } = (lastZoomOrigin = control.getCursorOrigin(e));
      // Open dialogs can't do that, and the page has to move along with them
      if (topLayer.length) helpers.setStyleProperty("transition", "none");
      // It's also animated if the option was off in the last zoom step
      else if (targetEl.style.transition.includes("transform-origin"))
        helpers.setStyleProperty(
          "transition",
          helpers.getTransition(helpers.getZoomProperty())
        );
      if (targetEl != html) return helpers.setTransformOrigin(x, y);
      const outline = helpers.getOutlinePosition(lastScroll);
      if (glideFrame) return helpers.moveHtml(x, y, outline);
      // Animating the outline too would take longer. It only moved if the page scrolled.
      const top = html.style.getPropertyValue("--smoothzoom-top");
      const left = html.style.getPropertyValue("--smoothzoom-left");
      if (top != outline.top + "px" || left != outline.left + "px")
        control.moveOutline(outline);
      helpers.moveHtml(x, y);
    },
    getCursorOrigin(e: MouseEvent) {
      if (targetEl != html) return { x: e.clientX, y: e.clientY };
      control.moveViewOffset(e);
      return { x: e.pageX + viewOffset.x, y: e.pageY + viewOffset.y };
    },
    /* If the wheel moved the view, it doesn't jump back to the cursor. They get
    closer as the cursor moves, so that it still reaches all edges. */
    moveViewOffset({ clientX, clientY }: MouseEvent) {
      const cursor = { x: clientX, y: clientY };
      const sizes = { x: window.innerWidth, y: window.innerHeight };
      for (const axis of ["x", "y"] as const) {
        const size = sizes[axis];
        const last = lastCursor[axis];
        const current = Math.max(0, Math.min(cursor[axis], size));
        cursor[axis] = current;
        if (!viewOffset[axis]) continue;
        let view = last + viewOffset[axis];
        if (current < last) view *= current / last;
        else if (current > last)
          view = size - ((size - view) * (size - current)) / (size - last);
        viewOffset[axis] = view - current;
      }
      lastCursor = cursor;
    },
    /* Moves the zoom origin and fixed elements along with the page */
    followScroll(viewDelta = { x: 0, y: 0 }) {
      const { scrollX, scrollY } = window;
      const isScrolled = scrollX != lastScroll.x || scrollY != lastScroll.y;
      if (!isScrolled && !viewDelta.x && !viewDelta.y) return;
      // The last zoom step could still be moving the origin
      if (html.style.transition.includes("transform-origin"))
        lastZoomOrigin = helpers.getShownOrigin();
      const x = lastZoomOrigin.x + scrollX - lastScroll.x + viewDelta.x;
      const y = lastZoomOrigin.y + scrollY - lastScroll.y + viewDelta.y;
      lastZoomOrigin = { x, y };
      lastScroll = { x: scrollX, y: scrollY };
      // Reading after each change instead would update the styles of the whole
      // page multiple times per frame
      const outline = helpers.getOutlinePosition();
      const positions = isScrolled ? helpers.getFixedPositions() : [];
      helpers.addOutlineSheet();
      helpers.moveHtml(x, y, outline);
      // A zoom step could still be in progress
      helpers.setStyleProperty("transition", helpers.getTransition("transform"));
      if (!isScrolled) {
        control.zoomTopLayer("none");
        return;
      }
      control.moveFixedElements(positions);
      // Popovers can be attached to the page and scroll with it
      control.remeasureTopLayer();
    },
    /* The picture has only the visible part of the page, so the wheel can't scroll it */
    scrollScreenshot(e: WheelEvent) {
      if (e.ctrlKey) return; // The zoom of the browser
      listeners.stopEvent(e, true);
      if (state.isExitingZoom) return;
      // Copied right away, because Firefox turns its pixels into lines later
      waitingWheels.push(new WheelEvent(e.type, e));
      control.leaveScreenshot();
    },
    /* The page replaces the picture at the same zoom, until the zoom ends. That's when the
    wheel scrolls, or as soon as nothing moves with "Only on start". */
    async leaveScreenshot() {
      const isNeeded = () =>
        (waitingWheels.length && helpers.isScrollMode()) || storage.screenshotOnlyMoving;
      const el = screenshotEl;
      if (!el || el == leavingEl || !isNeeded()) return;
      leavingEl = el;
      // The page needs a moment until it's drawn, so it would continue from a level that
      // the picture has already passed
      let animations;
      while ((animations = el.getAnimations()).length)
        // They get canceled by the next step, or by moving the mouse
        await Promise.all(animations.map(({ finished }) => finished.catch(() => {})));
      // Without a transition, the picture has to be shown before the page is measured
      if (!storage.transition) await utils.nextPaint();
      if (screenshotEl != el) return;
      leavingEl = undefined;
      const wheels = waitingWheels;
      const isStillNeeded = isNeeded(); // The options can change in the meantime
      waitingWheels = [];
      if (state.isExitingZoom || !isStillNeeded) return;
      control.replaceScreenshot(wheels[0]);
      if (helpers.isScrollMode()) wheels.forEach(control.passWheel);
    },
    replaceScreenshot(e?: WheelEvent) {
      const { x, y } = lastZoomOrigin;
      const { clientX, clientY } = e || { clientX: x, clientY: y };
      control.removeScreenshot();
      // Where it was in the picture
      control.restorePage(lastScroll.x, lastScroll.y);
      control.enableZoom();
      lastCursor = { x: clientX, y: clientY };
      if (targetEl == html)
        lastZoomOrigin = { x: x + window.scrollX, y: y + window.scrollY };
      helpers.setStyleProperty("transition", "none");
      helpers.setTransformOrigin(lastZoomOrigin.x, lastZoomOrigin.y);
      control.applyZoomLevel();
      control.zoomTopLayer("none");
      control.resizeBackdrop();
      control.colorScrollbars();
      // Applies the styles, or the next step would start at the original size
      targetEl.getBoundingClientRect();
    },
    removeScreenshot() {
      screenshotEl?.remove();
      screenshotEl = screenshotImg = undefined;
      targetEl = html;
    },
    /* The browser sent it to the picture */
    passWheel(e: WheelEvent) {
      passedWheel = e;
      control.listenLast();
      utils.getElementAt(e.clientX, e.clientY).dispatchEvent(passedWheel);
      passedWheel = undefined;
    },
    scrollNested(e: WheelEvent, el: Element) {
      const { x: left, y: top } = helpers.getWheelDelta(e);
      const isSmooth = storage.transition && Math.max(Math.abs(left), Math.abs(top)) >= 50;
      const behavior = (isSmooth ? "smooth" : "instant") as ScrollBehavior;
      el.scrollBy({ left, top, behavior });
    },
    async exitZoom(force?: boolean) {
      if (state.isExitingZoom) return;
      if (!state.isDoubleClick && !helpers.isHoldMode() && !force) {
        state.isDoubleClick = true;
        return;
      }
      state.isDoubleClick = false;
      state.isExitingZoom = true;
      // One for the way back, unless the wheel already went all of it
      if (zoomLevel) control.playSound(-Math.sign(zoomLevel), 0);
      control.stopGlide();
      const property = helpers.getZoomProperty();
      helpers.setStyleProperty("transition", helpers.getTransition(property));
      // With "none", fixed elements would be positioned in the viewport again
      // before the zoom ends, and could end up under the cursor
      const isPage = property == "transform";
      helpers.setStyleProperty(property, isPage ? "scale(1)" : "none");
      control.changeZoomLevel(0);
      control.zoomTopLayer();
      await utils.sleep(helpers.getDuration());
      control.disableZoom();
      control.removeScreenshot();
      state.inFullscreenZoom = false;
      state.isExitingZoom = false;
    },
    /* The key can also be pressed for something else, so it isn't for long */
    async prepareSound(seconds = 3) {
      const { playSounds, sound, disabledSites } = storage;
      if (!playSounds || disabledSites.includes(location.hostname)) return;
      lastSoundTime = performance.now();
      if (!(await control.playInBackground({ message: "PREPARE_SOUND", sound, seconds })))
        zoomSounds.prepare(sound, seconds);
    },
    /* The steps are negative while zooming out. The pitch follows the new level. */
    async playSound(steps: number, level: number) {
      const { playSounds, sound, soundVolume: volume } = storage;
      if (!playSounds) return;
      lastSoundTime = performance.now();
      const depth = level < 0 ? 10 * level : level; // See getNextLevel()
      const request = { message: "PLAY_SOUND", sound, steps, volume, depth } as const;
      if (!(await control.playInBackground(request)))
        zoomSounds.play(steps, sound, volume, depth);
    },
    /* It can always play, but pages need a click first. Returns false if it can't: in old
    browsers, on the demo page, or after an update of the extension. */
    async playInBackground(request: SoundRequest): Promise<boolean> {
      const send = async (request: { message: string }) => {
        try {
          return !!(await (chrome.runtime as any).sendMessage(request));
        } catch {
          return false;
        }
      };
      // The hidden page gets it directly. If nobody answers, it isn't open.
      if (await send(request)) return true;
      return (await send({ message: "OPEN_PLAYER" })) && send(request);
    },
    /* It can be changed at any time, and Chrome has no event for it. So this runs when the zoom
    starts, and when a key like Alt is pressed while zoomed, before the last one. */
    async updateShortcut() {
      if (storage.activationKey == "rightClick") return;
      try {
        shortcut = await (chrome.runtime as any).sendMessage({ message: "GET_SHORTCUT" });
      } catch {} // On the demo page, or after an update of the extension
    },
    toggleFollowing() {
      chrome.storage.sync.set({ alwaysFollowCursor: !storage.alwaysFollowCursor });
    },
    turnIcon(steps: number) {
      iconTurn += steps;
      control.updateIcon();
    },
    async updateIcon() {
      if (!helpers.isIconActive()) return control.closeIcon();
      if (isIconUpdating) return;
      isIconUpdating = true;
      // The page moves first, and touchpads send many steps in that time
      await utils.sleep(50);
      isIconUpdating = false;
      if (!helpers.isIconActive()) return;
      try {
        if (!iconPort) control.openIcon();
        if (iconTurn != sentTurn) iconPort!.postMessage(iconTurn);
        sentTurn = iconTurn;
      } catch {} // The extension was updated, or this is the demo page
    },
    openIcon() {
      const port = chrome.runtime.connect();
      port.onDisconnect.addListener(() => {
        const { lastError } = chrome.runtime;
        if (iconPort != port) return;
        control.closeIcon();
        // The browser stopped the service worker, and this starts it again
        if (!lastError) control.updateIcon();
      });
      iconPort = port;
    },
    closeIcon() {
      iconPort?.disconnect();
      iconPort = undefined;
      iconTurn = sentTurn = 0;
    },
    createScreenshot() {
      return new Promise((resolve) => {
        const request = { message: "TAKE_SCREENSHOT" };
        chrome.runtime.sendMessage(request, (dataUrl: string) => {
          // The page must not be able to read it, because it shows iframes too
          const el = document.createElement("smoothzoom-screenshot");
          // Styles of the page could otherwise hide or change it
          el.style.cssText = "all: initial !important; display: block !important";
          const img = document.createElement("img");
          img.style.cssText = "display: block; width: 100%; height: 100%";
          el.attachShadow({ mode: "closed" }).appendChild(img);
          screenshotEl = el;
          screenshotImg = img;
          html.appendChild(el);
          // Open dialogs and fullscreen elements would otherwise cover it
          if (document.fullscreenElement || helpers.getTopLayer().length) {
            el.setAttribute("popover", "manual");
            (el as any).showPopover?.();
          }
          helpers.setTargetEl(el);
          img.onerror = () => {
            resolve(void 0);
            alert(
              "Taking screenshots has been disabled by your browser.\n\n" +
                "Change your browser settings or disable the 'Use screenshot' option from the SmoothZoom popup."
            );
            control.exitZoom(true);
          };
          img.onload = () => {
            // Without its scrollbars, the page can also scroll up if it was at the end
            scrollShift = { from: lastScroll.y, to: window.scrollY };
            resolve(void 0);
          };
          img.src = dataUrl;
        });
        const { scrollX: left, scrollY: top } = window;
        // Ends a smooth scroll, which would move the page away from the screenshot
        window.scrollTo({ left, top, behavior: "instant" as ScrollBehavior });
        lastScroll = { x: left, y: top };
      });
    },
  };
  const helpers = {
    /* Returns the point of the page under the cursor. A frame can report its
    position from before the last move, so if the position on the screen was used
    instead, the zoom would multiply that error and the view would jump. */
    getFrameCursor(frame: HTMLElement, e: MouseEvent) {
      const point = utils.getFramePoint(frame, e);
      const { scrollX, scrollY } = window;
      const { style } = targetEl;
      const zoom = style.getPropertyValue(helpers.getZoomProperty());
      if (["", "none"].includes(zoom))
        return {
          clientX: point.x,
          clientY: point.y,
          pageX: point.x + scrollX,
          pageY: point.y + scrollY,
        };
      const isPage = targetEl == html;
      const rect = targetEl.getBoundingClientRect();
      const scale = rect.width / targetEl.offsetWidth || 1;
      const x = (point.x - rect.left) / scale;
      const y = (point.y - rect.top) / scale;
      const pageX = x + (isPage ? htmlOffset.x - htmlBorder.x : 0);
      const pageY = y + (isPage ? htmlOffset.y - htmlBorder.y : 0);
      return {
        clientX: isPage ? pageX - scrollX : x,
        clientY: isPage ? pageY - scrollY : y,
        pageX,
        pageY,
      };
    },
    /* Scripts keep running in open pages after the extension was removed, updated or
    reloaded. Without this, they would zoom before the new ones, with old options. */
    isAbandoned() {
      if (!isExtension || chrome.runtime?.id || state.inZoom) return false;
      abandoned.abort();
      return true;
    },
    isZoomReady(e: WheelEvent) {
      if (storage.disabledSites.includes(location.hostname)) return false;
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
        listeners.onShiftScroll();
      gesture = { time, isRegular, isReady };
      if (isRegular) helpers.measureStep(e);
      // Touchpads can look like a wheel by chance, with any size
      else wheelStep.size = Infinity;
      return isReady;
    },
    /* E.g. the key was released in another tab or window */
    isReleaseMissed(e: MouseEvent) {
      if (!(e as any).isFrameEvent && !e.isTrusted) return false;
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
    /* The browser ignores the shortcut while the activation key is held too, because then
    it's another one, e.g. Ctrl + Alt + Q. It compares the same keyCode, which doesn't
    depend on what the key types. On many Windows keyboards, Ctrl + Alt counts as AltGr,
    but the real AltGr is only for typing. */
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
    /* On macOS, the wheel is reported as deltaX while Shift is pressed */
    getZoomDelta({ shiftKey, deltaX, deltaY }: WheelEvent) {
      return deltaY || (shiftKey ? deltaX : 0);
    },
    /* Chrome scrolls sideways with Shift, but still reports it as deltaY */
    getWheelDelta({ shiftKey, deltaX, deltaY, deltaMode }: WheelEvent) {
      const isSideways = shiftKey && !deltaX;
      const [x, y] = isSideways ? [deltaY, 0] : [deltaX, deltaY];
      // Same distances that Chrome uses
      if (deltaMode == WheelEvent.DOM_DELTA_LINE) return { x: x * 40, y: y * 40 };
      if (deltaMode == WheelEvent.DOM_DELTA_PAGE)
        return {
          x: x * window.innerWidth * 0.875,
          y: y * window.innerHeight * 0.875,
        };
      return { x, y };
    },
    /* If a page always has scrollbars, or reserves space for them, Chrome leaves
    them out of 100vw and 100vh. Hiding them would then resize its elements.
    On html itself, which is measured here, Chrome subtracts them twice. */
    getReservedSpace() {
      const isPossible = [html, document.body].some((el) => {
        if (!el) return false;
        const { overflowX, overflowY, scrollbarGutter } = getComputedStyle(el) as any;
        return /scroll|stable/.test([overflowX, overflowY, scrollbarGutter].join());
      });
      if (!isPossible) return { x: 0, y: 0 }; // Measuring it takes a few ms
      const [top, left] = ["--smoothzoom-top", "--smoothzoom-left"];
      helpers.animateHtml({ [top]: "100vh", [left]: "100vw" });
      const style = getComputedStyle(html);
      const [height, width] = [top, left].map((key) =>
        parseFloat(style.getPropertyValue(key))
      );
      htmlAnimation.cancel();
      return { x: window.innerWidth - width, y: window.innerHeight - height };
    },
    getContentBottom() {
      let bottom = 0;
      for (const el of [...(document.body?.children || [])] as HTMLElement[])
        if (!changedStyles.has(el) && el.offsetHeight)
          bottom = Math.max(bottom, el.offsetTop + el.offsetHeight);
      const { body } = document;
      // In quirks mode, it is the height of the whole page, with fixed elements
      const isStandard = document.compatMode == "CSS1Compat";
      if (body && isStandard && !changedStyles.has(body))
        bottom = Math.max(bottom, body.offsetTop + body.scrollHeight);
      return bottom;
    },
    /* If the wheel can't scroll the page, e.g. behind a modal. Chrome uses the
    overflow of body if html doesn't have its own. */
    getPageLock() {
      let { overflowX: x, overflowY: y } = getComputedStyle(html);
      if (x == "visible" && y == "visible" && document.body)
        ({ overflowX: x, overflowY: y } = getComputedStyle(document.body));
      return { x: /hidden|clip/.test(x), y: /hidden|clip/.test(y) };
    },
    isBodyScroller() {
      return html.getAttribute("in-zoom") == "body-scroller";
    },
    /* Returns the element inside of the page that the wheel scrolls */
    getNestedScroller(e: WheelEvent) {
      const delta = helpers.getWheelDelta(e);
      const canScroll = (position: number, max: number, delta: number) =>
        (delta < 0 && Math.abs(position) >= 1) ||
        (delta > 0 && max - Math.abs(position) >= 1);
      for (const el of e.composedPath()) {
        if (!(el instanceof HTMLElement) || el == html) continue;
        const isBody = el == document.body;
        if (isBody && !helpers.isBodyScroller()) continue;
        const style = getComputedStyle(el);
        const { overflowX, overflowY, direction } = style;
        const maxX = el.scrollWidth - el.clientWidth;
        const maxY = el.scrollHeight - el.clientHeight;
        // It doesn't let the page scroll when it reaches its end
        const isContained = (behavior: string, max: number, delta: number) =>
          !isBody && behavior != "auto" && max >= 1 && delta != 0;
        // It goes from -maxX to 0 in right-to-left elements
        const left = el.scrollLeft + (direction == "rtl" ? maxX : 0);
        if (/auto|scroll/.test(overflowY))
          if (
            canScroll(el.scrollTop, maxY, delta.y) ||
            isContained(style.overscrollBehaviorY, maxY, delta.y)
          )
            return el;
        if (/auto|scroll/.test(overflowX))
          if (
            canScroll(left, maxX, delta.x) ||
            isContained(style.overscrollBehaviorX, maxX, delta.x)
          )
            return el;
      }
      return null;
    },
    isIconActive() {
      const { inZoom, isExitingZoom } = state;
      // The toolbar is hidden in fullscreen
      const isVisible = !document.hidden && !document.fullscreenElement;
      return storage.animateIcon && inZoom && !isExitingZoom && isVisible;
    },
    /* The popup disables "Hold to zoom" while "Scroll while zoomed" is on */
    isHoldMode() {
      return storage.holdToZoom && !storage.scrollInZoom;
    },
    isScrollMode() {
      return storage.scrollInZoom && state.canScroll;
    },
    /* Elements that could be fixed */
    queryFixed(root: Document | ShadowRoot, parent: ParentNode = root) {
      const selectors = helpers.getFixedSelectors(root, parent);
      return utils.queryAll(parent, selectors || "*");
    },
    /* Undefined if each element has to be checked. That always works, and one takes
    about as long as reading a rule, so the smaller number wins. E.g. GitHub has 19,000
    rules but 2,000 elements, and most changes while zoomed are small. */
    getFixedSelectors(root: Document | ShadowRoot, parent: ParentNode = root) {
      const { length } = parent.querySelectorAll("*");
      let cached = selectorCache.get(root);
      if (cached && !cached.selectors && length <= cached.ruleCount) return;
      const signature = utils.getStylesSignature(root);
      if (cached?.signature != signature) {
        cached = { signature, ruleCount: utils.countRules(signature) };
        selectorCache.set(root, cached);
      }
      if (cached!.selectors || length <= cached!.ruleCount)
        return cached!.selectors;
      cached!.selectors = utils.getFixedElementSelectors(root, length)?.join(",");
      cached!.ruleCount = length; // Nested rules weren't counted before
      return cached!.selectors;
    },
    getFixedElements(searchedRoots: (Document | ShadowRoot)[]) {
      const elements: HTMLElement[] = [];
      let hasParts = false;
      for (const root of searchedRoots) {
        const selectors = helpers.getFixedSelectors(root);
        const candidates = utils.queryAll(root, selectors || "*");
        if (!selectors || selectors.includes("::part(")) hasParts = true;
        if (root instanceof ShadowRoot) {
          candidates.push(root.host as HTMLElement);
          if (!selectors || selectors.includes("::slotted("))
            candidates.push(...(root.host.children as any));
        }
        elements.push(...candidates.filter(helpers.isFixed));
      }
      if (hasParts)
        for (const root of searchedRoots)
          if (root instanceof ShadowRoot)
            for (const el of root.querySelectorAll<HTMLElement>("[part]"))
              if (helpers.isFixed(el)) elements.push(el);
      return [...new Set(elements)];
    },
    getTopLayer(): HTMLElement[] {
      if (!topLayerSelector) return [];
      const elements: HTMLElement[] = [];
      // Already known while zoomed. Finding them is slow on large pages.
      for (const root of roots.length ? roots : utils.getRoots())
        for (const el of root.querySelectorAll(topLayerSelector))
          elements.push(el as HTMLElement);
      return elements.filter((el) => {
        // Chrome already moves these along with the zoomed element
        const { positionAnchor, positionArea } = getComputedStyle(el) as any;
        if (positionAnchor?.startsWith("--")) return false;
        // Attached to the button that opened it. It used to be the default.
        const { positionAnchor: initial } = getComputedStyle(html) as any;
        if (positionAnchor == "auto" && initial != "auto") return false;
        if (positionArea && positionArea != "none") return false;
        // Zooming would make these fixed to the dialog instead of the viewport
        const root = el.getRootNode() as Document | ShadowRoot;
        return !helpers
          .queryFixed(root, el)
          .some((child) => getComputedStyle(child).position == "fixed");
      });
    },
    /* If an element below the viewport has content that extends into it */
    isContentVisible(el: HTMLElement, top: number) {
      const elTop = el.getBoundingClientRect().top;
      const scale = html.getBoundingClientRect().width / html.offsetWidth || 1;
      return [...el.querySelectorAll("*")].some((child) => {
        const rect = child.getBoundingClientRect();
        const childTop = top + (rect.top - elTop) / scale;
        return rect.width && rect.height && childTop < window.innerHeight;
      });
    },
    /* Sometimes this checks every element of the page, or the page changes in each
    frame, so it starts with what doesn't need the layout */
    isFixed(el: HTMLElement) {
      // Only the outer element of an SVG can be fixed
      if ((el as Element as SVGElement).ownerSVGElement) return false;
      // Not in older browsers. The style of hidden elements is slower to get.
      if ((el as any).checkVisibility?.() == false) return false;
      const style = getComputedStyle(el);
      if (style.position != "fixed") return false;
      // With an offsetParent, it's fixed to that element and not the viewport.
      // While zoomed, everything is fixed to html, reported as html or body.
      const { offsetParent } = el;
      const isInViewport =
        !offsetParent ||
        offsetParent == html ||
        // It is also set if an ancestor has a different CSS zoom
        utils.getCSSZoom(offsetParent) != utils.getCSSZoom(el) ||
        (offsetParent == document.body &&
          helpers.isTransformed() &&
          getComputedStyle(offsetParent).transform == "none");
      if (!isInViewport || !el.getClientRects().length) return false;
      // Positioned next to another element, which also works while zoomed
      const anchor = (style as any).positionAnchor;
      if (anchor?.startsWith("--")) return false;
      // Elements stay in the top layer while they fade out
      const host = el.closest("dialog, [popover]");
      if (host?.hasAttribute("popover")) return false;
      if (host && topLayerSelector && host.matches(topLayerSelector))
        return false;
      return !host || (getComputedStyle(host) as any).overlay != "auto";
    },
    getDuration() {
      const { transition, exitTransition } = storage;
      return state.isExitingZoom ? exitTransition ?? transition : transition;
    },
    getTransition(...properties: string[]) {
      const time = `${helpers.getDuration()}ms ${-headStart}ms`;
      return properties.map((property) => `${property} ${time}`).join(", ");
    },
    /* Chrome ignores the transform of fullscreen elements, but not their scale */
    getZoomProperty() {
      return state.inFullscreenZoom ? "scale" : "transform";
    },
    /* If it's in a shadow root, the document only returns the host */
    getFullscreenEl() {
      let el = document.fullscreenElement || html;
      let inner: Element | null | undefined = el;
      while ((inner = utils.getShadowRoot(el)?.fullscreenElement)) el = inner;
      return el as HTMLElement;
    },
    isTransformed() {
      return !["", "none"].includes(html.style.transform);
    },
    /* Position in the viewport, as if the page wasn't zoomed */
    getViewportOffset(el: HTMLElement) {
      const { top, left } = el.getBoundingClientRect();
      if (!helpers.isTransformed()) return { top, left };
      const page = html.getBoundingClientRect();
      const scale = page.width / html.offsetWidth;
      return {
        top: (top - page.top) / scale - htmlBorder.y,
        left: (left - page.left) / scale - htmlBorder.x,
      };
    },
    /* Positions that keep these in the same place of the viewport. Without a known
    scroll position, it's measured. */
    getOutlinePosition(scroll?: { x: number; y: number }) {
      if (!scroll) htmlZoom = utils.getCSSZoom(html);
      const { x, y } = scroll || { x: window.scrollX, y: window.scrollY };
      return {
        top: (y - htmlOffset.y) / htmlZoom,
        left: (x - htmlOffset.x + leftGutter) / htmlZoom,
      };
    },
    getFixedPositions(): FixedElement[] {
      const { scrollX, scrollY } = window;
      return fixedElements.map(({ el, top, left }) => {
        const zoom = utils.getCSSZoom(el);
        return {
          el,
          top: (top + scrollY - htmlOffset.y) / zoom,
          left: (left + scrollX - htmlOffset.x) / zoom,
        };
      });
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
    /* Touchpads, Magic Mouse and wheels that spin freely send many small events
    instead of one per step, so each of them is only a part of a step */
    getStepSize(e: WheelEvent) {
      if (!gesture.isRegular)
        return Math.min(1, Math.abs(helpers.getZoomDelta(e)) / 100);
      // If a wheel turns fast, the browser puts several steps into one event
      const count = Math.round(helpers.getWheelDistance(e) / wheelStep.size);
      return Math.max(1, Math.min(count || 1, 20));
    },
    /* The level after this step. It's 0 at the original size, and 1 at 200%. */
    getNextLevel(e: WheelEvent) {
      const zoomType = -Math.sign(helpers.getZoomDelta(e));
      const strength =
        zoomType * helpers.getStrength(storage.strength) * helpers.getStepSize(e);
      const divisor = zoomLevel < 0 || (!zoomLevel && zoomType == -1) ? 10 : 1;
      let level = zoomLevel + strength / divisor;
      // Steps are 10x smaller below the original size, so never step over it
      if (zoomLevel * level < 0) level = 0;
      // Rounding removes leftovers like 5e-17, which would count as zoomed in
      level = Math.round(level * 1e6) / 1e6;
      // The option can also be turned on while zoomed out
      const lowest = storage.noZoomOut ? Math.min(0, zoomLevel) : -0.9;
      return Math.max(lowest, level);
    },
    getSoundSteps(e: WheelEvent) {
      return -Math.sign(helpers.getZoomDelta(e)) * helpers.getStepSize(e);
    },
    /* The smallest one so far. It isn't always 120, because Chrome divides it by the
    zoom of the page. */
    measureStep(e: WheelEvent) {
      const { devicePixelRatio: ratio } = window;
      const last = wheelStep.ratio == ratio ? wheelStep.size : Infinity;
      const size = Math.min(last, helpers.getWheelDistance(e) || Infinity);
      wheelStep = { size, ratio };
    },
    /* On Mac, wheels are accelerated, so it doesn't tell the number of steps */
    getWheelDistance(e: WheelEvent) {
      if (/^Mac/.test(navigator.platform)) return 0;
      if (!helpers.getZoomDelta(e)) return 0; // Sideways, which can have another size
      const { wheelDeltaX, wheelDeltaY } = e as any;
      return Math.abs(wheelDeltaY || wheelDeltaX) || 0;
    },
    getStrength(percentage: number) {
      if (percentage < 0.5) return 0.25 + 1.5 * percentage;
      return 1 + 6 * (percentage - 0.5);
    },
    /* Including the ones that aren't saved yet */
    getOptions() {
      return { ...storage, ...preview };
    },
    getOutline() {
      const { showOutline, outlineColor } = helpers.getOptions();
      return showOutline ? "3px solid " + outlineColor : "none";
    },
    /* A box-shadow big enough to cover everything outside the viewport, even
    at the minimum zoom level (0.1) */
    getBackground() {
      const options = helpers.getOptions();
      if (!options.customBackground) return "none";
      const { backgroundGlow } = options;
      const background = "0 0 0 1000vmax " + helpers.getBackgroundColor();
      if (!backgroundGlow) return background;
      const [blur, spread] = [backgroundGlow, backgroundGlow / 4];
      return `0 0 ${blur}px ${spread}px ${options.outlineColor}, ${background}`;
    },
    getBackgroundColor() {
      const { backgroundColor, backgroundOpacity } = helpers.getOptions();
      const alpha = Math.round(backgroundOpacity * 255).toString(16);
      return backgroundColor + alpha.padStart(2, "0");
    },
    getBackdropFilter() {
      const { customBackground, backgroundOpacity, ...options } =
        helpers.getOptions();
      const { backgroundBlur, backgroundGrayscale } = options;
      if (!customBackground || backgroundOpacity == 1) return "";
      const blur = backgroundBlur ? `blur(${backgroundBlur}px) ` : "";
      return blur + (backgroundGrayscale ? `grayscale(${backgroundGrayscale})` : "");
    },
    hasCorners() {
      const { customBackground, backgroundCorners } = helpers.getOptions();
      return customBackground && backgroundCorners > 0;
    },
    getCornerRadius() {
      const isShown = helpers.hasCorners() && zoomLevel < 0;
      return isShown ? helpers.getOptions().backgroundCorners : 0;
    },
    applyInteractivity() {
      html.toggleAttribute("no-events", storage.disableInteractivity);
    },
    applyOutline() {
      const { showOutline, outlineColor, customBackground } = helpers.getOptions();
      const outline = helpers.getOutline();
      const background = helpers.getBackground();
      const radius = helpers.getCornerRadius() + "px";
      control.updateBackdrop();
      if (targetEl == html) {
        const transition = helpers.getTransition("border-radius");
        helpers.setOutlineProperty("outline", outline);
        helpers.setOutlineProperty("box-shadow", background);
        helpers.setOutlineProperty("border-radius", radius);
        if (helpers.hasCorners())
          helpers.setOutlineProperty("transition", transition);
        return;
      }
      const glow = showOutline ? `0 0 15px 3px ${outlineColor}` : "none";
      const shadow = customBackground ? background : glow;
      helpers.setStyleProperty("outline", outline);
      // On the image it's above backdropEl, which would otherwise filter it too
      helpers.setStyleProperty("box-shadow", shadow, screenshotImg);
      const { properties } = changedStyles.get(targetEl)!;
      if (!helpers.hasCorners() && !properties.has("border-radius")) return;
      helpers.setStyleProperty("border-radius", radius);
      if (screenshotImg)
        helpers.setStyleProperty("border-radius", radius, screenshotImg);
      // Otherwise, the content would stick out of the corners
      else if (getComputedStyle(targetEl).overflow == "visible")
        helpers.setStyleProperty("overflow", "clip");
    },
    setTargetEl(el: HTMLElement) {
      targetEl = el;
      // Keeps the layout of the page, which would otherwise get wider
      this.setStyleProperty("width", getComputedStyle(html).width, html);
      this.setStyleProperty("scrollbar-width", "none", html);
      this.setStyleProperty("position", "fixed");
      this.setStyleProperty("top", "0");
      this.setStyleProperty("left", "0");
      this.setStyleProperty("width", "100vw");
      this.setStyleProperty("height", "100vh");
      this.setStyleProperty("min-width", "0");
      this.setStyleProperty("max-width", "none");
      this.setStyleProperty("min-height", "0");
      this.setStyleProperty("max-height", "none");
      this.setStyleProperty("box-sizing", "border-box");
      this.setStyleProperty("margin", "0");
      this.setStyleProperty("padding", "0");
      this.setStyleProperty("border", "none");
      this.applyOutline();
      this.setStyleProperty("z-index", "9999999999999999999");
    },
    addOutlineSheet() {
      const { adoptedStyleSheets = [] } = document as any;
      if (!adoptedStyleSheets.includes(outlineSheet))
        (document as any).adoptedStyleSheets = [
          ...adoptedStyleSheets,
          outlineSheet,
        ];
    },
    setOutlineProperty(key: string, value: string) {
      helpers.addOutlineSheet();
      const rule = outlineSheet.cssRules[0] as CSSStyleRule;
      rule.style.setProperty(key, value, "important");
    },
    /* The opposite of setTransformOrigin(), in the middle of a transition */
    getShownOrigin() {
      const zoom = utils.getCSSZoom(html);
      const { transformOrigin } = getComputedStyle(html);
      const [x, y] = transformOrigin.split(" ").map(parseFloat);
      return {
        x: x * zoom + htmlOffset.x - htmlBorder.x,
        y: y * zoom + htmlOffset.y - htmlBorder.y,
      };
    },
    getTransformOrigin(x: number, y: number) {
      if (targetEl == html) {
        // It's relative to the border box of html, and not to the page
        x = (x - htmlOffset.x + htmlBorder.x) / htmlZoom;
        y = (y - htmlOffset.y + htmlBorder.y) / htmlZoom;
      } else if (state.inFullscreenZoom) {
        const zoom = utils.getCSSZoom(targetEl);
        [x, y] = [x / zoom, y / zoom];
      }
      return `${x}px ${y}px`;
    },
    setTransformOrigin(x: number, y: number) {
      const origin = helpers.getTransformOrigin(x, y);
      helpers.stopHtmlAnimation();
      this.setStyleProperty("transform-origin", origin);
    },
    moveHtml(x: number, y: number, outline?: { top: number; left: number }) {
      helpers.animateHtml({
        transformOrigin: helpers.getTransformOrigin(x, y),
        ...(outline && {
          "--smoothzoom-top": outline.top + "px",
          "--smoothzoom-left": outline.left + "px",
        }),
      });
    },
    animateHtml(values: { [key: string]: string }) {
      const keyframes: PropertyIndexedKeyframes = {};
      for (const key of Object.keys(values))
        keyframes[key] = [values[key], values[key]];
      (htmlAnimation.effect as KeyframeEffect).setKeyframes(keyframes);
      htmlAnimation.currentTime = 0; // Applies them without playing
    },
    /* Moves its values to the style attribute, which it overrides */
    stopHtmlAnimation() {
      if (htmlAnimation.playState == "idle") return;
      const { x, y } = lastZoomOrigin;
      const origin = helpers.getTransformOrigin(x, y);
      control.moveOutline(helpers.getOutlinePosition(lastScroll));
      helpers.setStyleProperty("transform-origin", origin, html);
      htmlAnimation.cancel();
    },
    /* Animations can't change important properties */
    getPriority(key: string, el: HTMLElement) {
      const isAnimated = key == "transform-origin" || key.startsWith("--");
      return el == html && isAnimated ? "" : "important";
    },
    setStyleProperty(key: string, value: string, el = targetEl) {
      const changed = changedStyles.get(el) || {
        original: el.getAttribute("style"),
        properties: new Map(),
        history: new Set<string>(),
      };
      changed.properties.set(key, value);
      changedStyles.set(el, changed);
      el.style.setProperty(key, value, helpers.getPriority(key, el));
      changed.history.add(key + ": " + el.style.getPropertyValue(key));
    },
    /* Restores the original style, but keeps what the page itself changed in
    the meantime, e.g. a dialog that was closed while zoomed */
    restoreStyle(el: HTMLElement) {
      if (!changedStyles.has(el)) return;
      const { original, properties, history } = changedStyles.get(el)!;
      changedStyles.delete(el);
      const before = utils.createStyle();
      const expected = utils.createStyle();
      before.cssText = expected.cssText = original || "";
      for (const [key, value] of properties)
        expected.setProperty(key, value, helpers.getPriority(key, el));
      if (el.style.cssText == expected.cssText) {
        if (original == null) helpers.removeStyle(el);
        else el.setAttribute("style", original);
        return;
      }
      // Applies only what the page changed. Copying our properties back instead
      // would lose shorthands with variables, because their longhands are empty.
      for (const key of new Set([...el.style, ...expected])) {
        const value = el.style.getPropertyValue(key);
        const priority = el.style.getPropertyPriority(key);
        // The page could have saved our style and set it again later
        const isOurs =
          priority == helpers.getPriority(key, el) &&
          history.has(key + ": " + value);
        const isChanged =
          value != expected.getPropertyValue(key) ||
          priority != expected.getPropertyPriority(key);
        if (isChanged && !isOurs) before.setProperty(key, value, priority);
      }
      if (before.length) el.setAttribute("style", before.cssText);
      else helpers.removeStyle(el);
    },
    /* Without reading it first, Chrome leaves an empty attribute */
    removeStyle(el: HTMLElement) {
      el.getAttribute("style");
      el.removeAttribute("style");
    },
    isAutoHeight(el: HTMLElement) {
      const styles = (el as any).computedStyleMap?.();
      const isAuto = (key: string) => /^(auto|none|0px)$/.test(styles.get(key));
      return (
        styles?.get("height") == "auto" &&
        ["min-height", "max-height", "aspect-ratio"].every(isAuto) &&
        (styles.get("top") == "auto" || styles.get("bottom") == "auto")
      );
    },
    /* If the page changed the style after us */
    isStyleReplaced(el: HTMLElement) {
      const { original, properties } = changedStyles.get(el)!;
      const expected = utils.createStyle();
      expected.cssText = original || "";
      for (const [key, value] of properties)
        expected.setProperty(key, value, helpers.getPriority(key, el));
      return el.style.cssText != expected.cssText;
    },
    getFixedInside(parent: HTMLElement) {
      return fixedElements
        .map(({ el }) => el)
        .filter((el) => el != parent && parent.contains(el));
    },
    /* Elements with a CSS transition would fly back to their position. The callback runs
    when they are there, before their own styles return. */
    skipTransitions(elements: HTMLElement[], onApplied: () => void) {
      const styles = elements.map((el) => el.getAttribute("style"));
      for (const el of elements)
        el.style.setProperty("transition", "none", "important");
      html.getBoundingClientRect(); // Applies the styles
      onApplied();
      elements.forEach((el, i) => {
        const style = styles[i];
        if (style == null) helpers.removeStyle(el);
        else el.setAttribute("style", style);
      });
    },
    updateStorage<Key extends keyof ChromeStorage>(
      key: Key,
      value: ChromeStorage[Key]
    ) {
      storage[key] = value ?? defaultStorage[key]; // Empty after a reset
    },
  };
  const utils = {
    /* In the second callback, the first frame is already on its way to the screen */
    nextPaint() {
      return new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      );
    },
    /* Works in SVG documents too, unlike document.createElement() */
    createStyle() {
      const namespace = "http://www.w3.org/1999/xhtml";
      return document.createElementNS(namespace, "p").style;
    },
    /* Some selectors are only valid in stylesheets, e.g. with a namespace */
    queryAll(root: ParentNode, selectors: string): HTMLElement[] {
      try {
        return [...root.querySelectorAll<HTMLElement>(selectors)];
      } catch {
        return [...root.querySelectorAll<HTMLElement>("*")];
      }
    },
    getCSSZoom(el: Element): number {
      return (el as any).currentCSSZoom || 1;
    },
    /* Not using setTimeout because it never fires on pages with blocked
    JavaScript, which made it impossible to exit the zoom. */
    sleep(ms: number) {
      const animation = new Animation(new KeyframeEffect(null, null, ms));
      animation.play();
      return animation.finished;
    },
    /* The same easing that CSS transitions use by default. The animation never
    plays, it only does the math. */
    ease(progress: number) {
      easing.currentTime = Math.max(0, Math.min(progress, 1));
      return easing.effect!.getComputedTiming().progress!;
    },
    /* If it's in a shadow root, the document only returns the host */
    getElementAt(x: number, y: number) {
      let el = document.elementFromPoint(x, y) || html;
      let inner: Element | null | undefined = el;
      while ((inner = utils.getShadowRoot(el)?.elementFromPoint(x, y)) && inner != el)
        el = inner;
      return el;
    },
    getHTMLScrollbarsWidth() {
      const { clientWidth, clientHeight } = html;
      const { innerWidth, innerHeight } = window;
      return { x: innerWidth - clientWidth, y: innerHeight - clientHeight };
    },
    /* Closed ones are only checked on custom elements, to keep it fast */
    getShadowRoot(el: Element): ShadowRoot | null {
      const { shadowRoot } = el;
      if (shadowRoot || !el.localName.includes("-")) return shadowRoot;
      // Firefox has it on the element
      const { openOrClosedShadowRoot = null } = el as any;
      return extensionDOM?.openOrClosedShadowRoot(el) || openOrClosedShadowRoot;
    },
    /* The document and all shadow roots. Iterators are slower. */
    getRoots(root: Document | ShadowRoot = document) {
      const found = [root];
      for (let i = 0; i < found.length; i++) {
        const elements = found[i].querySelectorAll("*");
        for (let j = 0, { length } = elements; j < length; j++) {
          const shadowRoot = utils.getShadowRoot(elements[j]);
          if (shadowRoot) found.push(shadowRoot);
        }
      }
      return found;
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
    shareState(newState: typeof sharedState) {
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
    /* Path of an area that is bigger than the rectangle inside of it by the
    given number of its sizes on each side, and doesn't include it */
    getHolePath(width: number, height: number, size: number, radius: number) {
      const [x, y] = [width * size, height * size];
      const r = Math.min(radius, width / 2, height / 2);
      const [w, h] = [width - 2 * r, height - 2 * r];
      const arc = `a${r} ${r} 0 0 1`;
      return (
        `M0 0H${width + 2 * x}V${height + 2 * y}H0Z` +
        `M${x + r} ${y}h${w}${arc} ${r} ${r}v${h}${arc} ${-r} ${r}` +
        `h${-w}${arc} ${-r} ${-r}v${-h}${arc} ${r} ${-r}Z`
      );
    },
    getStyleSheets(root: Document | ShadowRoot): CSSStyleSheet[] {
      const { adoptedStyleSheets = [] } = root as any;
      return [...root.styleSheets, ...adoptedStyleSheets];
    },
    /* Changes when rules get added or removed. Stylesheets that can't be read because of
    CORS are infinite. */
    getStylesSignature(root: Document | ShadowRoot) {
      const countRules = (sheet: CSSStyleSheet) => {
        try {
          return sheet.disabled ? "-" : sheet.cssRules.length;
        } catch {
          return Infinity;
        }
      };
      return utils.getStyleSheets(root).map(countRules).join();
    },
    /* Without the ones nested in other rules */
    countRules(signature: string) {
      return signature.split(",").reduce((sum, count) => sum + (+count || 0), 0);
    },
    /* Returns undefined if there are more rules than the limit, or if they have
    selectors that only work inside of @scope */
    getFixedElementSelectors(root: Document | ShadowRoot, limit: number) {
      const selectors = ["[style*='position:fixed'],[style*='position: fixed']"];
      // The style rule that a rule is in, or itself, with "&" resolved
      const getSelector = (rule: CSSRule | null): string => {
        while (rule && !(rule instanceof CSSStyleRule)) rule = rule.parentRule;
        if (!rule) return "";
        const parent = getSelector(rule.parentRule);
        const selector = (rule as CSSStyleRule).selectorText;
        return parent ? selector.replace(/&/g, `:is(${parent})`) : selector;
      };
      // Rules can be nested in @media, @supports, @layer, @import or other rules.
      // Large sites have 20,000 of them, so this only reads what it needs. Most
      // don't have a position, and iterators are slower.
      const readRules = (rules: CSSRuleList) => {
        limit -= rules.length;
        if (limit < 0) throw rules;
        for (let i = 0, { length } = rules; i < length; i++) {
          const rule = rules[i];
          // Includes CSSNestedDeclarations, e.g. @media inside of a style rule
          const position = (rule as CSSStyleRule).style?.position;
          if (position && /fixed|var\(/.test(position)) {
            const selector = getSelector(rule);
            if (selector) selectors.push(selector);
          }
          const { cssRules } = rule as CSSGroupingRule;
          if (cssRules?.length) {
            const isScope = rule.constructor.name == "CSSScopeRule";
            if (isScope && /fixed|var\(/.test(rule.cssText)) throw rule;
            readRules(cssRules);
          } else if (rule instanceof CSSImportRule && rule.styleSheet)
            readRules(rule.styleSheet.cssRules);
        }
      };
      try {
        for (const sheet of utils.getStyleSheets(root))
          if (!sheet.disabled) readRules(sheet.cssRules);
      } catch {
        return;
      }
      return selectors;
    },
  };

  /* Listeners Registration */

  const observer = new MutationObserver(listeners.onMutation);
  const state = new Proxy(sharedState, { set: listeners.onStateChange });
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
    window.addEventListener("click", listeners.onClick, capture);
    window.addEventListener("hashchange", listeners.onHashchange, { signal });
    window.addEventListener("keyup", listeners.onKeyup, capture);
    window.addEventListener("scroll", listeners.onScroll, capture);
    window.addEventListener("focus", listeners.onFocus, capture);
    window.addEventListener("animationend", listeners.onAnimationend, capture);
    window.addEventListener("fullscreenchange", listeners.onFullscreenchange, capture);
    window.addEventListener("toggle", listeners.onToggle, capture);
    window.addEventListener("beforeprint", listeners.onBeforeprint, { signal });
    window.addEventListener("resize", listeners.onResize, { signal });
    window.addEventListener("pagehide", listeners.onPagehide, { signal });
    window.addEventListener("visibilitychange", listeners.onVisibilitychange, { signal });
    window.addEventListener("stop-zoom", listeners.onStopZoom, { signal });
    window.addEventListener("message", (listeners as any).onMessage, { signal });
  }
  addListeners();
  // document.open() removes them. Adding the same ones twice does nothing.
  new MutationObserver(listeners.onRootReplaced).observe(document, { childList: true });
})();
