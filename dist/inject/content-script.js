"use strict";
/* Author: Kristijan Rosandić */
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
var _a, _b;
if (((_b = (_a = window === null || window === void 0 ? void 0 : window.chrome) === null || _a === void 0 ? void 0 : _a.runtime) === null || _b === void 0 ? void 0 : _b.id) && location.hostname == "zoom.k1k1.dev") {
    chrome.runtime.sendMessage({ message: "OPEN_WELCOME" });
    window.stop();
}
(() => {
    var _a;
    let html = document.documentElement;
    const changedStyles = new Map();
    let targetEl = html;
    let screenshotEl;
    /* The image inside of screenshotEl */
    let screenshotImg;
    /* Filters the page around the viewport, because a box-shadow can't do it */
    let backdropEl;
    let zoomLevel = 0;
    let lastZoomOrigin = { x: 0, y: 0 };
    let lastScroll = { x: 0, y: 0 };
    /* The page gets shorter by the bottom margin of body, so it can scroll up */
    let scrollShift = { from: 0, to: 0 };
    let isTabPressed = false;
    let lastClickTime = -1e5;
    /* If another key was pressed along with the activation key, e.g. Ctrl + C */
    let isShortcut = false;
    /* Wheel steps that are still moving the page, see glide() */
    let wheelSteps = [];
    let glideFrame = 0;
    /* Updated on each wheel step and not in each frame, because it's slow */
    let scrollLimits = { x: { min: 0, max: 0 }, y: { min: 0, max: 0 } };
    let isPageLocked = { x: false, y: false };
    /* Chrome rounds the scroll position, so this is added to the next step */
    let scrollRest = { x: 0, y: 0 };
    /* The previous wheel event, and the element that it scrolled in the page */
    let lastWheel = { time: -1e5, x: 0, y: 0, nestedEl: null };
    /* How far the wheel moved the view from the cursor, see moveView() */
    let viewOffset = { x: 0, y: 0 };
    let lastCursor = { x: 0, y: 0 };
    let maxScroll = { x: 0, y: 0 };
    /* Where the content ended when the zoom started, see getScrollLimits() */
    let startBottom = 0;
    /* Page coordinates of the area inside html, which can have its own margin */
    let htmlOffset = { x: 0, y: 0 };
    /* Space on the left of the viewport, with "scrollbar-gutter: both-edges" */
    let leftGutter = 0;
    let isDoubleClick = false;
    /* Values that are being picked in the popup and aren't saved yet */
    let preview = {};
    /* Frames problem */
    const sharedState = {
        inZoom: false,
        isPreparingZoom: false,
        isExitingZoom: false,
        isRightClickPressed: false,
        inFullscreenZoom: false,
    };
    /* Frames that sent a message. This includes the ones in shadow roots, which
    can't be found with document.querySelectorAll(). */
    const frames = new Map();
    /* The element that was fullscreen when the zoom started, or html */
    let fullscreenEl;
    /* Elements with fixed position problem */
    let fixedElements = [];
    /* The document and its shadow roots, found when the zoom started */
    let roots = [];
    let selectorCache = new WeakMap();
    /* Open modal dialogs and popovers. They are rendered above the page, so the
    zoom of html doesn't affect them and they have to be zoomed separately. */
    let topLayer = [];
    const extensionDOM = chrome.dom;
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
            CSS.registerProperty(options);
        }
        catch (_a) { } // Already registered, e.g. before the extension was updated
        return `${key}: var(${name}) !important;`;
    });
    const inherited = "--smoothzoom-top: inherit; --smoothzoom-left: inherit;";
    outlineSheet.insertRule(`:root[in-zoom][in-zoom]::before { ${inherited} ${outlinePosition.join(" ")} }`);
    // For the pseudo-elements of body, see freezePseudoElements()
    outlineSheet.insertRule(`:root[in-zoom][in-zoom] > body { ${inherited} }`, 1);
    /* Moves html while it scrolls. It's paused and only holds the last values.
    Changing the style attribute in each frame instead would take 50 ms on pages
    with selectors like [style*="color"], e.g. on Wikipedia. */
    const htmlAnimation = new Animation(new KeyframeEffect(html, null, { duration: 1, fill: "both" }));
    /* Used by utils.ease() */
    const easing = new Animation(new KeyframeEffect(null, null, { duration: 1, easing: "ease", fill: "both" }));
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
        backgroundOpacity: 1,
        backgroundBlur: 0,
        backgroundGrayscale: 0,
        backgroundCorners: 0,
        backgroundGlow: 0,
        disabledSites: [],
        strength: 0.5,
        transition: 200,
        showMoreOptions: false,
    };
    let storage = Object.assign({}, defaultStorage);
    chrome.storage.sync.get(null, (response) => {
        storage = Object.assign(Object.assign({}, storage), response);
    });
    chrome.storage.onChanged.addListener((changes) => {
        for (const key of Object.keys(changes))
            helpers.updateStorage(key, changes[key].newValue);
        control.updateOutline();
        if (state.inZoom || state.isPreparingZoom)
            helpers.applyInteractivity();
    });
    // In our own pages, the popup is in the same document
    const isOwnPage = /-extension:$/.test(location.protocol);
    if (isOwnPage || !((_a = chrome.runtime) === null || _a === void 0 ? void 0 : _a.onConnect))
        window.addEventListener("preview-options", (e) => control.previewOptions(e.detail));
    else
        chrome.runtime.onConnect.addListener((port) => {
            port.onMessage.addListener(control.previewOptions);
            port.onDisconnect.addListener(control.endPreview);
        });
    /* Functions */
    const listeners = {
        async onWheel(e) {
            if (e.isTrusted === false)
                return; // Created by the page
            const isKeyPressed = helpers.isZoomReady(e);
            if (!(isKeyPressed || state.inZoom))
                return;
            // Chrome replaces the root of XML documents
            if (!html.isConnected || !html.style)
                return;
            if (helpers.isScrollMode()) {
                if (!isKeyPressed) {
                    // The page scrolls instead. Adding the listener again moves it after
                    // the ones that the page added to window.
                    window.removeEventListener("wheel", listeners.onScrollWheel);
                    window.addEventListener("wheel", listeners.onScrollWheel, {
                        passive: false,
                    });
                    return;
                }
                isDoubleClick = false; // Stay in zoom when the key is released
            }
            listeners.stopEvent(e, true);
            if (state.isPreparingZoom || state.isExitingZoom)
                return;
            if (!state.inZoom) {
                try {
                    await control.prepareZoom();
                }
                catch (error) {
                    // Zoom and the context menu would otherwise stay blocked
                    control.disableZoom();
                    state.isPreparingZoom = false;
                    throw error;
                }
                // The key was released before the screenshot was ready
                if (isDoubleClick && helpers.isHoldMode())
                    return control.exitZoom(true);
            }
            control.scale(e);
        },
        onMousemove(e) {
            if (e.pointerType == "touch")
                return;
            if (helpers.isReleaseMissed(e)) {
                // It can also just arrive later than this event
                if (state.isRightClickPressed)
                    listeners.onMouseup({ button: 2 });
                else if (helpers.isHoldMode())
                    control.exitZoom(true);
            }
            if (!state.inZoom || state.isExitingZoom || !storage.alwaysFollowCursor)
                return;
            control.transformOrigin(e, 0);
            control.zoomTopLayer("none");
        },
        onMousedown(e) {
            if (e.isTrusted === false)
                return;
            if (e.button == 2 && !state.isRightClickPressed)
                state.isRightClickPressed = true;
        },
        onMouseup(e) {
            if (!(state.isRightClickPressed && e.button == 2))
                return;
            state.isRightClickPressed = false;
            if (storage.activationKey != "rightClick")
                return;
            // Using sleep to allow onContextmenu() before state.inZoom == false;
            if (state.inZoom)
                utils.sleep(0).then(() => control.exitZoom());
            else if (state.isPreparingZoom)
                isDoubleClick = true;
        },
        onContextmenu(e) {
            if (storage.activationKey == "rightClick")
                listeners.stopEvent(e);
        },
        onKeydown(e) {
            isTabPressed = e.key == "Tab";
            isShortcut = !helpers.isZoomOver(e);
            const isModifier = /^(Alt|AltGraph|Control|Meta|Shift)$/.test(e.key);
            if (!isModifier)
                control.stopGlide(); // The key can scroll the page
        },
        /* Links can scroll the page */
        onClick(e) {
            control.stopGlide();
            lastClickTime = e.timeStamp;
        },
        /* Chrome measures the distance on the zoomed page, so it scrolls too far. It
        also happens when going back, but then it restores the scroll position. */
        onHashchange(e) {
            if (!state.inZoom || state.isExitingZoom)
                return;
            if (e.timeStamp - lastClickTime > 500)
                return;
            if (!helpers.isScrollMode())
                return;
            const el = document.querySelector(":target");
            if (!el || fixedElements.some((fixed) => fixed.el.contains(el)))
                return;
            control.followPage();
            const { scrollMarginTop } = getComputedStyle(el);
            const { scrollPaddingTop } = getComputedStyle(html);
            const margin = (parseFloat(scrollMarginTop) || 0) + (parseFloat(scrollPaddingTop) || 0);
            const distance = el.getBoundingClientRect().top / (1 + zoomLevel) - margin;
            window.scrollTo({ top: window.scrollY + distance });
        },
        async onKeyup(e) {
            isTabPressed = false;
            if (!helpers.isZoomOver(e))
                return;
            const { isFrameEvent, isFrameShortcut } = e;
            const isIgnored = isFrameEvent ? isFrameShortcut : isShortcut;
            if (state.inZoom && isIgnored && !helpers.isHoldMode()) {
                isDoubleClick = true; // The next release exits the zoom
                return;
            }
            listeners.stopEvent(e);
            if (state.inZoom)
                control.exitZoom();
            else if (state.isPreparingZoom)
                isDoubleClick = true;
        },
        onScroll(e) {
            if (!state.inZoom || targetEl != html || e.target != document)
                return;
            if (helpers.isScrollMode() && !state.isExitingZoom) {
                control.followPage();
                return;
            }
            // The zoomed page is wider, so scrollIntoView() can also scroll sideways
            const excess = Math.abs(window.scrollX) - maxScroll.x;
            if (excess > 0)
                control.undoScroll();
            helpers.stopHtmlAnimation();
            control.moveOutline();
            lastScroll = { x: window.scrollX, y: window.scrollY };
        },
        /* Runs after listeners of the page, which can use the wheel on their own */
        onScrollWheel(e) {
            if (e.isTrusted === false)
                return; // Created by the page
            if (!state.inZoom || state.isExitingZoom || !helpers.isScrollMode())
                return;
            if (e.defaultPrevented || e.ctrlKey)
                return;
            const { timeStamp: time, clientX: x, clientY: y } = e;
            // Chrome keeps scrolling the same element until the wheel or the cursor
            // moves away from it, even if another one ends up under the cursor
            const isSameScroll = time - lastWheel.time < 500 &&
                Math.hypot(x - lastWheel.x, y - lastWheel.y) < 10;
            const isBodyScroller = helpers.isBodyScroller() && helpers.getPageLock().y;
            if (!isSameScroll || isBodyScroller)
                lastWheel = { time, x, y, nestedEl: helpers.getNestedScroller(e) };
            lastWheel.time = time;
            if (lastWheel.nestedEl)
                return;
            // Chrome already started to scroll the page, e.g. before the zoom
            if (!e.cancelable && !isBodyScroller)
                return;
            control.scrollView(e);
        },
        /* Chrome scrolls to focused elements that are out of view before this event,
        e.g. when a page focuses its chat, which would move the view away */
        onFocus(e) {
            if (!state.inZoom || targetEl != html)
                return;
            const el = e.composedPath()[0];
            if (!(el instanceof HTMLElement))
                return;
            // Fixed elements are always in view, so the page never has to scroll
            let parent = el;
            while (parent && getComputedStyle(parent).position != "fixed")
                parent = parent.parentElement;
            const isField = /^(INPUT|TEXTAREA)$/.test(el.nodeName) || el.isContentEditable;
            const isLocked = !helpers.isScrollMode() && !state.isExitingZoom && !isTabPressed;
            if (parent || (isField && isLocked))
                control.undoScroll();
        },
        /* Handles fixed elements that appear or change while zoomed */
        onMutation(records) {
            if (!state.inZoom || state.isExitingZoom)
                return;
            // E.g. when a router replaces all attributes of html
            const isReplaced = zoomLevel && !html.style.transform;
            if (isReplaced || !html.hasAttribute("in-zoom"))
                return control.stopZoom();
            const elements = new Set();
            const trees = new Set();
            const isBlock = (style) => /transform|filter|perspective|contain|will-change/.test(style || "");
            let isTopLayerChanged = false;
            for (const record of records) {
                const { type, target, addedNodes, attributeName, oldValue } = record;
                if (attributeName == "open")
                    isTopLayerChanged = true;
                const el = target;
                if (type == "childList") {
                    for (const node of addedNodes)
                        if (node instanceof Element && node != backdropEl)
                            trees.add(node);
                    // Ones at the bottom have to grow upwards, e.g. lists of messages
                    const parents = fixedElements
                        .map((fixed) => fixed.el)
                        .filter((fixedEl) => fixedEl.contains(target))
                        .filter((fixedEl) => fixedEl.style.height == "auto");
                    for (const fixedEl of control.unfreeze(parents))
                        elements.add(fixedEl);
                }
                else if (attributeName == "style") {
                    // Its children can be fixed too, e.g. in modals shown by jQuery
                    const wasHidden = /display:\s*none/.test(oldValue || "");
                    if (wasHidden && el.style.display != "none")
                        trees.add(el);
                    if (!changedStyles.has(el))
                        elements.add(el);
                    else if (fixedElements.some((fixed) => fixed.el == el) &&
                        helpers.isStyleReplaced(el))
                        // E.g. a header that returns, or a section that isn't pinned anymore
                        control.unfreeze([el]).forEach((fixedEl) => elements.add(fixedEl));
                    // Their containing block could have changed
                    const current = el.getAttribute("style");
                    if (el != html && isBlock(oldValue) != isBlock(current))
                        control
                            .unfreeze(helpers.getFixedInside(el))
                            .forEach((fixedEl) => elements.add(fixedEl));
                }
                else if (el == html || el == document.body) {
                    for (const fixedEl of helpers.getFixedElements(roots))
                        elements.add(fixedEl);
                }
                else {
                    if (el != targetEl && changedStyles.has(el)) {
                        helpers.restoreStyle(el);
                        fixedElements = fixedElements.filter((fixed) => fixed.el != el);
                        topLayer = topLayer.filter((known) => known.el != el);
                        isTopLayerChanged = true;
                    }
                    // Their containing block could have changed
                    for (const { el: child } of fixedElements)
                        if (child != el && el.contains(child))
                            helpers.restoreStyle(child);
                    fixedElements = fixedElements.filter((fixed) => changedStyles.has(fixed.el));
                    trees.add(el);
                }
            }
            for (const el of trees) {
                let parent = el.parentElement;
                while (parent && !trees.has(parent))
                    parent = parent.parentElement;
                if (parent)
                    continue; // Already included
                elements.add(el);
                const root = el.getRootNode();
                for (const child of helpers.queryFixed(root, el))
                    elements.add(child);
                // Custom elements that appeared can have fixed elements inside
                const appeared = [];
                for (const child of [el, ...el.querySelectorAll("*")]) {
                    const shadowRoot = utils.getShadowRoot(child);
                    if (shadowRoot && !roots.includes(shadowRoot))
                        appeared.push(...utils.getRoots(shadowRoot));
                }
                if (!appeared.length)
                    continue;
                appeared.forEach(control.observe);
                roots.push(...appeared);
                for (const child of helpers.getFixedElements(appeared))
                    elements.add(child);
            }
            if (isTopLayerChanged)
                listeners.onToggle();
            control.freezeAppeared(elements);
        },
        /* Elements that slide in were measured at the start of their animation */
        onAnimationend({ target }) {
            if (!state.inZoom || state.isExitingZoom)
                return;
            const el = target;
            if (topLayer.some((known) => known.el == el))
                control.remeasureTopLayer();
            if (!fixedElements.some((fixed) => fixed.el == el))
                return;
            helpers.restoreStyle(el);
            fixedElements = fixedElements.filter((fixed) => fixed.el != el);
            control.freezeAppeared([el]);
        },
        /* E.g. when Escape is pressed while zoomed */
        onFullscreenchange() {
            if (!state.inZoom || helpers.getFullscreenEl() == fullscreenEl)
                return;
            control.stopZoom();
        },
        /* A dialog or popover was opened or closed */
        onToggle() {
            if (!state.inZoom || state.isExitingZoom || targetEl != html)
                return;
            control.updateTopLayer();
            control.zoomTopLayer("none");
        },
        onResize() {
            control.resizeBackdrop();
        },
        onBeforeprint() {
            if (state.inZoom)
                control.stopZoom();
        },
        /* E.g. after document.open(), or when the page replaces its root */
        onRootReplaced() {
            addListeners();
            const { documentElement } = document;
            if (!documentElement || documentElement == html)
                return;
            if (state.inZoom)
                control.stopZoom();
            targetEl = html = documentElement;
            htmlAnimation.effect.target = html;
        },
        /* The page can be shown again later in the same state, by going back */
        onPagehide() {
            if (state.inZoom)
                control.stopZoom();
            state.isRightClickPressed = false;
        },
        onStopZoom() {
            control
                .exitZoom(true)
                .then(() => window.dispatchEvent(new Event("zoom-stopped")));
        },
        onMessage({ data, source }) {
            var _a;
            if (!((_a = data === null || data === void 0 ? void 0 : data.event) === null || _a === void 0 ? void 0 : _a.isFrameEvent) || !source)
                return;
            // Pages can send messages too
            const isAllowed = /^on(Wheel|Mousemove|Mousedown|Mouseup|Keyup|FrameReady)$/;
            if (!isAllowed.test(data.listener))
                return;
            if (!frames.has(source))
                frames.set(source, undefined);
            if (data.listener == "onFrameReady") {
                source.postMessage(sharedState, "*");
                return;
            }
            if (/onWheel|onMousemove/.test(data.listener)) {
                const frame = utils.findFrame(source);
                if (!frame)
                    return;
                Object.assign(data.event, helpers.getFrameCursor(frame, data.event));
            }
            listeners[data.listener](data.event);
        },
        onStateChange(target, key, value) {
            target[key] = value;
            utils.shareState(target);
            return true;
        },
        stopEvent(e, force) {
            if (e.isFrameEvent)
                return;
            const { inZoom, isPreparingZoom, isExitingZoom } = state;
            if (inZoom || isPreparingZoom || isExitingZoom || force) {
                e.stopPropagation();
                e.stopImmediatePropagation();
                e.preventDefault();
            }
        },
    };
    const control = {
        async prepareZoom() {
            state.isPreparingZoom = true;
            // SVG documents can't contain it
            const hasScreenshot = storage.useScreenshot && html instanceof HTMLElement;
            if (hasScreenshot)
                await control.createScreenshot();
            fullscreenEl = helpers.getFullscreenEl();
            helpers.applyInteractivity();
            if (!hasScreenshot && fullscreenEl != html) {
                state.inFullscreenZoom = true;
                targetEl = fullscreenEl;
                helpers.applyOutline();
            }
            else if (!hasScreenshot)
                await control.enableZoom();
            state.isPreparingZoom = false;
            state.inZoom = true;
        },
        async enableZoom() {
            // Measured before the scrollbars get hidden, because that moves elements
            scrollRest = { x: 0, y: 0 };
            viewOffset = { x: 0, y: 0 };
            roots = [...utils.getRoots()];
            selectorCache = new WeakMap(); // Styles could have changed in the meantime
            const measured = control.measureFixedElements(helpers.getFixedElements(roots));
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
            const height = isPositioned
                ? htmlStyle.height
                : "calc(100vh - " + (isReserved ? y - reserved.y : y) + "px)";
            // In right-to-left pages, content would move by the hidden scrollbar
            const isMoved = direction == "rtl" && !isReserved;
            const right = parseFloat(marginRight) + (isMoved ? x : 0);
            // If not visible, body scrolls on its own and has to keep its scrollbar
            const isBodyScroller = htmlStyle.overflowY != "visible";
            helpers.setStyleProperty("width", width);
            helpers.setStyleProperty("margin-left", marginLeft);
            helpers.setStyleProperty("margin-right", right + "px");
            helpers.setStyleProperty("height", height);
            if (isReserved)
                control.keepScrollbars();
            html.setAttribute("in-zoom", isBodyScroller ? "body-scroller" : "");
            // Resizing html would snap to a different position
            helpers.setStyleProperty("scroll-snap-type", "none");
            const rect = html.getBoundingClientRect();
            htmlOffset = {
                x: rect.left + window.scrollX + html.clientLeft,
                y: rect.top + window.scrollY + html.clientTop,
            };
            const isBothEdges = /both/.test(htmlStyle.scrollbarGutter);
            const gutter = rect.left + window.scrollX - parseFloat(marginLeft);
            leftGutter = isReserved && isBothEdges ? gutter : 0;
            control.moveOutline();
            helpers.applyOutline();
            lastScroll = { x: window.scrollX, y: window.scrollY };
            scrollShift = { from: scrollY, to: window.scrollY };
            fixedElements = control.freezeFixedElements(measured);
            topLayer = topLayerBefore.map((before) => {
                const after = control.measureTopLayer(before.el);
                const shiftX = before.originX - after.originX;
                const shiftY = before.originY - after.originY;
                return Object.assign(Object.assign({}, after), { shiftX, shiftY });
            });
            control.moveFixedElements();
            startBottom = helpers.getContentBottom();
            for (const root of roots)
                control.observe(root == document ? html : root);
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
            if (!isWide && getComputedStyle(scroller).overflowX != "scroll")
                helpers.setStyleProperty("overflow-x", "hidden", scroller);
            // It's inherited, so this keeps the ones inside of the page visible
            const { scrollbarColor } = (body ? getComputedStyle(body) : {});
            if (body)
                helpers.setStyleProperty("scrollbar-color", scrollbarColor, body);
            html.setAttribute("keep-scrollbars", "");
            control.colorScrollbars();
        },
        /* The custom background can't cover the space of the scrollbars */
        colorScrollbars() {
            if (!html.hasAttribute("keep-scrollbars"))
                return;
            const isShown = helpers.getOptions().customBackground && zoomLevel < 0;
            const track = isShown ? helpers.getBackgroundColor() : "transparent";
            helpers.setStyleProperty("scrollbar-color", "transparent " + track, html);
        },
        observe(root) {
            observer.observe(root, {
                subtree: true,
                childList: true,
                attributeOldValue: true,
                attributeFilter: ["class", "style", "hidden", "open"],
            });
        },
        unfreeze(elements) {
            for (const el of elements)
                helpers.restoreStyle(el);
            fixedElements = fixedElements.filter(({ el }) => !elements.includes(el));
            return elements;
        },
        freezeAppeared(elements) {
            const appeared = [...elements].filter((el) => el.isConnected && !changedStyles.has(el) && helpers.isFixed(el));
            if (!appeared.length)
                return;
            // Transitions would otherwise be measured halfway
            for (const el of appeared)
                helpers.setStyleProperty("transition", "none", el);
            const measured = control.measureFixedElements(appeared);
            fixedElements.push(...control.freezeFixedElements(measured));
            control.moveFixedElements();
        },
        measureFixedElements(elements) {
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
                if (helpers.isAutoHeight(el))
                    height = "auto";
                return Object.assign(Object.assign({ el }, helpers.getViewportOffset(el)), { width, height, padding });
            });
        },
        /* Locks the size and finds top and left values that keep each element where
        it was, regardless of its margin and transform */
        freezeFixedElements(measured) {
            for (const { el, top, left, width, height, padding } of measured) {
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
                const zoom = utils.getCSSZoom(el);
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
                const isBelow = !state.inZoom && top >= window.innerHeight;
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
                .filter((el) => el.matches(":modal") || topLayer.some((known) => known.el == el));
            for (const { el } of topLayer)
                if (!elements.includes(el))
                    helpers.restoreStyle(el);
            topLayer = elements.map((el) => topLayer.find((known) => known.el == el) ||
                control.measureTopLayer(el));
        },
        remeasureTopLayer() {
            if (!topLayer.length)
                return;
            topLayer = topLayer.map(({ el, shiftX, shiftY }) => (Object.assign(Object.assign({}, control.measureTopLayer(el)), { shiftX,
                shiftY })));
            control.zoomTopLayer("none");
        },
        measureTopLayer(el) {
            helpers.setStyleProperty("transition", "none", el);
            const { style } = el;
            const current = style.cssText;
            // Without our own values, because it can be already zoomed
            for (const key of ["translate", "scale"]) {
                const original = changedStyles.get(el).original || "";
                const originalStyle = utils.createStyle();
                originalStyle.cssText = original;
                const value = originalStyle.getPropertyValue(key);
                const priority = originalStyle.getPropertyPriority(key);
                style.setProperty(key, value, priority);
            }
            const computed = getComputedStyle(el);
            const [x, y] = computed.transformOrigin.split(" ").map(parseFloat);
            const ownScale = computed.scale;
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
        zoomTopLayer(transition) {
            if (!topLayer.length || targetEl != html)
                return;
            const zoom = 1 + zoomLevel;
            const cursorX = lastZoomOrigin.x - window.scrollX;
            const cursorY = lastZoomOrigin.y - window.scrollY;
            const duration = storage.transition + "ms";
            for (let _a of topLayer) {
                const { el, originX, originY } = _a, own = __rest(_a, ["el", "originX", "originY"]);
                const x = (zoom - 1) * (originX - cursorX) + zoom * (own.translateX + own.shiftX);
                const y = (zoom - 1) * (originY - cursorY) + zoom * (own.translateY + own.shiftY);
                const scale = own.scale.map((value) => value * zoom).join(" ");
                helpers.setStyleProperty("transition", transition || `translate ${duration}, scale ${duration}`, el);
                helpers.setStyleProperty("translate", `${x}px ${y}px`, el);
                helpers.setStyleProperty("scale", scale, el);
            }
        },
        previewOptions(changes) {
            preview = Object.assign(Object.assign({}, preview), changes);
            control.updateOutline();
        },
        /* The popup was closed. It could have saved a value just before that, so
        the last saved one is read again instead of going back to the known one. */
        endPreview() {
            void chrome.runtime.lastError; // E.g. the page went into the bfcache
            const ended = preview;
            chrome.storage.sync.get(null, (response) => {
                storage = Object.assign(Object.assign({}, storage), response);
                if (preview == ended)
                    preview = {};
                control.updateOutline();
            });
        },
        updateOutline() {
            // Saved or canceled. Until then, the old value would show up for a moment.
            for (const key of Object.keys(preview))
                if (preview[key] == storage[key])
                    delete preview[key];
            // Empty after the zoom ends, and before it starts
            if (!changedStyles.has(targetEl))
                return;
            helpers.applyOutline();
            control.resizeBackdrop();
            control.colorScrollbars();
        },
        /* Creates or removes it, depending on the options */
        updateBackdrop() {
            const filter = helpers.getBackdropFilter();
            // SVG documents can't contain it. In fullscreen, the page isn't visible.
            const isPossible = html instanceof HTMLElement && !state.inFullscreenZoom;
            if (!filter || !isPossible)
                return control.removeBackdrop();
            if (!(backdropEl === null || backdropEl === void 0 ? void 0 : backdropEl.isConnected)) {
                backdropEl === null || backdropEl === void 0 ? void 0 : backdropEl.remove();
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
                ((screenshotImg === null || screenshotImg === void 0 ? void 0 : screenshotImg.parentNode) || html).appendChild(backdropEl);
                control.resizeBackdrop();
            }
            const filterEl = backdropEl.shadowRoot.firstChild;
            filterEl.style.setProperty("backdrop-filter", filter);
        },
        removeBackdrop() {
            backdropEl === null || backdropEl === void 0 ? void 0 : backdropEl.remove();
            backdropEl = undefined;
        },
        /* Chrome can't cut a hole in an area much bigger than the window, so it's
        only as big as the window can show at the current zoom level */
        resizeBackdrop(isZoomingIn) {
            if (!backdropEl)
                return;
            const { style } = backdropEl.shadowRoot.firstChild;
            // Until the page stops moving, the old size is still needed
            const transition = `all 0s ${storage.transition}ms`;
            style.transition = isZoomingIn ? transition : "none";
            style.visibility = zoomLevel < 0 ? "visible" : "hidden";
            if (zoomLevel >= 0)
                return;
            const size = 1.02 * (1 / (1 + zoomLevel) - 1);
            style.setProperty("inset", -100 * size + "%");
            if (screenshotImg)
                return; // It covers the middle on its own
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
            while (outlineSheet.cssRules.length > 2)
                outlineSheet.deleteRule(2);
            const { body } = document;
            if (!body)
                return;
            const { transform, filter } = getComputedStyle(body);
            const isContainingBlock = transform != "none" || filter != "none";
            for (const [el, pseudo, selector] of [
                [html, "::after", ""],
                [body, "::before", " > body"],
                [body, "::after", " > body"],
            ]) {
                const { content, position, translate } = getComputedStyle(el, pseudo);
                if (content == "none" || position != "fixed")
                    continue;
                if (translate != "none" || (el == body && isContainingBlock))
                    continue;
                outlineSheet.insertRule(`:root[in-zoom][in-zoom]${selector}${pseudo} {
            ${inherited}
            translate: var(--smoothzoom-left) var(--smoothzoom-top) !important;
            transition: none !important;
          }`, outlineSheet.cssRules.length);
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
            window.scrollTo({ left, top, behavior: "instant" });
        },
        /* If Chrome scrolled the page, it would show some frames before the zoom
        origin and fixed elements are moved, and it wouldn't be animated the same as
        the view, or at all if animations are disabled in the system. */
        scrollView(e) {
            e.preventDefault();
            control.followPage();
            if (!glideFrame) {
                // Ends a smooth scroll that something else started
                const { scrollX: left, scrollY: top } = window;
                window.scrollTo({ left, top, behavior: "instant" });
            }
            const delta = helpers.getWheelDelta(e);
            scrollLimits = control.getScrollLimits();
            isPageLocked = helpers.getPageLock();
            // Touchpads send many small steps, which are already smooth
            const isSmooth = Math.max(Math.abs(delta.x), Math.abs(delta.y)) >= 50;
            const duration = isSmooth ? storage.transition : 0;
            wheelSteps.push(Object.assign(Object.assign({}, delta), { duration, progress: 0 }));
            if (!glideFrame)
                glideFrame = requestAnimationFrame(control.glide);
        },
        /* Runs in each frame until all wheel steps are done. Steps are added up, so
        the speed doesn't jump when a new one starts before the last one ends. */
        glide(now) {
            var _a;
            glideFrame = 0;
            control.followPage(); // Can also stop it
            const delta = { x: 0, y: 0 };
            for (const step of wheelSteps) {
                step.start = (_a = step.start) !== null && _a !== void 0 ? _a : now;
                const { start, duration } = step;
                const progress = duration ? utils.ease((now - start) / duration) : 1;
                delta.x += step.x * (progress - step.progress);
                delta.y += step.y * (progress - step.progress);
                step.progress = progress;
            }
            control.moveView(delta);
            wheelSteps = wheelSteps.filter(({ progress }) => progress < 1);
            if (wheelSteps.length)
                glideFrame = requestAnimationFrame(control.glide);
        },
        stopGlide() {
            cancelAnimationFrame(glideFrame);
            glideFrame = 0;
            wheelSteps = [];
        },
        /* The page can only scroll as far as it can without zoom. After that, the
        wheel moves the view, like the cursor does. Otherwise, the page would scroll
        too far and jump back, and pages that fit in the window couldn't scroll. */
        moveView(delta) {
            const { scrollX, scrollY, innerWidth, innerHeight } = window;
            const target = { x: scrollX, y: scrollY };
            const viewDelta = { x: 0, y: 0 };
            const sizes = { x: innerWidth, y: innerHeight };
            // Makes the content move at the same speed as when the page scrolls
            const speed = zoomLevel > 0 ? (1 + zoomLevel) / zoomLevel : 0;
            for (const axis of ["x", "y"]) {
                let rest = delta[axis];
                if (!rest)
                    continue;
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
                if (isPageLocked[axis])
                    target[axis] = start;
                rest = end - target[axis];
                if (!rest)
                    continue;
                const view = lastZoomOrigin[axis] - lastScroll[axis] + viewDelta[axis];
                const moved = Math.max(0, Math.min(view + rest * speed, sizes[axis]));
                viewDelta[axis] += moved - view;
                if (speed && moved == view + rest * speed)
                    continue;
                // Nothing can move further, so scrolling back shouldn't have to wait
                for (const step of wheelSteps)
                    if (step[axis] * rest > 0)
                        step[axis] = 0;
            }
            if (target.x != scrollX || target.y != scrollY) {
                const behavior = "instant";
                window.scrollTo({ left: target.x, top: target.y, behavior });
                for (const axis of ["x", "y"]) {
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
            if (isContentEnd)
                max += Math.min(0, bottom - startBottom);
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
            if (!movedX && !movedY)
                return;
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
            const isJump = Math.abs(movedX) > Math.abs(left.x) ||
                Math.abs(movedY) > Math.abs(left.y);
            if (isJump && !isViewKept)
                control.stopGlide();
            scrollLimits = limits;
            control.limitScroll();
            control.followScroll();
        },
        limitScroll() {
            const { x, y } = scrollLimits;
            const left = Math.max(x.min, Math.min(window.scrollX, x.max));
            const top = Math.max(y.min, Math.min(window.scrollY, y.max));
            if (left == window.scrollX && top == window.scrollY)
                return;
            window.scrollTo({ left, top, behavior: "instant" });
        },
        disableZoom() {
            let { scrollX: left, scrollY: top } = window;
            if (state.inZoom && top == scrollShift.to)
                top = scrollShift.from;
            scrollShift = { from: 0, to: 0 };
            control.stopGlide();
            htmlAnimation.cancel();
            observer.disconnect();
            state.inZoom = false;
            zoomLevel = 0;
            html.removeAttribute("no-events");
            html.removeAttribute("in-zoom");
            html.removeAttribute("keep-scrollbars");
            const { adoptedStyleSheets = [] } = document;
            if (adoptedStyleSheets.includes(outlineSheet))
                document.adoptedStyleSheets = [...adoptedStyleSheets].filter((sheet) => sheet != outlineSheet);
            control.removeBackdrop();
            topLayer = [];
            roots = [];
            const elements = [...changedStyles.keys()];
            for (const el of elements)
                helpers.restoreStyle(el);
            helpers.skipTransitions(elements);
            // Chrome first lays out the page without its scrollbar, which can make it
            // shorter, so it scrolls up if it was at the end
            if (window.scrollY != top)
                window.scrollTo({ left, top, behavior: "instant" });
            fixedElements = [];
        },
        /* Exits immediately, without the animation */
        stopZoom() {
            control.disableZoom();
            screenshotEl === null || screenshotEl === void 0 ? void 0 : screenshotEl.remove();
            screenshotEl = screenshotImg = undefined;
            targetEl = html;
            state.inFullscreenZoom = false;
            isDoubleClick = false;
        },
        scale(e) {
            control.stopGlide();
            const started = !zoomLevel;
            const zoomType = -Math.sign(e.deltaY);
            const strength = zoomType * helpers.getStrength(storage.strength);
            if (zoomLevel <= 0)
                viewOffset = { x: 0, y: 0 };
            const divisor = zoomLevel < 0 || (started && zoomType == -1) ? 10 : 1;
            let newLevel = zoomLevel + strength / divisor;
            // Steps are 10x smaller below the original size, so never step over it
            if (zoomLevel * newLevel < 0)
                newLevel = 0;
            // Rounding removes leftovers like 5e-17, which would count as zoomed in
            newLevel = Math.max(-0.9, Math.round(newLevel * 1e6) / 1e6);
            control.changeZoomLevel(newLevel);
            this.transformOrigin(e, zoomType, started);
            const isFullscreen = state.inFullscreenZoom;
            const value = isFullscreen ? `${1 + zoomLevel}` : `scale(${1 + zoomLevel})`;
            helpers.setStyleProperty(helpers.getZoomProperty(), value);
            control.zoomTopLayer();
            // The page could have replaced its stylesheets, including ours
            if (targetEl == html)
                control.moveOutline();
            control.colorScrollbars();
        },
        changeZoomLevel(level) {
            const lastLevel = zoomLevel;
            zoomLevel = level;
            // The corners are only rounded while zoomed out
            const isCrossed = lastLevel < 0 != level < 0;
            if (isCrossed && helpers.hasCorners())
                helpers.applyOutline();
            control.resizeBackdrop(level > lastLevel);
        },
        transformOrigin(e, zoomType, started) {
            const isPage = targetEl == html;
            const { clientWidth, clientHeight } = targetEl;
            // The origin doesn't depend on how far other elements are scrolled
            const { scrollLeft, scrollTop } = isPage
                ? targetEl
                : { scrollLeft: 0, scrollTop: 0 };
            let [x, y] = isPage ? [e.pageX, e.pageY] : [e.clientX, e.clientY];
            let transition = `${helpers.getZoomProperty()} ${storage.transition}ms`;
            if (!storage.alwaysFollowCursor) {
                if (zoomLevel < 0) {
                    x = scrollLeft + clientWidth / 2;
                    y = scrollTop + clientHeight / 2;
                }
                else if (!started) {
                    const [lastX, lastY] = [lastZoomOrigin.x, lastZoomOrigin.y];
                    x = lastX - ((lastX - x) / (1 + zoomLevel ** 2)) * zoomType;
                    y = lastY - ((lastY - y) / (1 + zoomLevel ** 2)) * zoomType;
                    const right = scrollLeft + clientWidth;
                    const bottom = scrollTop + clientHeight;
                    x = Math.max(scrollLeft - 3, Math.min(x, right + 3));
                    y = Math.max(scrollTop - 3, Math.min(y, bottom + 3));
                    transition += `, transform-origin ${storage.transition}ms`;
                }
            }
            if (storage.alwaysFollowCursor && isPage) {
                control.moveViewOffset(e);
                x += viewOffset.x;
                y += viewOffset.y;
            }
            lastZoomOrigin = { x, y };
            helpers.setStyleProperty("transition", zoomType ? transition : "none");
            helpers.setTransformOrigin(x, y);
        },
        /* If the wheel moved the view, it doesn't jump back to the cursor. They get
        closer as the cursor moves, so that it still reaches all edges. */
        moveViewOffset({ clientX, clientY }) {
            const cursor = { x: clientX, y: clientY };
            const sizes = { x: window.innerWidth, y: window.innerHeight };
            for (const axis of ["x", "y"]) {
                const size = sizes[axis];
                const last = lastCursor[axis];
                const current = Math.max(0, Math.min(cursor[axis], size));
                cursor[axis] = current;
                if (!viewOffset[axis])
                    continue;
                let view = last + viewOffset[axis];
                if (current < last)
                    view *= current / last;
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
            if (!isScrolled && !viewDelta.x && !viewDelta.y)
                return;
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
            helpers.animateHtml({
                transformOrigin: helpers.getTransformOrigin(x, y),
                "--smoothzoom-top": outline.top + "px",
                "--smoothzoom-left": outline.left + "px",
            });
            // A zoom step could still be in progress
            helpers.setStyleProperty("transition", `transform ${storage.transition}ms`);
            if (!isScrolled) {
                control.zoomTopLayer("none");
                return;
            }
            control.moveFixedElements(positions);
            // Popovers can be attached to the page and scroll with it
            control.remeasureTopLayer();
        },
        async exitZoom(force) {
            if (state.isExitingZoom)
                return;
            if (!isDoubleClick && !helpers.isHoldMode() && !force) {
                isDoubleClick = true;
                return;
            }
            isDoubleClick = false;
            state.isExitingZoom = true;
            control.stopGlide();
            const property = helpers.getZoomProperty();
            const transition = `${property} ${storage.transition}ms`;
            helpers.setStyleProperty("transition", transition);
            helpers.setStyleProperty(property, "none");
            control.changeZoomLevel(0);
            control.zoomTopLayer();
            await utils.sleep(storage.transition);
            control.disableZoom();
            screenshotEl === null || screenshotEl === void 0 ? void 0 : screenshotEl.remove();
            screenshotEl = screenshotImg = undefined;
            targetEl = html;
            state.inFullscreenZoom = false;
            state.isExitingZoom = false;
        },
        createScreenshot() {
            return new Promise((resolve) => {
                const request = { message: "TAKE_SCREENSHOT" };
                chrome.runtime.sendMessage(request, (dataUrl) => {
                    var _a, _b;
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
                        (_b = (_a = el).showPopover) === null || _b === void 0 ? void 0 : _b.call(_a);
                    }
                    helpers.setTargetEl(el);
                    img.onerror = () => {
                        resolve(void 0);
                        alert("Taking screenshots has been disabled by your browser.\n\n" +
                            "Change your browser settings or disable the 'Use screenshot' option from the SmoothZoom popup.");
                        control.exitZoom(true);
                    };
                    img.onload = resolve;
                    img.src = dataUrl;
                });
            });
        },
    };
    const helpers = {
        /* Returns the point of the page under the cursor. A frame can report its
        position from before the last move, so if the position on the screen was used
        instead, the zoom would multiply that error and the view would jump. */
        getFrameCursor(frame, e) {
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
            const pageX = x + (isPage ? htmlOffset.x - html.clientLeft : 0);
            const pageY = y + (isPage ? htmlOffset.y - html.clientTop : 0);
            return {
                clientX: isPage ? pageX - scrollX : x,
                clientY: isPage ? pageY - scrollY : y,
                pageX,
                pageY,
            };
        },
        isZoomReady(e) {
            if (storage.disabledSites.includes(location.hostname))
                return false;
            return ((state.isRightClickPressed && storage.activationKey == "rightClick") ||
                (e.altKey && storage.activationKey == "altKey") ||
                (e.ctrlKey && storage.activationKey == "ctrlKey") ||
                (e.shiftKey && storage.activationKey == "shiftKey"));
        },
        /* E.g. the key was released in another tab or window */
        isReleaseMissed(e) {
            if (e.isFrameEvent || !e.isTrusted)
                return false;
            if (storage.activationKey == "rightClick")
                return state.isRightClickPressed && !(e.buttons & 2);
            return state.inZoom && !e[storage.activationKey];
        },
        isZoomOver(e) {
            return ((e.key == "Alt" && storage.activationKey == "altKey") ||
                (e.key == "Control" && storage.activationKey == "ctrlKey") ||
                (e.key == "Shift" && storage.activationKey == "shiftKey"));
        },
        /* Chrome scrolls sideways with Shift, but still reports it as deltaY */
        getWheelDelta({ shiftKey, deltaX, deltaY, deltaMode }) {
            const isSideways = shiftKey && !deltaX;
            const [x, y] = isSideways ? [deltaY, 0] : [deltaX, deltaY];
            // Same distances that Chrome uses
            if (deltaMode == WheelEvent.DOM_DELTA_LINE)
                return { x: x * 40, y: y * 40 };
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
            const [top, left] = ["--smoothzoom-top", "--smoothzoom-left"];
            helpers.animateHtml({ [top]: "100vh", [left]: "100vw" });
            const style = getComputedStyle(html);
            const [height, width] = [top, left].map((key) => parseFloat(style.getPropertyValue(key)));
            htmlAnimation.cancel();
            return { x: window.innerWidth - width, y: window.innerHeight - height };
        },
        getContentBottom() {
            var _a;
            let bottom = 0;
            for (const el of [...(((_a = document.body) === null || _a === void 0 ? void 0 : _a.children) || [])])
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
        getNestedScroller(e) {
            const delta = helpers.getWheelDelta(e);
            const canScroll = (position, max, delta) => (delta < 0 && Math.abs(position) >= 1) ||
                (delta > 0 && max - Math.abs(position) >= 1);
            for (const el of e.composedPath()) {
                if (!(el instanceof HTMLElement) || el == html)
                    continue;
                const isBody = el == document.body;
                if (isBody && !helpers.isBodyScroller())
                    continue;
                const style = getComputedStyle(el);
                const { overflowX, overflowY, direction } = style;
                const maxX = el.scrollWidth - el.clientWidth;
                const maxY = el.scrollHeight - el.clientHeight;
                // It doesn't let the page scroll when it reaches its end
                const isContained = (behavior, max, delta) => !isBody && behavior != "auto" && max >= 1 && delta != 0;
                // It goes from -maxX to 0 in right-to-left elements
                const left = el.scrollLeft + (direction == "rtl" ? maxX : 0);
                if (/auto|scroll/.test(overflowY))
                    if (canScroll(el.scrollTop, maxY, delta.y) ||
                        isContained(style.overscrollBehaviorY, maxY, delta.y))
                        return el;
                if (/auto|scroll/.test(overflowX))
                    if (canScroll(left, maxX, delta.x) ||
                        isContained(style.overscrollBehaviorX, maxX, delta.x))
                        return el;
            }
            return null;
        },
        /* The popup disables "Hold to zoom" while "Scroll while zoomed" is on */
        isHoldMode() {
            return storage.holdToZoom && !storage.scrollInZoom;
        },
        isScrollMode() {
            return storage.scrollInZoom && targetEl == html;
        },
        /* Elements that could be fixed. Reading rules is faster, but checking each
        element always works. */
        queryFixed(root, parent = root) {
            var _a;
            const signature = utils.getStylesSignature(root);
            let cached = selectorCache.get(root);
            if ((cached === null || cached === void 0 ? void 0 : cached.signature) != signature || !signature) {
                const selectors = (_a = utils.getFixedElementSelectors(root)) === null || _a === void 0 ? void 0 : _a.join(",");
                cached = { signature, selectors };
                selectorCache.set(root, cached);
            }
            return utils.queryAll(parent, cached.selectors || "*");
        },
        getFixedElements(searchedRoots) {
            var _a;
            const elements = [];
            let hasParts = false;
            for (const root of searchedRoots) {
                const candidates = helpers.queryFixed(root);
                // Undefined if they can't be read
                const selectors = (_a = selectorCache.get(root)) === null || _a === void 0 ? void 0 : _a.selectors;
                if (selectors === null || selectors === void 0 ? void 0 : selectors.includes("::part("))
                    hasParts = true;
                if (root instanceof ShadowRoot) {
                    candidates.push(root.host);
                    if (!selectors || selectors.includes("::slotted("))
                        candidates.push(...root.host.children);
                }
                elements.push(...candidates.filter(helpers.isFixed));
            }
            if (hasParts)
                for (const root of searchedRoots)
                    if (root instanceof ShadowRoot)
                        for (const el of root.querySelectorAll("[part]"))
                            if (helpers.isFixed(el))
                                elements.push(el);
            return [...new Set(elements)];
        },
        getTopLayer() {
            if (!topLayerSelector)
                return [];
            const elements = [];
            // Already known while zoomed. Finding them is slow on large pages.
            for (const root of roots.length ? roots : utils.getRoots())
                for (const el of root.querySelectorAll(topLayerSelector))
                    elements.push(el);
            return elements.filter((el) => {
                // Chrome already moves these along with the zoomed element
                const { positionAnchor, positionArea } = getComputedStyle(el);
                if (positionAnchor === null || positionAnchor === void 0 ? void 0 : positionAnchor.startsWith("--"))
                    return false;
                // Attached to the button that opened it. It used to be the default.
                const { positionAnchor: initial } = getComputedStyle(html);
                if (positionAnchor == "auto" && initial != "auto")
                    return false;
                if (positionArea && positionArea != "none")
                    return false;
                // Zooming would make these fixed to the dialog instead of the viewport
                const root = el.getRootNode();
                return !helpers
                    .queryFixed(root, el)
                    .some((child) => getComputedStyle(child).position == "fixed");
            });
        },
        /* If an element below the viewport has content that extends into it */
        isContentVisible(el, top) {
            const elTop = el.getBoundingClientRect().top;
            const scale = html.getBoundingClientRect().width / html.offsetWidth || 1;
            return [...el.querySelectorAll("*")].some((child) => {
                const rect = child.getBoundingClientRect();
                const childTop = top + (rect.top - elTop) / scale;
                return rect.width && rect.height && childTop < window.innerHeight;
            });
        },
        isFixed(el) {
            const style = getComputedStyle(el);
            if (style.position != "fixed")
                return false;
            // Positioned next to another element, which also works while zoomed
            const anchor = style.positionAnchor;
            if (anchor === null || anchor === void 0 ? void 0 : anchor.startsWith("--"))
                return false;
            // Elements stay in the top layer while they fade out
            const host = el.closest("dialog, [popover]");
            if (host === null || host === void 0 ? void 0 : host.hasAttribute("popover"))
                return false;
            if (host && topLayerSelector && host.matches(topLayerSelector))
                return false;
            if (host && getComputedStyle(host).overlay == "auto")
                return false;
            if (!el.getClientRects().length)
                return false;
            // With an offsetParent, it's fixed to that element and not the viewport.
            // While zoomed, everything is fixed to html, reported as html or body.
            const { offsetParent } = el;
            if (!offsetParent || offsetParent == html)
                return true;
            // It is also set if an ancestor has a different CSS zoom
            if (utils.getCSSZoom(offsetParent) != utils.getCSSZoom(el))
                return true;
            return (helpers.isTransformed() &&
                offsetParent == document.body &&
                getComputedStyle(offsetParent).transform == "none");
        },
        /* Chrome ignores the transform of fullscreen elements, but not their scale */
        getZoomProperty() {
            return state.inFullscreenZoom ? "scale" : "transform";
        },
        /* If it's in a shadow root, the document only returns the host */
        getFullscreenEl() {
            var _a;
            let el = document.fullscreenElement || html;
            let inner = el;
            while ((inner = (_a = utils.getShadowRoot(el)) === null || _a === void 0 ? void 0 : _a.fullscreenElement))
                el = inner;
            return el;
        },
        isTransformed() {
            return !["", "none"].includes(html.style.transform);
        },
        /* Position in the viewport, as if the page wasn't zoomed */
        getViewportOffset(el) {
            const { top, left } = el.getBoundingClientRect();
            if (!helpers.isTransformed())
                return { top, left };
            const page = html.getBoundingClientRect();
            const scale = page.width / html.offsetWidth;
            return {
                top: (top - page.top) / scale - html.clientTop,
                left: (left - page.left) / scale - html.clientLeft,
            };
        },
        /* Positions that keep these in the same place of the viewport */
        getOutlinePosition() {
            const zoom = utils.getCSSZoom(html);
            return {
                top: (window.scrollY - htmlOffset.y) / zoom,
                left: (window.scrollX - htmlOffset.x + leftGutter) / zoom,
            };
        },
        getFixedPositions() {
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
        getStrength(percentage) {
            if (percentage < 0.5)
                return 0.25 + 1.5 * percentage;
            return 1 + 6 * (percentage - 0.5);
        },
        /* Including the ones that aren't saved yet */
        getOptions() {
            return Object.assign(Object.assign({}, storage), preview);
        },
        getOutline() {
            const { showOutline, outlineColor } = helpers.getOptions();
            return showOutline ? "3px solid " + outlineColor : "none";
        },
        /* A box-shadow big enough to cover everything outside the viewport, even
        at the minimum zoom level (0.1) */
        getBackground() {
            const options = helpers.getOptions();
            if (!options.customBackground)
                return "none";
            const { backgroundGlow } = options;
            const background = "0 0 0 1000vmax " + helpers.getBackgroundColor();
            if (!backgroundGlow)
                return background;
            const [blur, spread] = [backgroundGlow, backgroundGlow / 4];
            return `0 0 ${blur}px ${spread}px ${options.outlineColor}, ${background}`;
        },
        getBackgroundColor() {
            const { backgroundColor, backgroundOpacity } = helpers.getOptions();
            const alpha = Math.round(backgroundOpacity * 255).toString(16);
            return backgroundColor + alpha.padStart(2, "0");
        },
        getBackdropFilter() {
            const _a = helpers.getOptions(), { customBackground, backgroundOpacity } = _a, options = __rest(_a, ["customBackground", "backgroundOpacity"]);
            const { backgroundBlur, backgroundGrayscale } = options;
            if (!customBackground || backgroundOpacity == 1)
                return "";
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
                const transition = `border-radius ${storage.transition}ms`;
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
            const { properties } = changedStyles.get(targetEl);
            if (!helpers.hasCorners() && !properties.has("border-radius"))
                return;
            helpers.setStyleProperty("border-radius", radius);
            if (screenshotImg)
                helpers.setStyleProperty("border-radius", radius, screenshotImg);
            // Otherwise, the content would stick out of the corners
            else if (getComputedStyle(targetEl).overflow == "visible")
                helpers.setStyleProperty("overflow", "clip");
        },
        setTargetEl(el) {
            targetEl = el;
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
            const { adoptedStyleSheets = [] } = document;
            if (!adoptedStyleSheets.includes(outlineSheet))
                document.adoptedStyleSheets = [
                    ...adoptedStyleSheets,
                    outlineSheet,
                ];
        },
        setOutlineProperty(key, value) {
            helpers.addOutlineSheet();
            const rule = outlineSheet.cssRules[0];
            rule.style.setProperty(key, value, "important");
        },
        /* The opposite of setTransformOrigin(), in the middle of a transition */
        getShownOrigin() {
            const zoom = utils.getCSSZoom(html);
            const { transformOrigin } = getComputedStyle(html);
            const [x, y] = transformOrigin.split(" ").map(parseFloat);
            return {
                x: x * zoom + htmlOffset.x - html.clientLeft,
                y: y * zoom + htmlOffset.y - html.clientTop,
            };
        },
        getTransformOrigin(x, y) {
            if (targetEl == html) {
                // It's relative to the border box of html, and not to the page
                const zoom = utils.getCSSZoom(html);
                x = (x - htmlOffset.x + html.clientLeft) / zoom;
                y = (y - htmlOffset.y + html.clientTop) / zoom;
            }
            else if (state.inFullscreenZoom) {
                const zoom = utils.getCSSZoom(targetEl);
                [x, y] = [x / zoom, y / zoom];
            }
            return `${x}px ${y}px`;
        },
        setTransformOrigin(x, y) {
            const origin = helpers.getTransformOrigin(x, y);
            helpers.stopHtmlAnimation();
            this.setStyleProperty("transform-origin", origin);
        },
        animateHtml(values) {
            const keyframes = {};
            for (const key of Object.keys(values))
                keyframes[key] = [values[key], values[key]];
            htmlAnimation.effect.setKeyframes(keyframes);
            htmlAnimation.currentTime = 0; // Applies them without playing
        },
        /* Moves its values to the style attribute, which it overrides */
        stopHtmlAnimation() {
            if (htmlAnimation.playState == "idle")
                return;
            const { x, y } = lastZoomOrigin;
            const origin = helpers.getTransformOrigin(x, y);
            control.moveOutline();
            helpers.setStyleProperty("transform-origin", origin, html);
            htmlAnimation.cancel();
        },
        /* Animations can't change important properties */
        getPriority(key, el) {
            const isAnimated = key == "transform-origin" || key.startsWith("--");
            return el == html && isAnimated ? "" : "important";
        },
        setStyleProperty(key, value, el = targetEl) {
            const changed = changedStyles.get(el) || {
                original: el.getAttribute("style"),
                properties: new Map(),
                history: new Set(),
            };
            changed.properties.set(key, value);
            changedStyles.set(el, changed);
            el.style.setProperty(key, value, helpers.getPriority(key, el));
            changed.history.add(key + ": " + el.style.getPropertyValue(key));
        },
        /* Restores the original style, but keeps what the page itself changed in
        the meantime, e.g. a dialog that was closed while zoomed */
        restoreStyle(el) {
            if (!changedStyles.has(el))
                return;
            const { original, properties, history } = changedStyles.get(el);
            changedStyles.delete(el);
            const before = utils.createStyle();
            const expected = utils.createStyle();
            before.cssText = expected.cssText = original || "";
            for (const [key, value] of properties)
                expected.setProperty(key, value, helpers.getPriority(key, el));
            if (el.style.cssText == expected.cssText) {
                if (original == null)
                    helpers.removeStyle(el);
                else
                    el.setAttribute("style", original);
                return;
            }
            // Applies only what the page changed. Copying our properties back instead
            // would lose shorthands with variables, because their longhands are empty.
            for (const key of new Set([...el.style, ...expected])) {
                const value = el.style.getPropertyValue(key);
                const priority = el.style.getPropertyPriority(key);
                // The page could have saved our style and set it again later
                const isOurs = priority == helpers.getPriority(key, el) &&
                    history.has(key + ": " + value);
                const isChanged = value != expected.getPropertyValue(key) ||
                    priority != expected.getPropertyPriority(key);
                if (isChanged && !isOurs)
                    before.setProperty(key, value, priority);
            }
            if (before.length)
                el.setAttribute("style", before.cssText);
            else
                helpers.removeStyle(el);
        },
        /* Without reading it first, Chrome leaves an empty attribute */
        removeStyle(el) {
            el.getAttribute("style");
            el.removeAttribute("style");
        },
        isAutoHeight(el) {
            var _a, _b;
            const styles = (_b = (_a = el).computedStyleMap) === null || _b === void 0 ? void 0 : _b.call(_a);
            const isAuto = (key) => /^(auto|none|0px)$/.test(styles.get(key));
            return ((styles === null || styles === void 0 ? void 0 : styles.get("height")) == "auto" &&
                ["min-height", "max-height", "aspect-ratio"].every(isAuto) &&
                (styles.get("top") == "auto" || styles.get("bottom") == "auto"));
        },
        /* If the page changed the style after us */
        isStyleReplaced(el) {
            const { original, properties } = changedStyles.get(el);
            const expected = utils.createStyle();
            expected.cssText = original || "";
            for (const [key, value] of properties)
                expected.setProperty(key, value, helpers.getPriority(key, el));
            return el.style.cssText != expected.cssText;
        },
        getFixedInside(parent) {
            return fixedElements
                .map(({ el }) => el)
                .filter((el) => el != parent && parent.contains(el));
        },
        /* Elements with a CSS transition would fly back to their position */
        skipTransitions(elements) {
            const styles = elements.map((el) => el.getAttribute("style"));
            for (const el of elements)
                el.style.setProperty("transition", "none", "important");
            html.getBoundingClientRect(); // Applies the styles
            elements.forEach((el, i) => {
                const style = styles[i];
                if (style == null)
                    helpers.removeStyle(el);
                else
                    el.setAttribute("style", style);
            });
        },
        updateStorage(key, value) {
            storage[key] = value !== null && value !== void 0 ? value : defaultStorage[key]; // Empty after a reset
        },
    };
    const utils = {
        /* Works in SVG documents too, unlike document.createElement() */
        createStyle() {
            const namespace = "http://www.w3.org/1999/xhtml";
            return document.createElementNS(namespace, "p").style;
        },
        /* Some selectors are only valid in stylesheets, e.g. with a namespace */
        queryAll(root, selectors) {
            try {
                return [...root.querySelectorAll(selectors)];
            }
            catch (_a) {
                return [...root.querySelectorAll("*")];
            }
        },
        getCSSZoom(el) {
            return el.currentCSSZoom || 1;
        },
        /* Not using setTimeout because it never fires on pages with blocked
        JavaScript, which made it impossible to exit the zoom. */
        sleep(ms) {
            const animation = new Animation(new KeyframeEffect(null, null, ms));
            animation.play();
            return animation.finished;
        },
        /* The same easing that CSS transitions use by default. The animation never
        plays, it only does the math. */
        ease(progress) {
            easing.currentTime = Math.max(0, Math.min(progress, 1));
            return easing.effect.getComputedTiming().progress;
        },
        getHTMLScrollbarsWidth() {
            const { clientWidth, clientHeight } = html;
            const { innerWidth, innerHeight } = window;
            return { x: innerWidth - clientWidth, y: innerHeight - clientHeight };
        },
        /* Closed ones are only checked on custom elements, to keep it fast */
        getShadowRoot(el) {
            const { shadowRoot } = el;
            if (shadowRoot || !el.localName.includes("-"))
                return shadowRoot;
            return (extensionDOM === null || extensionDOM === void 0 ? void 0 : extensionDOM.openOrClosedShadowRoot(el)) || null;
        },
        /* Yields the document and all shadow roots */
        getRoots: function* getRoots(root = document) {
            yield root;
            for (const el of root.querySelectorAll("*")) {
                const shadowRoot = utils.getShadowRoot(el);
                if (shadowRoot)
                    yield* getRoots(shadowRoot);
            }
        },
        findFrame(source) {
            let frame = frames.get(source);
            if (frame === null || frame === void 0 ? void 0 : frame.isConnected)
                return frame;
            for (const root of utils.getRoots())
                for (const el of root.querySelectorAll("frame, iframe"))
                    if (el.contentWindow == source) {
                        frame = el;
                        frames.set(source, frame);
                        return frame;
                    }
        },
        shareState(newState) {
            const windows = new Set(frames.keys());
            for (const frame of document.querySelectorAll("frame, iframe")) {
                const { contentWindow } = frame;
                if (contentWindow)
                    windows.add(contentWindow);
            }
            for (const frameWindow of windows)
                if (frameWindow.closed)
                    frames.delete(frameWindow);
                else
                    frameWindow.postMessage(newState, "*");
        },
        /* Converts the cursor position inside a frame to one in this document */
        getFramePoint(frame, { clientX, clientY }) {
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
        getHolePath(width, height, size, radius) {
            const [x, y] = [width * size, height * size];
            const r = Math.min(radius, width / 2, height / 2);
            const [w, h] = [width - 2 * r, height - 2 * r];
            const arc = `a${r} ${r} 0 0 1`;
            return (`M0 0H${width + 2 * x}V${height + 2 * y}H0Z` +
                `M${x + r} ${y}h${w}${arc} ${r} ${r}v${h}${arc} ${-r} ${r}` +
                `h${-w}${arc} ${-r} ${-r}v${-h}${arc} ${r} ${-r}Z`);
        },
        getStyleSheets(root) {
            const { adoptedStyleSheets = [] } = root;
            return [...root.styleSheets, ...adoptedStyleSheets];
        },
        /* Changes when rules get added or removed. Empty if they can't be read. */
        getStylesSignature(root) {
            try {
                return utils
                    .getStyleSheets(root)
                    .map((sheet) => (sheet.disabled ? "-" : sheet.cssRules.length))
                    .join();
            }
            catch (_a) {
                return "";
            }
        },
        /* Returns undefined if a stylesheet can't be read because of CORS, or if it
        has selectors that only work inside of @scope */
        getFixedElementSelectors(root) {
            const selectors = ["[style*='position:fixed'],[style*='position: fixed']"];
            // Rules can be nested in @media, @supports, @layer, @import or other rules
            const readRules = (rules, parent = "") => {
                var _a;
                for (const rule of rules) {
                    let selector = parent;
                    if (rule instanceof CSSStyleRule) {
                        selector = rule.selectorText;
                        if (parent)
                            selector = selector.replace(/&/g, `:is(${parent})`);
                    }
                    // Includes CSSNestedDeclarations, e.g. @media inside of a style rule
                    const position = (_a = rule.style) === null || _a === void 0 ? void 0 : _a.position;
                    if (selector && /fixed|var\(/.test(position))
                        selectors.push(selector);
                    const isScope = rule.constructor.name == "CSSScopeRule";
                    if (isScope && /fixed|var\(/.test(rule.cssText))
                        throw rule;
                    if (rule instanceof CSSImportRule && rule.styleSheet)
                        readRules(rule.styleSheet.cssRules);
                    const { cssRules } = rule;
                    if (cssRules === null || cssRules === void 0 ? void 0 : cssRules.length)
                        readRules(cssRules, selector);
                }
            };
            try {
                for (const sheet of utils.getStyleSheets(root))
                    if (!sheet.disabled)
                        readRules(sheet.cssRules);
            }
            catch (_a) {
                return;
            }
            return selectors;
        },
    };
    /* Listeners Registration */
    const observer = new MutationObserver(listeners.onMutation);
    const state = new Proxy(sharedState, { set: listeners.onStateChange });
    const options = { passive: false, capture: true };
    function addListeners() {
        window.addEventListener("wheel", listeners.onWheel, options);
        /* Mouse events don't fire if the page cancels pointerdown, and pointerdown
        and pointerup don't fire while another button is pressed. */
        window.addEventListener("pointermove", listeners.onMousemove, true);
        // Pointer events don't fire while something is dragged
        window.addEventListener("dragover", listeners.onMousemove, true);
        window.addEventListener("pointerdown", listeners.onMousedown, true);
        window.addEventListener("mousedown", listeners.onMousedown, true);
        window.addEventListener("pointerup", listeners.onMouseup, true);
        window.addEventListener("mouseup", listeners.onMouseup, true);
        window.addEventListener("contextmenu", listeners.onContextmenu, true);
        window.addEventListener("keydown", listeners.onKeydown, true);
        window.addEventListener("click", listeners.onClick, true);
        window.addEventListener("hashchange", listeners.onHashchange);
        window.addEventListener("keyup", listeners.onKeyup, true);
        window.addEventListener("scroll", listeners.onScroll, true);
        window.addEventListener("focus", listeners.onFocus, true);
        window.addEventListener("animationend", listeners.onAnimationend, true);
        window.addEventListener("fullscreenchange", listeners.onFullscreenchange, true);
        window.addEventListener("toggle", listeners.onToggle, true);
        window.addEventListener("beforeprint", listeners.onBeforeprint);
        window.addEventListener("resize", listeners.onResize);
        window.addEventListener("pagehide", listeners.onPagehide);
        window.addEventListener("stop-zoom", listeners.onStopZoom);
        window.addEventListener("message", listeners.onMessage);
    }
    addListeners();
    // document.open() removes them. Adding the same ones twice does nothing.
    new MutationObserver(listeners.onRootReplaced).observe(document, { childList: true });
})();
