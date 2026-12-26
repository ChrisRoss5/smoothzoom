interface LiveIcon {
  tabId: number;
  /* Open while the zoom is active */
  port?: chrome.runtime.Port;
  /* In degrees */
  turn: Spring;
  /* From 0, the normal colors, to 1 */
  tint: Spring;
  /* Where the colors are, in seconds */
  time: number;
  /* Ends the pause before the next frame */
  wake?: () => void;
}
interface Canvas {
  size: number;
  ctx: CanvasRenderingContext2D;
  /* The normal icon, once it's loaded */
  image?: ImageBitmap;
}
interface Spring {
  value: number;
  speed: number;
  target: number;
}

/* While the zoom is active in a tab, its icon in the toolbar turns with the wheel
and slowly changes colors. Other tabs keep the normal icon. */
const toolbarIcon = (() => {
  const { PI, sin, exp, abs, min, round } = Math;
  /* All have the same lightness */
  const colors = { blue: "#21a0ff", violet: "#a07fff", cyan: "#00acd8" };
  /* Seconds from blue over violet and cyan back to blue */
  const cycle = 12;
  /* How far one step of the wheel turns it */
  const stepAngle = 30;
  /* Milliseconds between frames. The colors alone change so slowly that more of
  them would look the same, and the page can stay zoomed for a long time. */
  const pauses = { moving: 33, coloring: 100 };
  /* For displays with a scale of 100, 125, 150 and 200 % */
  const sizes = [16, 20, 24, 32];
  /* Of the rings in img/icon-128.png */
  const center = 64.2;
  /* The tabs with a changed icon, if the browser stops the service worker */
  const storageKey = "changedIcons";
  const icons = new Map<number, LiveIcon>();
  /* For each size. Created when they are needed for the first time. */
  let canvases: Canvas[] = [];
  let loading: Promise<unknown> | undefined;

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
      // It looks the same after a full turn, so it takes the shortest way back
      icon.turn.value -= 360 * round(icon.turn.value / 360);
      icon.turn.target = 0;
      icon.wake?.();
    });
    icon.wake?.();
  }
  function createIcon(tabId: number) {
    const turn = { value: 0, speed: 0, target: 0 };
    const icon: LiveIcon = { tabId, turn, tint: { ...turn }, time: 0 };
    icons.set(tabId, icon);
    saveTabs();
    animate(icon);
    return icon;
  }
  /* Runs until the zoom ends and the icon is back to normal */
  async function animate(icon: LiveIcon) {
    const { tabId } = icon;
    try {
      if (!canvases.length) canvases = sizes.map(createCanvas);
      loading = loading || Promise.all(canvases.map(loadImage)).catch(() => {});
      // It takes about 10 ms, but seconds if the computer is busy
      await Promise.race([loading, sleep(100)]);
      let last = performance.now();
      do {
        do {
          const now = performance.now();
          move(icon, min(now - last, 200) / 1000);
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
  function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  /* Back to the one in the manifest */
  async function resetIcon(tabId: number) {
    const path: { [size: string]: string } = {};
    const { icons = {} } = chrome.runtime.getManifest();
    for (const [size, file] of Object.entries(icons)) path[size] = "/" + file;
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
    follow(icon.turn, seconds);
    follow(icon.tint, seconds);
    icon.time += seconds;
  }
  /* Keeps its speed when the target changes, so steps of the wheel blend together.
  It never goes past the target. */
  function follow(spring: Spring, seconds: number) {
    const stiffness = 11;
    const distance = spring.value - spring.target;
    const change = (spring.speed + stiffness * distance) * seconds;
    const rest = exp(-stiffness * seconds);
    spring.value = spring.target + (distance + change) * rest;
    spring.speed = (spring.speed - stiffness * change) * rest;
  }
  function isMoving({ turn, tint }: LiveIcon) {
    const isFar = ({ value, speed, target }: Spring, limit: number) =>
      abs(value - target) > limit || abs(speed) > 10 * limit;
    return isFar(turn, 0.5) || isFar(tint, 0.01);
  }

  /* Drawing */

  function getColor({ time, tint }: LiveIcon, lead = 0) {
    const position = sin(((time + lead) / cycle) * 2 * PI);
    const color = position > 0 ? colors.violet : colors.cyan;
    const amount = 100 * abs(position) * tint.value;
    return `color-mix(in oklab, ${color} ${amount.toFixed(2)}%, ${colors.blue})`;
  }
  function draw(icon: LiveIcon) {
    const imageData: { [size: string]: ImageData } = {};
    for (const { size, ctx, image } of canvases) {
      ctx.clearRect(-center, -center, 128, 128);
      ctx.save();
      ctx.rotate((icon.turn.value * PI) / 180);
      // The outer rings are a bit ahead
      drawRings(ctx, getColor(icon), getColor(icon, 1.5));
      if (image) fadeImage(ctx, image, icon.tint.value);
      ctx.restore();
      imageData[size] = ctx.getImageData(0, 0, size, size);
    }
    return imageData;
  }
  /* The image has slightly different pixels, so the drawing starts and ends with
  it. It gets blurry when it's turned, so it's gone soon after the start. */
  function fadeImage(ctx: CanvasRenderingContext2D, image: ImageBitmap, tint: number) {
    ctx.globalAlpha = (1 - tint) ** 3;
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillRect(-90, -90, 180, 180);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(image, -center, -center, 128, 128);
  }
  function createCanvas(size: number): Canvas {
    const canvas = new (self as any).OffscreenCanvas(size, size);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.scale(size / 128, size / 128);
    ctx.translate(center, center);
    return { size, ctx };
  }
  async function loadImage(canvas: Canvas) {
    // The one that Chrome uses for this size
    const file = await fetch(`/img/icon-${canvas.size == 16 ? 16 : 48}.png`);
    canvas.image = await createImageBitmap(await file.blob());
  }
  /* The same as in img/icon-128.png. A turned image would be blurry. */
  function drawRings(ctx: CanvasRenderingContext2D, inner: string, outer: string) {
    // Pairs of angles where the parts start and end
    const teeth = [-35.5, 10.5, 45.1, 91, 125.4, 171, 204.9, 290.6];
    const arcs = [34.1, 100.3, 190.6, 303.4];
    const squares = [1, 9.3, 125, 133.3, 157.9, 166, 328, 336.4];
    const drawArcs = (from: number, to: number, angles: number[]) => {
      ctx.lineWidth = to - from;
      for (let i = 0; i < angles.length; i += 2) {
        const [start, end] = [angles[i], angles[i + 1]].map((a) => (a * PI) / 180);
        ctx.beginPath();
        ctx.arc(0, 0, (from + to) / 2, start, end);
        ctx.stroke();
      }
    };
    // Browsers that don't know color-mix() ignore it and stay blue
    ctx.strokeStyle = colors.blue;
    ctx.strokeStyle = inner;
    drawArcs(31.1, 39.5, [0, 360]);
    drawArcs(39, 43.7, teeth);
    drawArcs(45.4, 47.1, teeth);
    ctx.strokeStyle = outer;
    drawArcs(55.2, 63.8, [...arcs, ...squares]);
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

  return { onConnect, resetForgotten };
})();
