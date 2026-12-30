/* The page that opens after an update. It scrolls like any other page, and the
scroll position decides how far it is zoomed in. Because of that, the keyboard,
touchpads and the zoom of the extension itself work without any extra code. */

interface Stop {
  /* Scroll position where the scene fills the page */
  start: number;
  /* Scroll position where it starts zooming into the next one */
  end: number;
}

(() => {
  pageLanguage.start(); // Before the layout, because the texts have other sizes
  const { min, max, abs, exp, log, round, hypot } = Math;
  const { scenes, state, smooth } = world;
  const lastStop = scenes.length; // Shows the first scene again
  const [lookStop, filmStop, siteStop] = [3, 4, 5];
  const degreesPerPixel = 0.0011;

  const find = <T extends HTMLElement>(selector: string) =>
    document.querySelector(selector) as T;
  const findAll = <T extends HTMLElement>(selector: string) => [
    ...document.querySelectorAll<T>(selector),
  ];
  const html = document.documentElement;
  const trackEl = find("#track");
  const stageEl = find("#stage");
  const canvas = find<HTMLCanvasElement>("#world");
  const warmUpCanvas = find<HTMLCanvasElement>("#warm-up");
  const listEl = find("#list");
  const navEl = find("nav");
  const captionEls = findAll(".caption");
  const ctx = canvas.getContext("2d", { alpha: false })!;
  const warmUpCtx = warmUpCanvas.getContext("2d")!;

  /* Size of the stage, and the point where it zooms in */
  let width = 0;
  let height = 0;
  let focus = { x: 0, y: 0 };
  let unit = 1; // Pixels per unit of the scenes
  let resolution = 1;
  let stops: Stop[] = [];
  /* Natural logarithm of the zoom at each stop */
  let depths: number[] = [];

  /* The scroll position that is shown. It follows the real one smoothly. */
  let position = 0;
  let speed = 0;
  let stiffness = 12;
  let current = -1;
  /* From 1 to 0 while the page zooms out through all scenes at the start */
  let intro = 1;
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

  const isWindows = /^Win/.test(navigator.platform);
  const altKey = /^Mac/.test(navigator.platform) ? "Option" : "Alt";
  const storage = {
    activationKey: (isWindows ? "rightClick" : "altKey") as ActivationKey,
    alwaysFollowCursor: true,
    scrollInZoom: false,
    showOutline: true,
    outlineColor: "#ff0000",
    customBackground: false,
    backgroundColor: "#000000",
    playSounds: false,
    sound: "bubble",
    soundVolume: 0.5,
    strength: 0.5,
    transition: 200,
  };
  const defaultStorage = { ...storage };
  const isWebsite = !chrome.tabs; // At zoom.k1k1.dev, without the extension
  let isKeySwitched = false; // With the button on this page
  let isDark = false;

  /* Layout */

  function layout() {
    const wasAt = stops.length ? getTargetStop() : 0;
    const wasInList = wasAt && window.scrollY > stops[lastStop].end;
    const listTop = listEl.getBoundingClientRect().top;
    width = stageEl.clientWidth;
    height = stageEl.clientHeight;
    // The captions are below the picture there, see updated.scss
    const isNarrow = matchMedia("(max-width: 700px) and (orientation: portrait)").matches;
    focus = { x: round(width * 0.66), y: round(height * (isNarrow ? 0.28 : 0.5)) };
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
    const pauses = [0, 440, 120, 220, 260, 220, 0];
    let start = 0;
    for (let i = 0; i <= lastStop; i++) {
      stops.push({ start, end: start + pauses[i] });
      const depth = log(scenes[i % lastStop].hole(1).ratio);
      depths.push(depths[i] + depth);
      start += pauses[i] + round(140 + depth * 60);
    }
    const captionWidth = isNarrow
      ? width - 80
      : focus.x - 345 * unit - max(28, width * 0.05) - 24;
    stageEl.style.setProperty("--unit", unit + "px");
    stageEl.style.setProperty("--focus-x", focus.x + "px");
    stageEl.style.setProperty("--focus-y", focus.y + "px");
    stageEl.style.setProperty("--caption", min(captionWidth, 780) + "px");
    stageEl.style.setProperty("--text-width", getTextWidth(find(".reminder p")) + "px");
    trackEl.style.height = stops[lastStop].end + height + "px";
    // The scroll positions of the stops could have changed
    if (wasInList)
      scrollTo(window.scrollY + listEl.getBoundingClientRect().top - listTop);
    else if (wasAt) scrollTo(stops[wasAt].start);
    position = getTarget();
    requestFrame();
  }
  /* Of the longest line, because an element with more lines is wider */
  function getTextWidth(el: HTMLElement) {
    const range = document.createRange();
    range.selectNodeContents(el);
    // The caption can be scaled at the moment
    const scale = el.getBoundingClientRect().width / el.offsetWidth;
    return range.getBoundingClientRect().width / scale;
  }
  function onResize() {
    const { clientWidth, clientHeight } = stageEl;
    if (clientWidth != width || clientHeight != height) layout();
  }
  function getTarget() {
    return max(0, min(window.scrollY, stops[lastStop].end));
  }
  function scrollTo(top: number) {
    window.scrollTo({ top, behavior: "instant" as ScrollBehavior });
  }
  function goTo(index: number) {
    stiffness = 4.5;
    scrollTo(stops[max(0, min(index, lastStop))].start);
  }

  /* Where in the chain of scenes a scroll position is */
  function locate(y: number) {
    let index = 0;
    // Chrome rounds the scroll position
    while (index < lastStop && y > stops[index + 1].start - 1) index++;
    const { start, end } = stops[index];
    if (index == lastStop) return { index, progress: 1, dive: 0 };
    const progress = end > start ? max(0, min((y - start) / (end - start), 1)) : 1;
    // Moves a bit all the time, so that each step of the wheel does something
    const drift = 0.012;
    if (y < end) return { index, progress, dive: progress * drift };
    const x = (y - end) / (stops[index + 1].start - end);
    // Mostly even, but starts and ends slowly
    const eased = 0.35 * x + 0.65 * smooth(x);
    const minimum = end > start ? drift : 0;
    return { index, progress: 1, dive: minimum + (1 - minimum) * eased };
  }

  /* Frames. They are only requested while something moves. */

  function requestFrame() {
    if (!frame) frame = requestAnimationFrame(onFrame);
  }
  function onFrame(now: number) {
    frame = 0;
    // The page could have been in the background in the meantime
    const seconds = lastFrame ? min((now - lastFrame) / 1000, 0.05) : 1 / 60;
    let isMoving = move(seconds);
    if (abs(getDepth() - filmStop) < 1 && world.moveFilm(seconds)) isMoving = true;
    if (current == siteStop && world.moveBulge(seconds, isPointerInside))
      isMoving = true;
    if (abs(getDepth() - lookStop) < 1 && world.moveIcon(seconds)) isMoving = true;
    if (moveLens()) isMoving = true;
    if (now < busyUntil) isMoving = true;
    draw();
    stageEl.classList.toggle("moving", isMoving);
    lastFrame = isMoving ? now : 0;
    if (isMoving) requestFrame();
  }
  function move(seconds: number) {
    const target = getTarget();
    if (intro) {
      if (warmUp()) return true;
      intro = max(0, intro - seconds / 2.7);
      position = getIntroPosition(intro);
      stageEl.classList.toggle("intro", isFlying());
      return true;
    }
    // Nothing to animate if the list covers it
    if (window.scrollY > stops[lastStop].end + height - 2) position = target;
    // A spring that doesn't bounce
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const pull = stiffness ** 2 * (target - position) - 2 * stiffness * speed;
      speed += (pull * seconds) / steps;
      position += (speed * seconds) / steps;
    }
    // The "scrollend" event can fire after each step of the wheel
    const hasScrollEnded = performance.now() - lastScroll.time > 180;
    if (hasScrollEnded && abs(target - position) < 15 && settle()) return true;
    if (abs(target - position) > 0.2 || abs(speed) > 2) return true;
    position = target;
    speed = 0;
    return !hasScrollEnded;
  }
  /* Finishes the way to the next scene, or goes back if it just started. Returns
  if there is still some way to go. */
  function settle() {
    if (html.hasAttribute("in-zoom")) return false;
    const target = getTarget();
    const { index } = locate(target);
    const { end } = stops[index];
    if (index == lastStop || target <= end) return false;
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
    const step = 0.4;
    const depth = warmedUp * step;
    if (depth >= lastStop) return false;
    const index = Math.floor(depth);
    const { start, end } = stops[index];
    const { start: next } = stops[index + 1];
    const y = depth == index ? start : end + (next - end) * (depth - index);
    const { width, height } = canvas;
    if (!warmedUp++) Object.assign(warmUpCanvas, { width, height });
    drawPicture(warmUpCtx, y);
    return true;
  }
  /* At the end it's so slow that the text can already appear */
  function isFlying() {
    return intro > 0.12;
  }
  /* Slow at the start and even slower at the end */
  function getIntroPosition(left: number) {
    const x = 1 - left;
    const eased = smooth(x) ** 0.9;
    const depth = depths[lastStop] * (1 - eased);
    let index = 0;
    while (index < lastStop - 1 && depth >= depths[index + 1]) index++;
    const { end } = stops[index];
    const dive = (depth - depths[index]) / (depths[index + 1] - depths[index]);
    // The opposite of locate()
    let [low, high] = [0, 1];
    for (let i = 0; i < 20; i++) {
      const middle = (low + high) / 2;
      if (0.35 * middle + 0.65 * smooth(middle) < dive) low = middle;
      else high = middle;
    }
    return end + low * (stops[index + 1].start - end);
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
      isMoving = [html, stageEl].some((el) =>
        el.getAnimations().some(({ playState }) => playState == "running")
      );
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
    if (next != current) setCurrent(next);
    if (isFlying()) return;
    captionEls.forEach((el, i) => {
      if (i == index) {
        const opacity = 1 - smooth(dive, 0.03, 0.24);
        placeCaption(el, moved.x, moved.y, zoom, opacity);
      } else if (i == index + 1) {
        const opacity = smooth(dive, 0.8, 0.97);
        const left = moved.x + x * zoom * unit;
        const top = moved.y + y * zoom * unit;
        placeCaption(el, left, top, zoom / ratio, opacity);
      } else placeCaption(el, 0, 0, 1, 0);
    });
  }
  function drawPicture(ctx: CanvasRenderingContext2D, scrolled: number) {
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
  function placeCaption(
    { style }: HTMLElement,
    x: number,
    y: number,
    zoom: number,
    opacity: number
  ) {
    style.visibility = opacity ? "" : "hidden";
    if (!opacity) return;
    style.opacity = String(opacity);
    const isStill = abs(zoom - 1) < 1e-4;
    style.transform = isStill ? "" : `translate(${x}px, ${y}px) scale(${zoom})`;
  }
  /* x and y are the position of its center on the stage. Then it draws the next
  scene in its hole, and so on. */
  function drawScene(
    ctx: CanvasRenderingContext2D,
    index: number,
    progress: number,
    x: number,
    y: number,
    scale: number
  ) {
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
    ctx.setTransform(
      pixels * scale,
      0,
      0,
      pixels * scale,
      pixels * (x - lens.x),
      pixels * (y - lens.y)
    );
    scene.draw({ ctx, area, zoom: scale / unit, progress });
    scene.cut(ctx, progress, scale / unit);
    if (visibility) drawScene(ctx, index + 1, 0, nextX, nextY, nextScale);
    if (visibility < 1) {
      ctx.globalAlpha = 1 - visibility;
      ctx.fillStyle = next.cover();
      const { left, top, right, bottom } = area;
      ctx.fillRect(left, top, right - left, bottom - top);
    }
    ctx.restore();
  }
  function drawMagnification(
    ctx: CanvasRenderingContext2D,
    depth: number,
    scene: number
  ) {
    const value = exp(depth);
    const digits = value > 1 && value < 10 ? 1 : 0;
    const text = value.toLocaleString(html.lang, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    const isLight = [1, filmStop, siteStop].includes(round(scene));
    const pixels = resolution * lens.zoom;
    ctx.setTransform(pixels, 0, 0, pixels, -lens.x * pixels, -lens.y * pixels);
    ctx.font = `600 ${max(13, 17 * unit)}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = "right";
    const isWhite = isLight || isDark;
    ctx.fillStyle = isWhite ? "rgba(255, 255, 255, 0.9)" : "rgba(31, 45, 61, 0.75)";
    ctx.fillText(text + "×", width - max(28, width * 0.03), height - 26);
    ctx.textAlign = "left";
  }
  function setCurrent(index: number) {
    current = index;
    captionEls.forEach((el, i) => {
      (el as any).inert = i != index;
      el.classList.toggle("current", i == index);
    });
    navEl.querySelectorAll("button").forEach((el, i) => {
      if (i == index) el.setAttribute("aria-current", "true");
      else el.removeAttribute("aria-current");
    });
    stageEl.classList.toggle("light", captionEls[index].matches(".light"));
    playScene();
  }
  /* They move on for a few seconds */
  function playScene() {
    if (current == filmStop) world.playFilm();
    if (current == lookStop) world.playIcon();
  }

  /* Listeners */

  function onScroll() {
    const { scrollY } = window;
    direction = Math.sign(scrollY - lastScroll.y) || direction;
    lastScroll = { time: performance.now(), y: scrollY };
    if (scrollY) endIntro();
    playScene();
    requestFrame();
  }
  function onWheel(e: WheelEvent) {
    stiffness = 12;
    endIntro();
    if (!html.hasAttribute("in-zoom")) return;
    // The same as the real one in the toolbar
    if (current == lookStop) world.turnIcon(max(-1, min(-e.deltaY / 100, 1)));
    busyUntil = performance.now() + storage.transition + 100;
    requestFrame();
  }
  /* Chrome doesn't scroll the page in fullscreen. The zoom of the extension
  stops the event before it gets here. */
  function onFullscreenWheel(e: WheelEvent) {
    if (document.fullscreenElement && !isFullscreenZoomed())
      scrollTo(getTarget() + e.deltaY);
  }
  function onKeydown(e: KeyboardEvent) {
    pressKey(e.key, true);
    // Browsers do it for the extension, and there it can have other keys
    if (isWebsite && e.altKey && e.code == "KeyQ" && !e.repeat) toggleFreeze();
    stiffness = 4.5;
    const el = e.target as HTMLElement;
    if (e.ctrlKey || e.altKey || e.metaKey || el.matches("input")) return;
    if (find<HTMLDialogElement>("#dialog").hasAttribute("open")) return;
    if (e.key == " " && el.matches("button, a")) return;
    // In the list, they scroll as usual
    if (window.scrollY > stops[lastStop].end) return;
    const isBack = e.key == " " && e.shiftKey;
    const isNext = /^( |ArrowDown|ArrowRight|PageDown)$/.test(e.key) && !isBack;
    const isPrevious = /^(ArrowUp|ArrowLeft|PageUp)$/.test(e.key) || isBack;
    if (!isNext && !isPrevious) return;
    const target = getTargetStop();
    if (isNext && target == lastStop) return;
    e.preventDefault();
    endIntro();
    goTo(target + (isNext ? 1 : -1));
  }
  /* The one it is going to, so that pressing a key twice skips one */
  function getTargetStop() {
    const { index, dive } = locate(getTarget());
    return index + (dive > 0.5 ? 1 : 0);
  }
  function pressKey(name: string, isPressed: boolean) {
    for (const el of findAll("#freeze kbd"))
      if (el.textContent!.toLowerCase() == name.toLowerCase())
        el.classList.toggle("pressed", isPressed);
  }
  let isPointerInside = false;
  function onPointermove(e: PointerEvent) {
    const rect = stageEl.getBoundingClientRect();
    const zoom = rect.width / width;
    const x = (e.clientX - rect.left) / zoom;
    const y = (e.clientY - rect.top) / zoom;
    state.pointer = { x: (x - focus.x) / unit, y: (y - focus.y) / unit };
    isPointerInside = true;
    playScene();
    const isInteractive = [lookStop, filmStop, siteStop].includes(current);
    const isZoomed = html.hasAttribute("in-zoom") || isFullscreenZoomed();
    if (isInteractive || isZoomed) requestFrame();
    else if (e.target != canvas) return;
    canvas.style.cursor = getAction() ? "pointer" : "";
  }
  /* What a click on the picture does */
  function getAction() {
    const { pointer } = state;
    if (!pointer || intro) return;
    const { x, y } = scenes[current % lastStop].hole(1);
    const size = { [filmStop]: 26, [siteStop]: 40 }[current] || 60;
    if (hypot(pointer.x - x, pointer.y - y) < size)
      return () => (current == lastStop ? goAgain() : goTo(current + 1));
    if (current == lookStop && world.isOnIcon(pointer)) return () => playSound();
    const part = current == filmStop && world.getFilmPart(pointer);
    if (part) return part == "dialog" ? openDialog : toggleFreeze;
    const site = current == siteStop && world.getSiteAt(pointer);
    if (site) return () => world.toggleSite(site);
  }
  function onPointerdown(e: PointerEvent) {
    endIntro();
    onPointermove(e);
    if (e.button || e.target != canvas) return;
    const action = getAction();
    if (!action) return;
    action();
    requestFrame();
  }
  function previewColor(colors: Partial<ChromeStorage>) {
    Object.assign(state, colors);
    for (const [key, value] of Object.entries(colors))
      find<HTMLInputElement>(`[data-key="${key}"]`).value = value as string;
    window.dispatchEvent(new CustomEvent("preview-options", { detail: colors }));
    requestFrame();
  }

  /* Three steps of it, the same as in the popup */
  function playSound(sound = storage.sound) {
    zoomSounds.preview(sound, storage.soundVolume);
    world.turnIcon(3, true);
    requestFrame();
  }
  function pickSound(sound: string) {
    chrome.storage.sync.set({ sound });
    playSound(sound);
  }

  /* Only the canvas needs it, because the CSS reacts on its own */
  function updateTheme() {
    isDark = pageTheme.isDark();
    world.setTheme(isDark);
    requestFrame();
  }

  /* Intro */

  function endIntro() {
    if (!intro) return;
    intro = 0;
    stiffness = 12;
    stageEl.classList.remove("intro");
    requestFrame();
  }
  function goAgain() {
    // Looks the same as the end
    scrollTo(0);
    position = speed = 0;
    goTo(1);
  }

  /* Settings. They are the real ones, the same as in the popup. */

  function updateSettings() {
    state.isFollowing = storage.alwaysFollowCursor;
    state.showOutline = storage.showOutline;
    state.outlineColor = storage.outlineColor;
    state.customBackground = storage.customBackground;
    state.backgroundColor = storage.backgroundColor;
    for (const inputEl of findAll<HTMLInputElement>("input")) {
      const value = storage[inputEl.dataset.key as keyof typeof storage];
      if (inputEl.type == "checkbox") inputEl.checked = value as boolean;
      else if (inputEl.type == "radio") inputEl.checked = inputEl.value == value;
      else inputEl.value = String(value);
    }
    showPercent(getPercent(storage.strength));
    find("#freeze").setAttribute("aria-pressed", String(!state.isFollowing));
    find("#freeze-state").textContent = state.isFollowing
      ? getText("freezeInfo", "holds the view still while the cursor moves.")
      : getText("frozen", "Frozen. Press again to release it.");
    playScene();
    // Right click has its own texts, because its words change from sentence to sentence
    const keys = {
      rightClick: "",
      altKey,
      ctrlKey: getText("ctrl", "Ctrl"),
      shiftKey: getText("shift", "Shift"),
    };
    const key = keys[storage.activationKey];
    for (const el of findAll(".for-right-click")) el.hidden = !!key;
    for (const el of findAll(".for-key")) el.hidden = !key;
    for (const el of findAll(".key-name")) el.textContent = key;
    // Mac and Linux open the context menu before the wheel can move
    const isRightClick = !isWindows && storage.activationKey == "rightClick";
    for (const el of findAll(".key-tip")) {
      el.hidden = !isRightClick && !isKeySwitched;
      (el.children[0] as HTMLElement).hidden = !isRightClick;
      (el.children[1] as HTMLElement).hidden = storage.activationKey != "altKey";
    }
    requestFrame();
  }
  function switchKey() {
    isKeySwitched = true;
    chrome.storage.sync.set({ activationKey: "altKey" });
  }
  function onInput(this: HTMLInputElement) {
    if (this.type == "color") previewColor({ [this.dataset.key!]: this.value });
    else if (this.type == "range") showPercent(getPercent(parseFloat(this.value), true));
  }
  function onChange(this: HTMLInputElement) {
    const { type, checked, value } = this;
    const key = this.dataset.key!;
    if (type == "checkbox") {
      chrome.storage.sync.set({ [key]: checked });
      if (key == "playSounds" && checked) playSound();
    } else if (type == "range") saveStrength(getPercent(parseFloat(value), true));
    else {
      // A color is only visible if it's turned on
      const option = key == "outlineColor" ? "showOutline" : "customBackground";
      chrome.storage.sync.set({ [key]: value, [option]: true });
    }
  }
  /* Strength has the same steps as in popup.ts. Older versions didn't have any, and
  what they saved stays until the user changes it. */
  function getPercent(value: number, isRounded = false) {
    const percent = round(value < 0.5 ? 25 + 150 * value : 100 + 600 * (value - 0.5));
    if (!isRounded) return percent;
    return percent < 8 ? 5 : round(percent / 10) * 10; // 5% is the lowest one
  }
  function showPercent(percent: number) {
    state.strength = percent / 100;
    find("#strength").textContent = pageLanguage.getPercent(percent, true);
    requestFrame();
  }
  function saveStrength(percent: number) {
    const value = percent < 100 ? (percent - 25) / 150 : 0.5 + (percent - 100) / 600;
    updateStorage({ strength: round(value * 1e4) / 1e4 }); // The slider moves to the step
    chrome.storage.sync.set({ strength: storage.strength });
  }
  function onStrengthKeydown(e: KeyboardEvent) {
    const isUp = /^Arrow(Up|Right)$/.test(e.key);
    if (!isUp && !/^Arrow(Down|Left)$/.test(e.key)) return;
    e.preventDefault();
    const steps = getPercent(storage.strength) / 10;
    const next = 10 * (isUp ? Math.floor(steps) + 1 : Math.ceil(steps) - 1);
    saveStrength(max(5, min(next, 400)));
  }
  function updateStorage(changes: { [key: string]: any }) {
    for (const key of Object.keys(storage) as (keyof typeof storage)[])
      if (key in changes)
        (storage as any)[key] = changes[key] ?? defaultStorage[key];
    updateSettings();
  }
  /* Most of its visitors never had the extension, so there's nothing to update */
  function prepareWebsite() {
    nameWebsite();
    pageLanguage.onChange(nameWebsite);
    for (const el of findAll(".open-tabs, [data-close]")) el.hidden = true;
    // Only text, because pages can't open the settings of the browser
    for (const el of findAll<HTMLButtonElement>(".shortcuts")) el.disabled = true;
  }
  function nameWebsite() {
    find(".reminder p").textContent = getText(
      "websiteReminder",
      "The browser extension that zooms into any page."
    );
  }
  /* It can be changed or removed by the user */
  function updateShortcut() {
    if (isWebsite) return;
    chrome.commands.getAll((commands) => {
      const command = commands.find(({ name }) => name == "toggle-follow-cursor");
      const shortcut = command?.shortcut || "";
      // Separated with a plus, except on Macs
      const keys = shortcut.includes("+") ? shortcut.split("+") : [...shortcut];
      find("#freeze").replaceChildren(
        ...(shortcut ? keys : [getText("clickHere", "Click here")]).map((key) => {
          const el = document.createElement("kbd");
          el.textContent = key;
          return el;
        })
      );
      for (const el of findAll(".shortcut"))
        el.textContent = shortcut || getText("shortcutChoice", "A shortcut you choose");
    });
  }
  function toggleFreeze() {
    chrome.storage.sync.set({ alwaysFollowCursor: !storage.alwaysFollowCursor });
  }
  async function toggleFullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await stageEl.requestFullscreen();
  }
  async function openDialog() {
    // Only the element that is fullscreen gets zoomed there
    if (document.fullscreenElement) await document.exitFullscreen();
    (find<HTMLDialogElement>("#dialog") as any).showModal();
  }
  function openShortcuts() {
    // Pages can't link to it, and only Firefox has a method for it
    (chrome.commands as any).openShortcutSettings?.() ||
      chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  }
  async function close() {
    const tab = await chrome.tabs.getCurrent();
    if (tab?.id) chrome.tabs.remove(tab.id);
  }

  /* The texts that are made here */
  function nameParts() {
    const names = [
      getText("navStart", "Start"),
      getText("navScroll", "Scroll"),
      getText("navStrength", "Strength"),
      getText("navLook", "Look and sound"),
      getText("navFilm", "Film"),
      getText("navSites", "Websites"),
      getText("navEnd", "End"),
    ];
    navEl.querySelectorAll("span").forEach((el, i) => (el.textContent = names[i]));
    for (const el of findAll<HTMLInputElement>("#sounds input"))
      el.nextSibling!.textContent = getText("sound-" + el.value, zoomSounds.sounds[el.value].name);
  }

  /* Start */

  captionEls.forEach((_, i) => {
    const el = document.createElement("button");
    el.append(document.createElement("span"));
    el.onclick = () => {
      endIntro();
      goTo(i);
    };
    navEl.append(el);
  });
  for (const el of findAll<HTMLInputElement>("input")) {
    el.addEventListener("input", onInput);
    el.addEventListener("change", onChange);
  }
  find('[data-key="strength"]').onkeydown = onStrengthKeydown;
  for (const id of Object.keys(zoomSounds.sounds)) {
    const el = document.createElement("label");
    const inputEl = document.createElement("input");
    Object.assign(inputEl, { type: "radio", name: "sound", value: id });
    inputEl.dataset.key = "sound";
    // Includes the arrow keys, and clicking the same one again
    inputEl.onclick = () => pickSound(id);
    el.append(inputEl, "");
    find("#sounds").append(el);
  }
  for (const el of findAll("[data-close]")) el.onclick = close;
  for (const el of findAll(".alt-key")) el.textContent = altKey;
  if (thisBrowser.name) {
    find(".browser-name").textContent = thisBrowser.name;
    find(".for-known-browser").hidden = false;
    find(".for-any-browser").hidden = true;
  }
  find(".mac-only").hidden = altKey != "Option";
  // Firefox starts the new version in them, see injectIntoOpenTabs()
  for (const el of findAll(".open-tabs")) el.hidden = thisBrowser.isFirefox;
  for (const el of findAll(".key-tip button")) el.onclick = switchKey;
  // Some Linux desktops do, e.g. Xfce
  for (const el of findAll(".alt-tip")) el.hidden = altKey != "Alt";
  for (const el of findAll(".shortcuts")) el.onclick = openShortcuts;
  find("#freeze").onclick = toggleFreeze;
  find("#fullscreen").onclick = toggleFullscreen;
  find("#open-dialog").onclick = openDialog;
  find("#again").onclick = goAgain;
  find("#top").onclick = () => scrollTo(0);
  if (isWebsite) prepareWebsite();
  nameParts();
  pageLanguage.onChange(() => {
    nameParts();
    updateSettings();
    updateShortcut();
    world.updateTexts();
    layout();
  });

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("wheel", onWheel, { passive: true, capture: true });
  stageEl.addEventListener("wheel", onFullscreenWheel, { passive: true });
  window.addEventListener("keydown", onKeydown);
  window.addEventListener("keyup", (e) => pressKey(e.key, false), true);
  window.addEventListener("blur", () => {
    for (const el of findAll("#freeze kbd")) el.classList.remove("pressed");
  });
  document.addEventListener("fullscreenchange", () => {
    find("#fullscreen").textContent = document.fullscreenElement
      ? getText("fullscreenLeave", "Leave")
      : getText("fullscreenTry", "Try it");
  });
  window.addEventListener("pointermove", onPointermove);
  window.addEventListener("pointerdown", onPointerdown);
  document.addEventListener("pointerleave", () => {
    isPointerInside = false;
    if (current == siteStop) requestFrame();
  });
  // The extension changes these when it zooms
  const zoomObserver = new MutationObserver(requestFrame);
  zoomObserver.observe(html, { attributeFilter: ["style", "in-zoom"] });
  zoomObserver.observe(stageEl, { attributeFilter: ["style"] });

  for (const el of findAll<HTMLElement>(".theme")) el.onclick = pageTheme.toggle;
  new MutationObserver(updateTheme).observe(html, { attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", updateTheme);

  chrome.storage.sync.get(null, updateStorage);
  chrome.storage.sync.onChanged.addListener((changes) => {
    const values: { [key: string]: any } = {};
    for (const key of Object.keys(changes)) values[key] = changes[key].newValue;
    updateStorage(values);
  });
  updateShortcut();
  // There's no event for a changed shortcut, but the user has to come back
  window.addEventListener("focus", updateShortcut);
  document.addEventListener("visibilitychange", updateShortcut);

  history.scrollRestoration = "manual";
  layout();
  position = stops[lastStop].start;
  new ResizeObserver(onResize).observe(stageEl);
  updateSettings();
  updateTheme();
})();
