/* Each o of the title turns one of its two gaps to the cursor, while it's in the popup.
Otherwise, all of them have the angle of the icon. */
(() => {
  const popupEl = document.querySelector("#popup") as HTMLElement;
  const logoEl = popupEl.querySelector("#title > *") as SVGElement;
  /* The middles of the o's in img/smooth-zoom.svg, as parts of its size */
  const places = [90.9, 124.8, 234.6, 268.5].map((x) => x / 328);
  const middle = 37.1 / 64;
  const iconAngle = 45;
  const angles = places.map(() => iconAngle - 89); // Until the turn at the start
  /* When the cursor came in, while it's there */
  let start: number | undefined;

  setAngles(0);
  // The popup appears right after this
  window.addEventListener("load", () => {
    if (start != undefined) return; // They already follow the cursor
    logoEl.getBoundingClientRect(); // Applies the first angles, or they wouldn't turn
    turn(() => iconAngle, 700, 100);
  });
  popupEl.addEventListener("pointerenter", follow);
  popupEl.addEventListener("pointermove", follow);
  popupEl.addEventListener("pointerleave", () => {
    start = undefined;
    turn(() => iconAngle, 300);
  });

  function follow({ clientX, clientY, timeStamp }: PointerEvent) {
    start ??= timeStamp;
    // The test page scrolls and zooms, so this can always change. It's fast, because the
    // browser already needed all places to find out what is under the cursor.
    const { left, top, width, height } = logoEl.getBoundingClientRect();
    const y = clientY - top - middle * height;
    const getAngle = (place: number) => {
      const x = clientX - left - place * width;
      return (Math.atan2(y, x) * 180) / Math.PI + 90; // The gap is at the top
    };
    // Soft at first, and then close to the cursor
    turn(getAngle, Math.max(80, 300 - (timeStamp - start)));
  }
  function turn(getAngle: (place: number) => number, time: number, delay = 0) {
    places.forEach((place, i) => {
      // Both gaps are the same, so it's never more than 90 degrees away
      const rest = (getAngle(place) - angles[i]) % 180;
      angles[i] += rest - 180 * Math.round(rest / 180);
    });
    setAngles(time, delay);
  }
  function setAngles(time: number, delay = 0) {
    logoEl.style.setProperty("--time", Math.round(time) + "ms");
    logoEl.style.setProperty("--delay", delay + "ms"); // From o to o
    angles.forEach((angle, i) =>
      logoEl.style.setProperty(`--o${i + 1}`, angle.toFixed(1) + "deg")
    );
  }
})();
