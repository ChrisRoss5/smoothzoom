interface Look {
  /* In degrees */
  turn: Spring;
  /* From 0, the normal colors, to 1 */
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
  square: number[];
}
interface Spring {
  value: number;
  speed: number;
  target: number;
}

/* While the zoom is active in a tab, its icon in the toolbar turns with the wheel
and slowly changes colors. Other tabs keep the normal icon. */
const toolbarIcon = (() => {
  const { PI, sin, cos, exp, abs, min, max, floor, hypot, round } = Math;
  /* All have the same lightness */
  const colors = { blue: [33, 160, 255], violet: [160, 127, 255], cyan: [0, 172, 216] };
  /* Seconds from blue over violet and cyan back to blue */
  const cycle = 8;
  /* While it turns, they change up to this many times faster */
  const maxPace = 3;
  /* How far one step of the wheel turns it */
  const stepAngle = 30;
  /* Milliseconds between frames. The colors alone change so slowly that more of
  them would look the same, and the page can stay zoomed for a long time. */
  const pauses = { moving: 33, coloring: 100 };
  /* For displays with a scale of 100, 125, 150 and 200 %. In pixels from the
  middle: where the ring and the arcs start and end, and the left, top and size
  of the lower right square. Whole ones are sharp when it isn't turned. */
  const shapes = [
    { size: 16, ring: [3, 5], arcs: [6, 8], square: [6, 1, 2] },
    { size: 20, ring: [4, 7], arcs: [8, 10], square: [8, 1, 2] },
    { size: 24, ring: [5, 8], arcs: [9, 12], square: [9, 2, 3] },
    { size: 32, ring: [6, 10], arcs: [12, 16], square: [12, 2, 4] },
  ];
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
    // Relative ones would start at this file
    for (const [size, file] of Object.entries(action!.default_icon!))
      path[size] = "/" + file;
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
    follow(tint, seconds);
    // One step of the wheel is about 120 degrees per second at its fastest
    pace.target = icon.port ? min(1 + abs(turn.speed) / 80, maxPace) : 1;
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
    const position = sin(((time + lead) / cycle) * 2 * PI);
    const color = position > 0 ? colors.violet : colors.cyan;
    const amount = abs(position) * tint.value;
    return colors.blue.map((blue, i) => blue + (color[i] - blue) * amount);
  }
  function draw(look: Look) {
    const imageData: { [size: string]: ImageData } = {};
    const angle = (look.turn.value * PI) / 180;
    const inner = getColor(look);
    const outer = getColor(look, 1); // A bit ahead
    for (const shape of shapes)
      imageData[shape.size] = drawShape(shape, angle, inner, outer);
    return imageData;
  }
  /* A bolder version of the logo, whose details are too small for the toolbar: a
  ring, an arc above and below it, and two squares on both sides. Calculated for
  each pixel, because the edges of a canvas aren't exactly symmetrical. */
  function drawShape(
    { size, ring, arcs, square }: Shape,
    angle: number,
    innerColor: number[],
    outerColor: number[]
  ) {
    const image = new ImageData(size, size);
    const [cosine, sine] = [cos(angle), sin(angle)];
    const [left, top, width] = square;
    // How much of a pixel is covered between two edges
    const cover = (value: number, from: number, to: number) =>
      max(0, min(1, value - from + 0.5, to - value + 0.5));
    for (let i = 0; i < size * size; i++) {
      const x = (i % size) + 0.5 - size / 2;
      const y = floor(i / size) + 0.5 - size / 2;
      // Turned back, and moved to the lower right, because all quarters are equal
      const right = abs(x * cosine + y * sine);
      const down = abs(y * cosine - x * sine);
      const radius = hypot(right, down);
      const inner = cover(radius, ring[0], ring[1]);
      // The arcs take a quarter of the circle each
      const diagonal = (down - right) * Math.SQRT1_2;
      const outer =
        min(cover(radius, arcs[0], arcs[1]), cover(diagonal, 0, size)) +
        min(cover(right, left, left + width), cover(down, top, top + width));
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

  /* For the files in the manifest, see scripts/icons.mjs */
  const drawNormal = () => draw(getNormal());
  return { onConnect, resetForgotten, drawNormal };
})();
