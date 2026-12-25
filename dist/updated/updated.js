"use strict";
/* The page that opens after an update. It scrolls like any other page, and the
scroll position decides how far it is zoomed in. Because of that, the keyboard,
touchpads and the zoom of the extension itself work without any extra code. */
(() => {
    const { min, max, abs, exp, log, round, hypot } = Math;
    const { scenes, state, smooth } = world;
    const lastStop = scenes.length; // Shows the first scene again
    const degreesPerPixel = 0.0011;
    const find = (selector) => document.querySelector(selector);
    const findAll = (selector) => [
        ...document.querySelectorAll(selector),
    ];
    const html = document.documentElement;
    const trackEl = find("#track");
    const stageEl = find("#stage");
    const canvas = find("#world");
    const previousCanvas = find("#previous");
    const listEl = find("#list");
    const navEl = find("nav");
    const captionEls = findAll(".caption");
    const ctx = canvas.getContext("2d", { alpha: false });
    const previousCtx = previousCanvas.getContext("2d");
    const systemMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    /* Without motion, scenes fade into each other instead of zooming */
    let isCalm = systemMotion.matches;
    /* Size of the stage, and the point where it zooms in */
    let width = 0;
    let height = 0;
    let focus = { x: 0, y: 0 };
    let unit = 1; // Pixels per unit of the scenes
    let resolution = 1;
    let stops = [];
    /* Natural logarithm of the zoom at each stop */
    let depths = [];
    /* The scroll position that is shown. It follows the real one smoothly. */
    let position = 0;
    let speed = 0;
    let stiffness = 12;
    let current = -1;
    /* From 1 to 0 while the page zooms out through all scenes at the start */
    let intro = 0;
    /* How many pictures were already drawn before the start, see warmUp() */
    let warmedUp = 0;
    let frame = 0;
    let lastFrame = 0;
    /* The wheel can move the zoomed view without scrolling the page */
    let busyUntil = 0;
    let lastScroll = { time: 0, y: 0 };
    let direction = 1;
    /* The part of the stage that is visible while the extension zooms it */
    let lens = { x: 0, y: 0, zoom: 1 };
    let isPicking = false;
    const storage = {
        activationKey: "rightClick",
        alwaysFollowCursor: true,
        scrollInZoom: false,
        showOutline: true,
        outlineColor: "#ff0000",
        customBackground: false,
        backgroundColor: "#000000",
        strength: 0.5,
        transition: 200,
    };
    const defaultStorage = Object.assign({}, storage);
    /* Layout */
    function layout() {
        const wasAt = stops.length ? getTargetStop() : 0;
        const wasInList = wasAt && window.scrollY > stops[lastStop].end;
        const listTop = listEl.getBoundingClientRect().top;
        width = stageEl.clientWidth;
        height = stageEl.clientHeight;
        focus = { x: round(width * 0.66), y: round(height * 0.5) };
        unit = min(width / 1600, height / 900);
        state.area = {
            left: -focus.x / unit,
            top: -focus.y / unit,
            right: (width - focus.x) / unit,
            bottom: (height - focus.y) / unit,
        };
        // More pixels than this would be too slow for integrated GPUs
        const limit = Math.sqrt(6e6 / (width * height));
        resolution = min(devicePixelRatio, limit);
        canvas.width = round(width * resolution);
        canvas.height = round(height * resolution);
        stops = [];
        depths = [0];
        // How long the page stays at each scene
        const pauses = [0, 620, 160, 160, 160, 320, 360, 160, 0];
        let start = 0;
        for (let i = 0; i <= lastStop; i++) {
            const pause = isCalm ? max(150, pauses[i]) : pauses[i];
            stops.push({ start, end: start + pause });
            const depth = log(scenes[i % lastStop].hole(1).ratio);
            depths.push(depths[i] + depth);
            start += pause + round(isCalm ? 100 : 180 + depth * 75);
        }
        const captionWidth = focus.x - 345 * unit - max(28, width * 0.05) - 24;
        stageEl.style.setProperty("--unit", unit + "px");
        stageEl.style.setProperty("--focus-x", focus.x + "px");
        stageEl.style.setProperty("--caption", min(captionWidth, 780) + "px");
        trackEl.style.height = stops[lastStop].end + height + "px";
        // The scroll positions of the stops could have changed
        if (wasInList)
            scrollTo(window.scrollY + listEl.getBoundingClientRect().top - listTop);
        else if (wasAt)
            scrollTo(stops[wasAt].start);
        position = getTarget();
        requestFrame();
    }
    function onResize() {
        const { clientWidth, clientHeight } = stageEl;
        if (clientWidth != width || clientHeight != height)
            layout();
    }
    function getTarget() {
        return max(0, min(window.scrollY, stops[lastStop].end));
    }
    function scrollTo(top) {
        window.scrollTo({ top, behavior: "instant" });
    }
    function goTo(index) {
        stiffness = 4.5;
        scrollTo(stops[max(0, min(index, lastStop))].start);
    }
    /* Where in the chain of scenes a scroll position is */
    function locate(y) {
        let index = 0;
        // Chrome rounds the scroll position
        while (index < lastStop && y > stops[index + 1].start - 1)
            index++;
        const { start, end } = stops[index];
        if (index == lastStop)
            return { index, progress: 1, dive: 0 };
        const progress = end > start ? max(0, min((y - start) / (end - start), 1)) : 1;
        // Moves a bit all the time, so that each step of the wheel does something
        const drift = isCalm ? 0 : 0.012;
        if (y < end)
            return { index, progress, dive: progress * drift };
        const x = (y - end) / (stops[index + 1].start - end);
        // Mostly even, but starts and ends slowly
        const eased = 0.35 * x + 0.65 * smooth(x);
        const minimum = end > start ? drift : 0;
        return { index, progress: 1, dive: minimum + (1 - minimum) * eased };
    }
    /* Frames. They are only requested while something moves. */
    function requestFrame() {
        if (!frame)
            frame = requestAnimationFrame(onFrame);
    }
    function onFrame(now) {
        frame = 0;
        // The page could have been in the background in the meantime
        const seconds = lastFrame ? min((now - lastFrame) / 1000, 0.05) : 1 / 60;
        let isMoving = isCalm ? moveCalmly() : move(seconds);
        if (isCalm)
            world.moveNeedles(Infinity);
        else if (abs(getDepth() - 3) < 1 && world.moveNeedles(seconds))
            isMoving = true;
        const isBulging = current == 6 && !isCalm;
        if (isBulging && world.moveBulge(seconds, isPointerInside))
            isMoving = true;
        if (moveLens())
            isMoving = true;
        if (now < busyUntil)
            isMoving = true;
        draw();
        stageEl.classList.toggle("moving", isMoving);
        lastFrame = isMoving ? now : 0;
        if (isMoving)
            requestFrame();
    }
    function move(seconds) {
        const target = getTarget();
        if (intro) {
            if (warmUp())
                return true;
            intro = max(0, intro - seconds / 3.6);
            position = getIntroPosition(intro);
            if (!intro)
                stageEl.classList.remove("intro");
            return true;
        }
        // Nothing to animate if the list covers it
        if (window.scrollY > stops[lastStop].end + height - 2)
            position = target;
        // A spring that doesn't bounce
        const steps = 4;
        for (let i = 0; i < steps; i++) {
            const pull = stiffness ** 2 * (target - position) - 2 * stiffness * speed;
            speed += (pull * seconds) / steps;
            position += (speed * seconds) / steps;
        }
        // The "scrollend" event can fire after each step of the wheel
        const hasScrollEnded = performance.now() - lastScroll.time > 180;
        if (hasScrollEnded && abs(target - position) < 15 && settle())
            return true;
        if (abs(target - position) > 0.2 || abs(speed) > 2)
            return true;
        position = target;
        speed = 0;
        return !hasScrollEnded;
    }
    /* Finishes the way to the next scene, or goes back if it just started. Returns
    if there is still some way to go. */
    function settle() {
        if (html.hasAttribute("in-zoom"))
            return false;
        const target = getTarget();
        const { index } = locate(target);
        const { end } = stops[index];
        if (index == lastStop || target <= end)
            return false;
        const { start: next } = stops[index + 1];
        const passed = (target - end) / (next - end);
        const isForward = direction > 0 ? passed > 0.1 : passed > 0.9;
        stiffness = 4.5;
        scrollTo(isForward ? next : end);
        return true;
    }
    /* The first time that something is drawn takes a lot longer. Everything is
    drawn once on the hidden canvas while the page still stands still, one picture
    per frame. Returns if there is something left. */
    function warmUp() {
        const step = 0.5;
        const depth = warmedUp * step;
        if (depth >= lastStop)
            return false;
        warmedUp++;
        const index = Math.floor(depth);
        const { start, end } = stops[index];
        const { start: next } = stops[index + 1];
        const y = depth == index ? start : end + (next - end) * (depth - index);
        copyCanvas();
        drawPicture(previousCtx, y);
        return true;
    }
    function copyCanvas() {
        const { width, height } = canvas;
        if (previousCanvas.width != width || previousCanvas.height != height)
            Object.assign(previousCanvas, { width, height });
        previousCtx.setTransform(1, 0, 0, 1, 0, 0);
        previousCtx.drawImage(canvas, 0, 0);
    }
    /* Slow at the start and even slower at the end */
    function getIntroPosition(left) {
        const x = 1 - left;
        const eased = smooth(x) ** 0.9;
        const depth = depths[lastStop] * (1 - eased);
        let index = 0;
        while (index < lastStop - 1 && depth >= depths[index + 1])
            index++;
        const { end } = stops[index];
        const dive = (depth - depths[index]) / (depths[index + 1] - depths[index]);
        // The opposite of locate()
        let [low, high] = [0, 1];
        for (let i = 0; i < 20; i++) {
            const middle = (low + high) / 2;
            if (0.35 * middle + 0.65 * smooth(middle) < dive)
                low = middle;
            else
                high = middle;
        }
        return end + low * (stops[index + 1].start - end);
    }
    function moveCalmly() {
        const target = getTarget();
        const { index, dive } = locate(target);
        const next = index + (dive > 0.5 ? 1 : 0);
        if (next != current && current >= 0) {
            copyCanvas();
            previousCanvas.style.transform = canvas.style.transform;
            const keyframes = { opacity: [1, 0] };
            previousCanvas.animate(keyframes, { duration: 450, easing: "ease-in-out" });
        }
        position = max(stops[next].start, min(target, stops[next].end));
        return false;
    }
    function getDepth() {
        const { index, dive } = locate(position);
        return index + dive;
    }
    /* The extension stretches the page, which would make the canvas blurry. It
    gets smaller instead, and covers only the visible part, so it's always sharp.
    Returns if the zoom is still changing. */
    function moveLens() {
        const isZoomed = html.hasAttribute("in-zoom") || isFullscreenZoomed();
        let isMoving = false;
        lens = { x: 0, y: 0, zoom: 1 };
        if (isZoomed) {
            const rect = stageEl.getBoundingClientRect();
            const zoom = rect.width / width;
            isMoving = [html, stageEl].some((el) => el.getAnimations().some(({ playState }) => playState == "running"));
            // The next frame of a zoom that gets smaller shows a bit more
            const size = isMoving ? 1.25 / zoom : 1 / zoom;
            if (size < 1) {
                const [visibleWidth, visibleHeight] = [width * size, height * size];
                const x = (width / 2 - rect.left) / zoom - visibleWidth / 2;
                const y = (height / 2 - rect.top) / zoom - visibleHeight / 2;
                lens = {
                    x: max(0, min(x, width - visibleWidth)),
                    y: max(0, min(y, height - visibleHeight)),
                    zoom: 1 / size,
                };
            }
        }
        const { x, y, zoom } = lens;
        canvas.style.transform =
            zoom == 1 ? "" : `translate(${x}px, ${y}px) scale(${1 / zoom})`;
        return isMoving;
    }
    function isFullscreenZoomed() {
        return document.fullscreenElement == stageEl && !!stageEl.style.scale;
    }
    /* Drawing */
    function draw() {
        const { index, dive, x, y, ratio, zoom, moved } = drawPicture(ctx, position);
        const next = index + (dive > 0.5 ? 1 : 0);
        if (next != current)
            setCurrent(next);
        if (intro || isCalm)
            return;
        captionEls.forEach((el, i) => {
            if (i == index) {
                const opacity = 1 - smooth(dive, 0.03, 0.24);
                placeCaption(el, moved.x, moved.y, zoom, opacity);
            }
            else if (i == index + 1) {
                const opacity = smooth(dive, 0.8, 0.97);
                const left = moved.x + x * zoom * unit;
                const top = moved.y + y * zoom * unit;
                placeCaption(el, left, top, zoom / ratio, opacity);
            }
            else
                placeCaption(el, 0, 0, 1, 0);
        });
    }
    function drawPicture(ctx, scrolled) {
        const { index, progress, dive } = locate(scrolled);
        const { hole } = scenes[index % lastStop];
        const { x, y, ratio } = hole(progress);
        const zoom = ratio ** dive;
        // The point that doesn't move, like the cursor while zooming
        const still = { x: (x * ratio) / (ratio - 1), y: (y * ratio) / (ratio - 1) };
        const moved = {
            x: still.x * (1 - zoom) * unit,
            y: still.y * (1 - zoom) * unit,
        };
        state.turn = scrolled * degreesPerPixel;
        const [left, top] = [focus.x + moved.x, focus.y + moved.y];
        drawScene(ctx, index, progress, left, top, unit * zoom);
        drawMagnification(ctx, depths[index] + log(ratio) * dive, index + dive);
        return { index, dive, x, y, ratio, zoom, moved };
    }
    function placeCaption({ style }, x, y, zoom, opacity) {
        style.visibility = opacity ? "" : "hidden";
        if (!opacity)
            return;
        style.opacity = String(opacity);
        const isStill = abs(zoom - 1) < 1e-4;
        style.transform = isStill ? "" : `translate(${x}px, ${y}px) scale(${zoom})`;
    }
    /* x and y are the position of its center on the stage. Then it draws the next
    scene in its hole, and so on. */
    function drawScene(ctx, index, progress, x, y, scale) {
        const scene = scenes[index % lastStop];
        const area = {
            left: (lens.x - x) / scale,
            top: (lens.y - y) / scale,
            right: (lens.x + width / lens.zoom - x) / scale,
            bottom: (lens.y + height / lens.zoom - y) / scale,
        };
        const { x: holeX, y: holeY, ratio } = scene.hole(progress);
        const [nextX, nextY] = [x + holeX * scale, y + holeY * scale];
        const nextScale = scale / ratio;
        const next = scenes[(index + 1) % lastStop];
        const visibility = smooth(nextScale / unit, 0.012, 0.07);
        ctx.save();
        const pixels = resolution * lens.zoom;
        ctx.setTransform(pixels * scale, 0, 0, pixels * scale, pixels * (x - lens.x), pixels * (y - lens.y));
        scene.draw({ ctx, area, zoom: scale / unit, progress });
        scene.cut(ctx, progress);
        if (visibility)
            drawScene(ctx, index + 1, 0, nextX, nextY, nextScale);
        if (visibility < 1) {
            ctx.globalAlpha = 1 - visibility;
            ctx.fillStyle = next.cover();
            const { left, top, right, bottom } = area;
            ctx.fillRect(left, top, right - left, bottom - top);
        }
        ctx.restore();
    }
    function drawMagnification(ctx, depth, scene) {
        const value = exp(depth);
        const digits = value > 1 && value < 10 ? 1 : 0;
        const text = value.toLocaleString("en-US", {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits,
        });
        const isLight = [1, 4, 6].includes(round(scene));
        const pixels = resolution * lens.zoom;
        ctx.setTransform(pixels, 0, 0, pixels, -lens.x * pixels, -lens.y * pixels);
        ctx.font = `600 ${max(13, 17 * unit)}px "Segoe UI", system-ui, sans-serif`;
        ctx.textAlign = "right";
        ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.9)" : "rgba(31, 45, 61, 0.75)";
        ctx.fillText(text + "×", width - max(28, width * 0.03), height - 26);
        ctx.textAlign = "left";
    }
    function setCurrent(index) {
        current = index;
        captionEls.forEach((el, i) => {
            el.inert = i != index;
            el.classList.toggle("current", i == index);
        });
        navEl.querySelectorAll("button").forEach((el, i) => {
            if (i == index)
                el.setAttribute("aria-current", "true");
            else
                el.removeAttribute("aria-current");
        });
        stageEl.classList.toggle("light", captionEls[index].matches(".light"));
    }
    /* Listeners */
    function onScroll() {
        const { scrollY } = window;
        direction = Math.sign(scrollY - lastScroll.y) || direction;
        lastScroll = { time: performance.now(), y: scrollY };
        if (scrollY)
            endIntro();
        requestFrame();
    }
    function onWheel() {
        stiffness = 12;
        endIntro();
        if (!html.hasAttribute("in-zoom"))
            return;
        busyUntil = performance.now() + storage.transition + 100;
        requestFrame();
    }
    /* Chrome doesn't scroll the page in fullscreen. The zoom of the extension
    stops the event before it gets here. */
    function onFullscreenWheel(e) {
        if (document.fullscreenElement && !isFullscreenZoomed())
            scrollTo(getTarget() + e.deltaY);
    }
    function onKeydown(e) {
        pressKey(e.key, true);
        stiffness = 4.5;
        const el = e.target;
        if (e.ctrlKey || e.altKey || e.metaKey || el.matches("input"))
            return;
        if (find("#dialog").hasAttribute("open"))
            return;
        if (e.key == " " && el.matches("button, a"))
            return;
        // In the list, they scroll as usual
        if (window.scrollY > stops[lastStop].end)
            return;
        const isBack = e.key == " " && e.shiftKey;
        const isNext = /^( |ArrowDown|ArrowRight|PageDown)$/.test(e.key) && !isBack;
        const isPrevious = /^(ArrowUp|ArrowLeft|PageUp)$/.test(e.key) || isBack;
        if (!isNext && !isPrevious)
            return;
        const target = getTargetStop();
        if (isNext && target == lastStop)
            return;
        e.preventDefault();
        endIntro();
        goTo(target + (isNext ? 1 : -1));
    }
    /* The one it is going to, so that pressing a key twice skips one */
    function getTargetStop() {
        const { index, dive } = locate(getTarget());
        return index + (dive > 0.5 ? 1 : 0);
    }
    function pressKey(name, isPressed) {
        for (const el of findAll("#freeze kbd"))
            if (el.textContent.toLowerCase() == name.toLowerCase())
                el.classList.toggle("pressed", isPressed);
    }
    let isPointerInside = false;
    function onPointermove(e) {
        const rect = stageEl.getBoundingClientRect();
        const zoom = rect.width / width;
        const x = (e.clientX - rect.left) / zoom;
        const y = (e.clientY - rect.top) / zoom;
        state.pointer = { x: (x - focus.x) / unit, y: (y - focus.y) / unit };
        isPointerInside = true;
        if (isPicking)
            pickColor(false);
        const isInteractive = current == 3 || (current == 6 && !isCalm);
        const isZoomed = html.hasAttribute("in-zoom") || isFullscreenZoomed();
        if (isInteractive || isPicking || isZoomed)
            requestFrame();
        else if (e.target != canvas)
            return;
        canvas.style.cursor = getAction() ? "pointer" : "";
    }
    /* What a click on the picture does */
    function getAction() {
        const { pointer } = state;
        if (!pointer || intro)
            return;
        const { x, y } = scenes[current % lastStop].hole(1);
        const size = current == 6 ? 40 : 60;
        if (hypot(pointer.x - x, pointer.y - y) < size)
            return () => (current == lastStop ? goAgain() : goTo(current + 1));
        if (current == 2 && world.getRingColor(pointer))
            return () => pickColor(false);
        const site = current == 6 && world.getSiteAt(pointer);
        if (site)
            return () => world.toggleSite(site);
    }
    function onPointerdown(e) {
        endIntro();
        onPointermove(e);
        if (e.button || e.target != canvas)
            return;
        const action = getAction();
        if (!action)
            return;
        isPicking = current == 2 && !!world.getRingColor(state.pointer);
        if (isPicking)
            canvas.setPointerCapture(e.pointerId);
        action();
        requestFrame();
    }
    function onPointerup() {
        if (isPicking)
            pickColor(true);
        isPicking = false;
    }
    function pickColor(isDone) {
        const outlineColor = world.getRingColor(state.pointer, true);
        previewColor({ outlineColor });
        // Chrome allows only 120 writes per minute
        if (isDone)
            chrome.storage.sync.set({ outlineColor, showOutline: true });
    }
    function previewColor(colors) {
        Object.assign(state, colors);
        for (const [key, value] of Object.entries(colors))
            find(`[data-key="${key}"]`).value = value;
        window.dispatchEvent(new CustomEvent("preview-options", { detail: colors }));
        requestFrame();
    }
    /* Intro */
    function startIntro() {
        stageEl.classList.toggle("intro", !isCalm);
        if (isCalm)
            return;
        intro = 1;
        speed = 0;
        position = stops[lastStop].start;
        requestFrame();
    }
    function endIntro() {
        if (!intro)
            return;
        intro = 0;
        stiffness = 12;
        stageEl.classList.remove("intro");
        requestFrame();
    }
    function goAgain() {
        // Looks the same as the end
        scrollTo(0);
        if (isCalm)
            return;
        position = speed = 0;
        goTo(1);
    }
    function setCalm(calm) {
        isCalm = calm;
        html.classList.toggle("calm", isCalm);
        intro = 0;
        stageEl.classList.remove("intro");
        for (const { style } of captionEls)
            style.visibility = style.opacity = style.transform = "";
        layout();
    }
    /* Settings. They are the real ones, the same as in the popup. */
    function updateSettings() {
        const { strength } = storage;
        state.isFollowing = storage.alwaysFollowCursor;
        state.showOutline = storage.showOutline;
        state.outlineColor = storage.outlineColor;
        state.customBackground = storage.customBackground;
        state.backgroundColor = storage.backgroundColor;
        state.strength = getStrength(strength);
        for (const inputEl of findAll("input")) {
            const value = storage[inputEl.dataset.key];
            if (inputEl.type == "checkbox")
                inputEl.checked = value;
            else
                inputEl.value = String(value);
        }
        find("#strength").textContent = (1 + state.strength).toFixed(2);
        find("#freeze").setAttribute("aria-pressed", String(!state.isFollowing));
        find("#freeze-state").textContent = state.isFollowing
            ? "Following your cursor."
            : "Frozen. Move the cursor, nothing follows.";
        const keys = { altKey: "Alt", ctrlKey: "Ctrl", shiftKey: "Shift" };
        const key = keys[storage.activationKey] || "right click";
        for (const el of findAll(".gesture")) {
            const isStart = /^\s*Hold/.test(el.textContent);
            el.textContent = `${isStart ? "Hold" : "hold"} ${key} and spin the wheel`;
        }
        requestFrame();
    }
    /* The same as in content-script.ts */
    function getStrength(percentage) {
        if (percentage < 0.5)
            return 0.25 + 1.5 * percentage;
        return 1 + 6 * (percentage - 0.5);
    }
    function onInput() {
        const key = this.dataset.key;
        if (this.type == "color")
            previewColor({ [key]: this.value });
        else if (this.type == "range") {
            state.strength = getStrength(parseFloat(this.value));
            find("#strength").textContent = (1 + state.strength).toFixed(2);
            requestFrame();
        }
    }
    function onChange() {
        const { type, checked, value } = this;
        const key = this.dataset.key;
        if (type == "checkbox")
            chrome.storage.sync.set({ [key]: checked });
        else if (type == "range")
            chrome.storage.sync.set({ [key]: parseFloat(value) });
        else {
            // A color is only visible if it's turned on
            const option = key == "outlineColor" ? "showOutline" : "customBackground";
            chrome.storage.sync.set({ [key]: value, [option]: true });
        }
    }
    function updateStorage(changes) {
        var _a;
        for (const key of Object.keys(storage))
            if (key in changes)
                storage[key] = (_a = changes[key]) !== null && _a !== void 0 ? _a : defaultStorage[key];
        updateSettings();
    }
    /* It can be changed or removed by the user */
    function updateShortcut(commands) {
        var _a;
        const shortcut = (_a = commands.find(({ name }) => name == "toggle-follow-cursor")) === null || _a === void 0 ? void 0 : _a.shortcut;
        if (!shortcut)
            return;
        // Separated with a plus, except on Macs
        const keys = shortcut.includes("+") ? shortcut.split("+") : [...shortcut];
        find("#freeze").replaceChildren(...keys.map((key) => {
            const el = document.createElement("kbd");
            el.textContent = key;
            return el;
        }));
        find(".shortcut").textContent = shortcut;
    }
    function openShortcuts() {
        // Pages can't link to it
        chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
    }
    async function close() {
        const tab = await chrome.tabs.getCurrent();
        if (tab === null || tab === void 0 ? void 0 : tab.id)
            chrome.tabs.remove(tab.id);
    }
    /* Start */
    const names = "Start,Scroll,Colors,Freeze,Fullscreen,Dialogs,Websites,Steps,End";
    names.split(",").forEach((name, i) => {
        const el = document.createElement("button");
        el.innerHTML = `<span>${name}</span>`;
        el.onclick = () => {
            endIntro();
            goTo(i);
        };
        navEl.append(el);
    });
    for (const el of findAll("input")) {
        el.addEventListener("input", onInput);
        el.addEventListener("change", onChange);
    }
    for (const el of findAll("[data-motion]"))
        el.onclick = () => {
            setCalm(el.dataset.motion == "off");
            if (window.scrollY == 0)
                startIntro();
        };
    for (const el of findAll("[data-close]"))
        el.onclick = close;
    for (const el of findAll("#shortcuts, [data-shortcuts]"))
        el.onclick = openShortcuts;
    find("#freeze").onclick = () => chrome.storage.sync.set({ alwaysFollowCursor: !storage.alwaysFollowCursor });
    find("#fullscreen").onclick = () => stageEl.requestFullscreen();
    find("#open-dialog").onclick = () => find("#dialog").showModal();
    find("#again").onclick = goAgain;
    find("#top").onclick = () => scrollTo(0);
    systemMotion.addEventListener("change", () => setCalm(systemMotion.matches));
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true, capture: true });
    stageEl.addEventListener("wheel", onFullscreenWheel, { passive: true });
    window.addEventListener("keydown", onKeydown);
    window.addEventListener("keyup", (e) => pressKey(e.key, false), true);
    window.addEventListener("blur", () => {
        for (const el of findAll("#freeze kbd"))
            el.classList.remove("pressed");
    });
    window.addEventListener("pointermove", onPointermove);
    window.addEventListener("pointerdown", onPointerdown);
    window.addEventListener("pointerup", onPointerup);
    document.addEventListener("pointerleave", () => {
        isPointerInside = false;
        if (current == 6)
            requestFrame();
    });
    // The extension changes these when it zooms
    const zoomObserver = new MutationObserver(requestFrame);
    zoomObserver.observe(html, { attributeFilter: ["style", "in-zoom"] });
    zoomObserver.observe(stageEl, { attributeFilter: ["style"] });
    chrome.storage.sync.get(null, updateStorage);
    chrome.storage.onChanged.addListener((changes) => {
        const values = {};
        for (const key of Object.keys(changes))
            values[key] = changes[key].newValue;
        updateStorage(values);
    });
    chrome.commands.getAll(updateShortcut);
    history.scrollRestoration = "manual";
    html.classList.toggle("calm", isCalm);
    layout();
    new ResizeObserver(onResize).observe(stageEl);
    updateSettings();
    startIntro();
})();
