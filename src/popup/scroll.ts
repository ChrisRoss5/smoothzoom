/* Scrolls the options of the popup, one by one. The browser's own scrolling isn't soft:
with CSS scroll snap, a step jumps over three options and then creeps back, and if
animations are off in Windows, it never moves smoothly. So this follows the wheel. */

(() => {
  const popupEl = document.querySelector("#popup") as HTMLElement;
  const optionsEl = popupEl.querySelector("#options") as HTMLElement;
  const arrows = popupEl.querySelectorAll<HTMLElement>(".arrow");
  const fadingEls = popupEl.querySelectorAll<HTMLElement>(
    "#content > .line, #site-note, #options, .arrow"
  );
  // The welcome page has a copy of the popup, and scrolls on its own next to it
  const isRealPopup = !!document.querySelector("#blocked");
  const areaEl = isRealPopup ? document : popupEl;
  /* The list moves to the goal through three filters in a row. Each one makes it softer,
  so the speed never jumps, also if the goal changes on the way. */
  let goal = 0;
  /* The last place that it can scroll to. The browser rounds the sizes of the list, but
  not this, so it can be a pixel or two further than they say. */
  let end = 0;
  let filters = [0, 0, 0];
  let speed = 0;
  let lastTime = 0;
  let nextFrame: number | undefined;
  /* When fingers on a touchpad moved it for the last time */
  let lastTouch = -1000;
  /* Settings that are opening below their option */
  let openingEl: Element | undefined;
  /* Where it was when the popup closed. Unlike the storage of the extension, this can be
  read before the popup appears, and saved until the moment it closes. */
  let lastGoal = 0;
  try {
    if (isRealPopup) lastGoal = goal = Number(localStorage.scrollTop) || 0;
  } catch {} // It can be blocked together with cookies
  let isRestoring = !!goal;

  areaEl.addEventListener("wheel", onWheel as EventListener, { passive: false });
  areaEl.addEventListener("keydown", onKeydown as EventListener);
  optionsEl.addEventListener("focusin", ({ target }) => {
    // Whatever gets clicked is visible, and a slider shouldn't move away from the mouse
    if (!(target as Element).matches(":focus-visible")) return;
    // The browser jumps there, but that can't be seen before the next frame
    requestAnimationFrame(() => {
      optionsEl.scrollTop = filters[2];
      const el = target as HTMLElement;
      show(el.closest(".settings") || el.closest("label") || el);
    });
  });
  optionsEl.addEventListener("scroll", updateFade);
  for (const el of arrows) el.addEventListener("click", () => go(el.id == "up" ? -1 : 1));
  const observer = new ResizeObserver(resized);
  observer.observe(optionsEl);
  observer.observe(optionsEl.firstElementChild!);
  optionsEl.addEventListener("touchstart", stop, { passive: true });
  // Only after fingers on the screen, because everything else stops at an option
  optionsEl.addEventListener("scrollend", () => {
    if (nextFrame || isRestoring) return;
    filters.fill(optionsEl.scrollTop);
    goal = getNearest(optionsEl.scrollTop);
    start();
  });
  optionsEl.addEventListener("transitionrun", ({ target, propertyName }) => {
    if (propertyName != "grid-template-rows") return;
    openingEl = target as Element;
    start();
  });
  for (const type of ["transitionend", "transitioncancel"])
    optionsEl.addEventListener(type, ({ target }) => {
      if (target == openingEl) openingEl = undefined;
    });

  function onWheel(e: WheelEvent) {
    // Has to be read first, or Firefox turns the lines of a wheel into pixels
    const isWheel = !!e.deltaMode;
    const isAtEnd = goal == limit(goal + e.deltaY);
    if (e.defaultPrevented || !e.deltaY || e.ctrlKey) return;
    if (isAtEnd && !isRealPopup) return; // The welcome page scrolls on
    e.preventDefault();
    const steps = (isWheel || e.timeStamp - lastTouch > 150) && getWheelSteps(e, isWheel);
    if (steps) return go(steps * Math.sign(e.deltaY));
    lastTouch = e.timeStamp;
    goal = limit(goal + e.deltaY);
    start();
  }
  /* 0 for touchpads. Wheels send 120 per step, divided by the scale of the display, but
  not in Firefox on every system. */
  function getWheelSteps(e: WheelEvent, isWheel: boolean) {
    if (!isWheel && Math.abs(e.deltaY) < 20) return 0;
    const { wheelDeltaY } = e as any;
    const steps = [1, devicePixelRatio].map((scale) => (Math.abs(wheelDeltaY) * scale) / 120);
    return Math.round(steps.find((n) => n > 0.9 && Math.abs(n - Math.round(n)) < 0.03) || +isWheel);
  }
  function onKeydown(e: KeyboardEvent) {
    const keys: { [key: string]: number } = {
      ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5, Home: -99, End: 99,
    };
    const isUsed = (e.target as Element).matches("select, [type=range], [type=radio]");
    if (!keys[e.key] || isUsed) return;
    e.preventDefault();
    go(keys[e.key]);
  }
  /* Goes on by this many options, from the one that it's already going to */
  function go(steps: number) {
    const stops = getStops();
    const ahead =
      steps > 0
        ? stops.filter((y) => y > goal + 1)
        : stops.filter((y) => y < goal - 1).reverse();
    lastTouch = -1000;
    if (!ahead.length) return;
    goal = ahead[Math.min(Math.abs(steps), ahead.length) - 1];
    start();
  }
  /* Where an element is in the list. The welcome page can be scaled and zoomed. This must
  not change while the list moves, or the stop that it's going to can disappear. So it's
  measured from the start of the list, and without the height, which isn't a whole number
  like offsetHeight. */
  function getPlace(el: Element) {
    const scale = optionsEl.getBoundingClientRect().width / optionsEl.offsetWidth || 1;
    const start = optionsEl.firstElementChild!.getBoundingClientRect().top;
    const { top, height } = el.getBoundingClientRect();
    return { y: Math.round(((top - start) / scale) * 10) / 10, height: height / scale };
  }
  /* Where the list can stop: with an option at the top. Ones that don't fit get more than
  one stop, so that everything in them can be reached. */
  function getStops() {
    const stops = [0];
    for (const el of optionsEl.querySelectorAll("label, .settings, #sound-error, #reset")) {
      const isPart = el.parentElement!.closest(".settings");
      if (isPart || !(el as any).checkVisibility({ visibilityProperty: true })) continue;
      const { y, height } = getPlace(el);
      for (let i = 0; i < height; i += optionsEl.clientHeight / 2) stops.push(y + i);
    }
    // The last hop shouldn't be tiny
    return [...stops.filter((y) => y < end - 12), end].sort((a, b) => a - b);
  }
  function getNearest(y: number) {
    return getStops().reduce((a, b) => (Math.abs(b - y) < Math.abs(a - y) ? b : a));
  }
  function limit(y: number) {
    return Math.max(0, Math.min(y, end));
  }
  /* As far as it has to, so that the fade doesn't hide it */
  function show(el: Element) {
    const { y, height } = getPlace(el);
    const visible = optionsEl.clientHeight;
    const above = Math.max(y - 32, 0);
    const below = Math.min(y + height - visible + 32, end);
    const stops = getStops();
    if (goal > above) goal = Math.max(...stops.filter((y) => y <= above));
    else if (goal < below && height < visible) goal = Math.min(...stops.filter((y) => y >= below));
    start();
  }
  function start() {
    isRestoring = false;
    if (nextFrame) return;
    lastTime = performance.now();
    speed = 0;
    nextFrame = requestAnimationFrame(move);
  }
  function stop() {
    cancelAnimationFrame(nextFrame!);
    nextFrame = undefined;
  }
  /* Only runs until the list is there */
  function move(now: number) {
    const isTouched = now - lastTouch < 120;
    if (openingEl) show(openingEl);
    else if (!isTouched) goal = getNearest(goal);
    save();
    // It stays closer to fingers. The change is soft too.
    const time = Math.min(Math.max(now - lastTime, 0), 50) / 1000;
    lastTime = now;
    speed += ((isTouched ? 60 : 17) - speed) * (speed ? 1 - Math.exp(-15 * time) : 1);
    const part = 1 - Math.exp(-speed * time);
    let from = limit(goal);
    filters = filters.map((y) => (from = limit(y + (from - y) * part)));
    const isThere = !openingEl && !isTouched && filters.every((y) => Math.abs(y - goal) < 0.3);
    if (isThere) filters.fill(goal);
    optionsEl.scrollTop = filters[2];
    nextFrame = isThere ? undefined : requestAnimationFrame(move);
  }
  /* E.g. a warning appears, and the list gets shorter */
  function resized() {
    const { scrollTop } = optionsEl;
    optionsEl.scrollTop = optionsEl.scrollHeight;
    end = optionsEl.scrollTop;
    optionsEl.scrollTop = scrollTop;
    // Some options only appear after the popup opened
    if (isRestoring) filters.fill((optionsEl.scrollTop = goal = limit(lastGoal)));
    updateFade();
    if (goal > end) start();
  }
  function save() {
    if (!isRealPopup || goal == lastGoal) return;
    lastGoal = goal;
    try {
      localStorage.scrollTop = goal;
    } catch {}
  }
  /* --up and --down go from 0 to 1, as far as there is more to scroll to */
  function updateFade() {
    const { scrollTop } = optionsEl;
    for (const el of arrows) {
      const rest = el.id == "up" ? scrollTop : end - scrollTop;
      const level = Math.sin((Math.min(Math.max(rest, 0) / 48, 1) * Math.PI) / 2);
      for (const fadingEl of fadingEls)
        fadingEl.style.setProperty("--" + el.id, String(level));
      el.style.visibility = level ? "" : "hidden";
    }
  }
})();
