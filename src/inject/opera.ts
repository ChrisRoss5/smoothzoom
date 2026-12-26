/* Opera's own mouse gestures use the right button too. It doesn't tell if they are
on, but a page can notice it: while a gesture is drawn, Opera keeps the release of the
button for itself. This is remembered for the warnings, see warnings.ts. */
if (thisBrowser.isOpera)
  (() => {
    let start: PointerEvent | undefined;
    /* How far the mouse moved while the button was pressed */
    let distance = 0;
    const options = { capture: true, passive: true };
    window.addEventListener("pointerdown", onPointerdown, options);
    window.addEventListener("pointermove", onPointermove, options);
    window.addEventListener("pointerup", onPointerup, options);
    // The gesture went to another page or closed the tab
    window.addEventListener("pagehide", () => end(true));

    function onPointerdown(e: PointerEvent) {
      if (!e.isTrusted || e.button != 2 || e.pointerType != "mouse") return;
      start = e;
      distance = 0;
    }
    function onPointermove(e: PointerEvent) {
      if (!start || !e.isTrusted) return;
      if (!(e.buttons & 2)) return end(true);
      const { clientX, clientY } = start;
      const moved = Math.hypot(e.clientX - clientX, e.clientY - clientY);
      distance = Math.max(distance, moved);
    }
    function onPointerup(e: PointerEvent) {
      if (e.isTrusted && e.button == 2) end(false);
    }
    function end(hasMouseGestures: boolean) {
      // Gestures start after 5px. Without one, the page always gets the release.
      if (start && distance > 10) {
        try {
          chrome.storage.local.set({ hasMouseGestures });
        } catch {} // E.g. the extension was updated
      }
      start = undefined;
    }
  })();
