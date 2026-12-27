interface Look {
  /* In degrees */
  turn: Spring;
  /* From 0, the normal color, to 1 */
  tint: Spring;
  /* Where the colors are, in seconds */
  time: number;
  /* How fast they change, 1 is normal */
  pace: Spring;
}
interface LiveIcon extends Look {
  tabId: number;
  /* Open while the zoom is active */
  port?: chrome.runtime.Port;
  /* Ends the pause before the next frame */
  wake?: () => void;
}
interface Shape {
  size: number;
  ring: number[];
  arcs: number[];
  /* Only bigger ones have these: thicker parts of the ring, thin lines around
  them, and thin lines along the arcs */
  teeth?: number[];
  ringLines?: number[];
  arcLines?: number[];
}
interface Spring {
  value: number;
  speed: number;
  target: number;
}

/* While the zoom is active in a tab, its icon in the toolbar turns with the wheel
and slowly changes colors. Other tabs keep the normal icon. */
const toolbarIcon = (() => {
  const { PI, sin, cos, asin, atan2, exp, abs, min, max, floor, ceil, hypot, round } = Math;
  const blue = [33, 160, 255];
  /* The colors go from purple to red and back. They look equally bright, and
  equally different from the next one. */
  const palette = [
    [146, 102, 250],
    [178, 89, 227],
    [203, 76, 196],
    [222, 66, 157],
    [233, 61, 114],
    [237, 64, 63],
  ];
  /* Seconds from purple to red and back */
  const cycle = 4.6;
  /* While it turns, they change up to this many times faster */
  const maxPace = 2;
  /* How far one step of the wheel turns it */
  const stepAngle = 30;
  /* How far the normal icon is turned */
  const tilt = -45;
  /* Milliseconds between frames. The colors alone change so slowly that more of
  them would look the same, and the page can stay zoomed for a long time. */
  const pauses = { moving: 33, coloring: 66 };
  /* Where the ring and the arcs around it start and end, in pixels from the middle */
  const shapes: Shape[] = [
    { size: 16, ring: [3, 5], arcs: [6, 8] },
    { size: 20, ring: [4, 7], arcs: [8, 10] },
    { size: 24, ring: [5, 8], arcs: [9, 12] },
    { size: 32, ring: [6, 10], arcs: [12, 16] },
    { size: 48, ring: [9, 13.5], teeth: [12, 16], arcs: [18.5, 24] },
    {
      size: 128, // With a border of 8, as the Chrome Web Store wants it
      ring: [20, 29],
      teeth: [27, 33.5],
      ringLines: [35.5, 37],
      arcLines: [41, 42.5],
      arcs: [45, 56],
    },
  ];
  /* In degrees, from the middle of the right side. That's where a quarter of the
  circle starts, and the others are mirrored: half of a tooth, which is also at
  the end of the quarter, a short arc, and the start of a long one. All gaps
  between the arcs are 15 degrees. */
  const angles = { tooth: 30, short: [7.5, 30], long: 45 };
  /* The tabs with a changed icon, if the browser stops the service worker */
  const storageKey = "changedIcons";
  const icons = new Map<number, LiveIcon>();

  /* The page keeps the port open while it's zoomed and visible. It also closes
  when the page is gone, whatever the reason. */
  function onConnect(port: chrome.runtime.Port) {
    const tabId = port.sender?.tab?.id;
    if (tabId == undefined) return;
    const icon = icons.get(tabId) || createIcon(tabId);
    icon.port = port;
    icon.tint.target = 1;
    port.onMessage.addListener((steps: number) => {
      if (icon.port != port) return;
      icon.turn.target = steps * stepAngle;
      icon.wake?.();
    });
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError; // E.g. the page went into the bfcache
      if (icon.port != port) return;
      icon.port = undefined;
      icon.tint.target = 0;
      // It looks the same after half a turn, so it takes the shortest way back
      icon.turn.value -= 180 * round(icon.turn.value / 180);
      icon.turn.target = 0;
      icon.wake?.();
    });
    icon.wake?.();
  }
  function createIcon(tabId: number) {
    const icon: LiveIcon = { tabId, ...getNormal() };
    icons.set(tabId, icon);
    saveTabs();
    animate(icon);
    return icon;
  }
  function getNormal(): Look {
    const spring = { value: 0, speed: 0, target: 0 };
    const pace = { ...spring, value: 1, target: 1 };
    return { turn: { ...spring }, tint: { ...spring }, pace, time: 0 };
  }
  /* Runs until the zoom ends and the icon is back to normal */
  async function animate(icon: LiveIcon) {
    const { tabId } = icon;
    try {
      let last = performance.now();
      do {
        do {
          const now = performance.now();
          move(icon, min(now - last, 120) / 1000);
          last = now;
          await setIcon({ tabId, imageData: draw(icon) });
          await pause(icon, now);
        } while (icon.port || isMoving(icon));
        await resetIcon(tabId);
      } while (icon.port); // Zoomed again in the meantime
    } catch {} // The tab was closed
    icons.delete(tabId);
    saveTabs();
  }
  /* Waits for the next frame */
  async function pause(icon: LiveIcon, start: number) {
    const isIdle = !isMoving(icon);
    if (isIdle && !icon.port) return;
    const length = isIdle ? pauses.coloring : pauses.moving;
    await new Promise<void>((resolve) => {
      setTimeout(resolve, start + length - performance.now());
      // The next step of the wheel doesn't have to wait
      if (isIdle) icon.wake = resolve;
    });
    icon.wake = undefined;
  }
  /* Back to the one in the manifest */
  async function resetIcon(tabId: number) {
    const { action } = chrome.runtime.getManifest();
    const path: { [size: string]: string } = {};
    // Relative ones would start at this file. Firefox returns full addresses.
    for (const [size, file] of Object.entries<string>(action!.default_icon!))
      path[size] = file.includes(":") ? file : "/" + file;
    await setIcon({ tabId, path });
  }
  /* Its promise never rejects, and Chrome would report the error instead */
  function setIcon(details: chrome.action.TabIconDetails) {
    return new Promise<void>((resolve, reject) => {
      chrome.action.setIcon(details, () => {
        const { lastError } = chrome.runtime;
        if (lastError) reject(lastError);
        else resolve();
      });
    });
  }

  /* Movement */

  function move(icon: LiveIcon, seconds: number) {
    const { turn, tint, pace } = icon;
    follow(turn, seconds);
    // Slower at the end, because it can be a long way from red back to blue
    follow(tint, seconds, icon.port ? 11 : 7);
    // One step of the wheel is about 120 degrees per second at its fastest
    pace.target = icon.port ? min(1 + abs(turn.speed) / 120, maxPace) : 1;
    follow(pace, seconds, 5);
    icon.time += seconds * pace.value;
  }
  /* Keeps its speed when the target changes, so steps of the wheel blend together.
  It never goes past the target. */
  function follow(spring: Spring, seconds: number, stiffness = 11) {
    const distance = spring.value - spring.target;
    const change = (spring.speed + stiffness * distance) * seconds;
    const rest = exp(-stiffness * seconds);
    spring.value = spring.target + (distance + change) * rest;
    spring.speed = (spring.speed - stiffness * change) * rest;
  }
  function isMoving({ turn, tint, pace, port }: LiveIcon) {
    const isFar = ({ value, speed, target }: Spring, limit: number) =>
      abs(value - target) > limit || abs(speed) > 10 * limit;
    return isFar(turn, 0.5) || isFar(tint, 0.01) || (!!port && isFar(pace, 0.1));
  }

  /* Drawing */

  function getColor({ time, tint }: Look, lead = 0) {
    // Steadier than a sine, and it still slows down before it turns around
    const softness = 0.9;
    const wave = -softness * cos(((time + lead) / cycle) * 2 * PI);
    const position = (1 + asin(wave) / asin(softness)) / 2;
    // Blue is before purple, because mixing it with red would look gray
    const colors = [blue, ...palette];
    const place = min(
      tint.value * (1 + position * (palette.length - 1)),
      palette.length // Rounding could go past the end
    );
    const [from, to] = [colors[floor(place)], colors[ceil(place)]];
    return from.map((value, i) => value + (to[i] - value) * (place % 1));
  }
  function draw(look: Look, maxSize = 48) {
    const imageData: { [size: string]: ImageData } = {};
    const angle = ((look.turn.value + tilt) * PI) / 180;
    const inner = getColor(look);
    const outer = getColor(look, cycle / 8); // A bit ahead
    for (const shape of shapes)
      if (shape.size <= maxSize)
        imageData[shape.size] = drawShape(shape, angle, inner, outer);
    return imageData;
  }
  /* A bolder version of the logo. Calculated for each pixel, because the edges of
  a canvas aren't exactly symmetrical. */
  function drawShape(
    { size, ring, teeth, ringLines, arcs, arcLines }: Shape,
    angle: number,
    innerColor: number[],
    outerColor: number[]
  ) {
    const image = new ImageData(size, size);
    const [cosine, sine] = [cos(angle), sin(angle)];
    // How much of a pixel is covered between two edges
    const cover = (value: number, from: number, to: number) =>
      max(0, min(1, value - from + 0.5, to - value + 0.5));
    for (let i = 0; i < size * size; i++) {
      const x = (i % size) + 0.5 - size / 2;
      const y = floor(i / size) + 0.5 - size / 2;
      // Turned back, and moved to the lower right quarter
      const right = abs(x * cosine + y * sine);
      const down = abs(y * cosine - x * sine);
      const radius = hypot(right, down);
      const place = atan2(down, right);
      const coverRing = (edges?: number[]) =>
        edges ? cover(radius, edges[0], edges[1]) : 0;
      const coverAngles = (from: number, to: number) =>
        cover(radius * place, (radius * from * PI) / 180, (radius * to * PI) / 180);
      const inTooth = max(
        coverAngles(-90, angles.tooth),
        coverAngles(90 - angles.tooth, 180)
      );
      const inLong = coverAngles(angles.long, 180);
      const inShort = coverAngles(angles.short[0], angles.short[1]);
      const inner = max(
        coverRing(ring),
        min(inTooth, max(coverRing(teeth), coverRing(ringLines)))
      );
      const outer = max(
        min(inLong + inShort, coverRing(arcs)),
        min(inLong, coverRing(arcLines))
      );
      const alpha = inner + outer;
      if (!alpha) continue;
      for (let j = 0; j < 3; j++)
        image.data[4 * i + j] =
          (innerColor[j] * inner + outerColor[j] * outer) / alpha;
      image.data[4 * i + 3] = 255 * min(1, alpha);
    }
    return image;
  }

  /* If the browser stops the service worker */

  function getStorage() {
    return (chrome.storage as any).session as chrome.storage.StorageArea | undefined;
  }
  function saveTabs() {
    getStorage()?.set({ [storageKey]: [...icons.keys()] });
  }
  async function resetForgotten() {
    const saved = await getStorage()?.get(storageKey);
    for (const tabId of saved?.[storageKey] || [])
      if (!icons.has(tabId)) resetIcon(tabId).catch(() => {}); // It was closed
  }

  /* For the image files (scripts/icons.mjs), the page about 2.0 and the tests */
  const drawStill = (look: Partial<Look> = {}) =>
    draw({ ...getNormal(), ...look }, 128);
  const design = { shapes, angles, tilt, color: blue, palette, cycle, getColor };
  return { onConnect, resetForgotten, drawStill, design };
})();
