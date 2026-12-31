/* What's new in 2.1. It doesn't open by itself, only from its link in the popup and the version menu. */

(() => {
  const html = document.documentElement;
  const { body } = document;
  const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;

  pageLanguage.start();
  find(".theme").onclick = pageTheme.toggle;
  startScrolling();
  if (!window.chrome?.tabs) return; // At zoom.k1k1.dev
  const closeEl = find("#close");
  closeEl.hidden = false;
  closeEl.onclick = async () => {
    const tab = await chrome.tabs.getCurrent();
    if (tab?.id) chrome.tabs.remove(tab.id);
  };

  /* Scrolling opens one title after the other, turns the pictures and changes the colors.
  If the window is too small for that, the titles only open with a click. */
  function startScrolling() {
    /* Pixels for each title, which is three steps of a regular wheel */
    const stretch = 300;
    /* Seconds from purple to red and back while the page is zoomed, like in the icon */
    const cycle = 4.6;
    const purple = 0.4; // See --tone in updated.scss
    const stageEl = find("#stage");
    const changesEl = find("#changes");
    const titleEls = [...changesEl.querySelectorAll("details")];
    const movingEls = [find("#sky"), find("#pictures"), changesEl];
    const track = stretch * titleEls.length; // Also in updated.scss
    /* If scrolling opens the titles. The HTML starts with this class, because Firefox
    only goes back to the last scroll position if the page is high enough right away. */
    let isPinned = html.classList.contains("pinned");
    /* If the window changed while the page was zoomed */
    let isOutdated = false;
    let isZoomed = false;
    let zoomTime = 0;
    let frame = 0;
    let lastFrame = 0;
    /* What the page shows. It follows the scroll position, which can jump. */
    const shown = { at: 0, tone: 0, strength: 0 };

    measure();
    if (isPinned) openCurrent(); // The browser can have scrolled already
    Object.assign(shown, { at: getPosition(), tone: getPosition() });
    draw();
    pageLanguage.onChange(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", onScroll, { passive: true });
    changesEl.addEventListener("click", onClick);
    // It doesn't bubble
    changesEl.addEventListener("toggle", onToggle, { capture: true });
    new MutationObserver(onZoomChange).observe(html, { attributeFilter: ["in-zoom"] });

    function onScroll() {
      if (isPinned) openCurrent();
      animate();
    }
    /* Enter and the space bar click too */
    function onClick(e: Event) {
      const summaryEl = (e.target as Element).closest("summary");
      if (!isPinned || !summaryEl) return;
      e.preventDefault();
      const titleEl = summaryEl.parentElement as HTMLDetailsElement;
      if (!titleEl.open) scrollToTitle(titleEls.indexOf(titleEl));
    }
    /* Something else opened it, e.g. searching in the page */
    function onToggle({ target }: Event) {
      const index = titleEls.indexOf(target as HTMLDetailsElement);
      if (isPinned && titleEls[index]?.open && index != getIndex()) scrollToTitle(index);
    }
    function onZoomChange() {
      isZoomed = html.hasAttribute("in-zoom");
      // The colors move on from where they are
      const place = Math.max(0, (shown.tone - purple) / (1 - purple));
      if (isZoomed) zoomTime = (Math.acos(1 - 2 * place) / (2 * Math.PI)) * cycle;
      if (!isZoomed && isOutdated) measure();
      animate();
    }

    /* Titles */

    function getIndex() {
      return Math.max(0, Math.min(Math.floor(window.scrollY / stretch), titleEls.length - 1));
    }
    function openCurrent() {
      const index = getIndex();
      if (!titleEls[index].open) titleEls.forEach((el, i) => (el.open = i == index));
    }
    function scrollToTitle(index: number) {
      // Not to its first pixel, where the smallest step back would open the previous one
      window.scrollTo({ top: index && index * stretch + stretch / 5 });
    }
    /* Finds out if everything fits into the window, whichever title is open */
    function measure() {
      isOutdated = isZoomed;
      if (isZoomed) return;
      const openIndex = titleEls.findIndex((el) => el.open);
      let height = 0;
      body.style.height = body.offsetHeight + "px"; // Or it could scroll up
      body.classList.add("measuring");
      for (const titleEl of titleEls) {
        for (const el of titleEls) el.open = el == titleEl;
        height = Math.max(height, stageEl.offsetHeight);
      }
      titleEls.forEach((el, i) => (el.open = i == openIndex));
      stageEl.offsetHeight; // Without the transition
      body.classList.remove("measuring");
      const wasPinned = isPinned;
      isPinned = innerWidth > 950 && height <= innerHeight;
      html.classList.toggle("pinned", isPinned);
      body.style.height = "";
      if (isPinned && !wasPinned && openIndex > 0) scrollToTitle(openIndex);
      animate();
    }

    /* Colors and pictures */

    function getPosition() {
      const end = isPinned ? track : html.scrollHeight - innerHeight;
      // Short distances shouldn't change everything
      return Math.max(0, Math.min(window.scrollY / Math.max(end, stretch), 1));
    }
    function animate() {
      if (frame) return;
      lastFrame = performance.now();
      frame = requestAnimationFrame(follow);
    }
    /* Runs until everything has arrived, and as long as the page is zoomed */
    function follow(now: number) {
      const seconds = Math.max(0, Math.min((now - lastFrame) / 1000, 0.1));
      lastFrame = now;
      frame = 0;
      zoomTime += seconds;
      const at = getPosition();
      const wave = (1 - Math.cos((zoomTime / cycle) * 2 * Math.PI)) / 2;
      const tone = isZoomed ? purple + (1 - purple) * wave : at;
      const isArrived = [
        approach("at", at, 14 * seconds),
        approach("tone", tone, (isZoomed ? 5 : 9) * seconds),
        approach("strength", Number(isZoomed), 7 * seconds),
      ].every(Boolean);
      draw();
      if (!isZoomed && isArrived) return;
      frame = requestAnimationFrame(follow);
    }
    function approach(key: keyof typeof shown, target: number, speed: number) {
      const rest = (target - shown[key]) * Math.exp(-speed);
      const isArrived = Math.abs(rest) < 0.001;
      shown[key] = isArrived ? target : target - rest;
      return isArrived;
    }
    function draw() {
      const { at, tone, strength } = shown;
      const filled = Math.max(0, Math.min(at * titleEls.length - getIndex(), 1));
      for (const { style } of movingEls)
        for (const [key, value] of Object.entries({ at, tone, strength, filled }))
          style.setProperty("--" + key, value.toFixed(4));
    }
  }
})();
