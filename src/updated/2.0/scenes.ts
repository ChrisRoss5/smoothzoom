/* The pictures of the update page. Each of them is hidden in a small part of
the previous one, called the hole, and the last one is the first one again.
0, 0 is the point the page dives into, and the picture is 900 units high. */

interface Point {
  x: number;
  y: number;
}
interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
interface SceneView {
  ctx: CanvasRenderingContext2D;
  /* What can be seen of the scene */
  area: Area;
  /* How big it is, compared to when it fills the page */
  zoom: number;
  /* From 0 to 1 while the page stays at the scene */
  progress: number;
}
interface Scene {
  /* Fills the hole until the scene gets big enough to be seen */
  cover: () => string;
  draw: (view: SceneView) => void;
  /* Where the next scene is, and how many times smaller */
  hole: (progress: number) => Point & { ratio: number };
  cut: (
    ctx: CanvasRenderingContext2D,
    progress: number,
    zoom: number
  ) => void;
}

const world = (() => {
  const blue = "#21a0ff";
  /* Everything that isn't in here looks the same in both themes */
  const themes = {
    light: {
      page: "white",
      ink: "#1f2d3d",
      text: "#42526a",
      quiet: "#8593a6",
      line: "#d5dfee",
      bar: "#e6edf8",
      buttons: "#b9c9e2",
      /* Pictures of text */
      words: ["#b4bfce", "#e4ebf5", "#e4edf9", "#d9e4f2"],
      rings: "#c3d5f0",
      smallRings: "#9cc4f3",
      ticks: "#a9c3ea",
      steps: "#bcdcf9",
      wood: ["#c3d5f0", "#7f9cc9", "#a9c0e3"],
      mouse: ["white", "#c3dcf6"],
      shadow: "rgba(6, 60, 115, 0.18)",
      noOutline: "#dfe8f5",
      noBackground: "#edf3fb",
      disabled: "#8fb6dc",
      /* Behind the pages, from left to right, and at the edges */
      desk: ["#0a6fc9", blue],
      edges: "24, 135, 224",
    },
    dark: {
      page: "#141c27",
      ink: "#e8eef6",
      text: "#b7c3d4",
      quiet: "#94a2b6",
      line: "#35445a",
      bar: "#29364a",
      buttons: "#4a5d78",
      words: ["#4a5a70", "#35445a", "#35445a", "#35445a"],
      rings: "#3f587c",
      smallRings: "#3d6fa8",
      ticks: "#45608a",
      steps: "#22466b",
      wood: ["#35445a", "#5f7ca8", "#435a7d"],
      mouse: ["#1b2431", "#3f587c"],
      shadow: "rgba(0, 0, 0, 0.3)",
      noOutline: "#35445a",
      noBackground: "#1d2838",
      disabled: "#2c4a69",
      desk: ["#0b2a49", "#12466f"],
      edges: "15, 56, 92",
    },
  };
  let colors = themes.light;
  const { PI, sin, cos, hypot, min, max, abs, exp, log, round } = Math;
  const degree = PI / 180;

  /* Things that the scenes react to, see updated.ts */
  const state = {
    /* The part of a scene that fits in the window */
    area: { left: -1056, top: -450, right: 544, bottom: 450 } as Area,
    /* Turns the rings while the page moves */
    turn: 0,
    pointer: undefined as Point | undefined,
    /* If the view follows the cursor */
    isFollowing: true,
    showOutline: true,
    outlineColor: "#ff0000",
    customBackground: false,
    backgroundColor: "#000000",
    /* How much each step of the wheel zooms in */
    strength: 1,
  };

  /* Drawing */

  type Context = CanvasRenderingContext2D;

  function fill({ ctx, area }: SceneView, color: string | CanvasGradient) {
    const { left, top, right, bottom } = area;
    ctx.fillStyle = color;
    ctx.fillRect(left, top, right - left, bottom - top);
  }
  function roundRect(
    ctx: Context,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number | number[]
  ) {
    ctx.beginPath();
    (ctx as any).roundRect(x, y, width, height, radius);
  }
  function circle(ctx: Context, x: number, y: number, radius: number) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * PI);
  }
  /* Rows of 0-255 colors and how opaque they are */
  function fade(
    gradient: CanvasGradient,
    rgb: string,
    stops: [number, number][]
  ) {
    for (const [position, alpha] of stops)
      gradient.addColorStop(position, `rgba(${rgb}, ${alpha})`);
    return gradient;
  }
  function fillLeft({ ctx, area }: SceneView, end: number) {
    ctx.fillRect(area.left, area.top, end - area.left, area.bottom - area.top);
  }
  /* The links and buttons around the page are on top of the scene */
  function fadeEdges({ ctx, area }: SceneView, rgb: string, alpha = 1) {
    const { top, right, bottom } = state.area;
    const width = area.right - area.left;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fade(ctx.createLinearGradient(0, top, 0, top + 130), rgb, [
      [0, 0.95],
      [0.5, 0.8],
      [1, 0],
    ]);
    ctx.fillRect(area.left, area.top, width, top + 130 - area.top);
    const end = ctx.createLinearGradient(0, bottom, 0, bottom - 90);
    ctx.fillStyle = fade(end, rgb, [
      [0, 0.95],
      [0.5, 0.8],
      [1, 0],
    ]);
    ctx.fillRect(area.left, bottom - 90, width, area.bottom - bottom + 90);
    ctx.fillStyle = fade(ctx.createLinearGradient(right, 0, right - 110, 0), rgb, [
      [0, 0.95],
      [0.5, 0.7],
      [1, 0],
    ]);
    const x = right - 110;
    ctx.fillRect(x, area.top, area.right - x, area.bottom - area.top);
    ctx.restore();
  }
  function write(
    ctx: Context,
    text: string,
    x: number,
    y: number,
    font: string,
    color: string
  ) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  function smooth(value: number, from = 0, to = 1) {
    const x = max(0, min((value - from) / (to - from), 1));
    return x * x * (3 - 2 * x);
  }
  /* Always returns the same numbers, so the pictures don't change */
  function random(seed: number) {
    const value = sin(seed * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  /* If a ring around 0, 0 crosses the visible part. Big ones would otherwise
  slow down the whole page. */
  function isRingVisible({ area }: SceneView, radius: number, width: number) {
    const { left, top, right, bottom } = area;
    return hypot(max(-left, right), max(-top, bottom)) > radius - width;
  }

  /* The rings from the logo, the same as in img/circles.png. The arcs are
  given as their angles and lengths in degrees. */
  const rings = {
    inner: [256, 289, 320.5, 352, 24.3, 55.4, 88, 120, 151.8, 184, 220],
    outer: [241.5, 318, 34.5, 111, 188],
    squares: [287.5, 303.6, 4, 20.4, 81, 97, 157.7, 174, 234.6],
  };
  function drawArcs(
    ctx: Context,
    angles: number[],
    length: number,
    radius: number,
    width: number,
    turn: number
  ) {
    ctx.lineWidth = width;
    // Chrome draws them faster one by one than as one path
    for (const angle of angles) {
      const start = angle * degree + turn;
      ctx.beginPath();
      ctx.arc(0, 0, radius, start, start + length * degree);
      ctx.stroke();
    }
  }
  /* The gaps in the inner ring close when "locked" goes from 0 to 1 */
  function drawRings(
    view: SceneView,
    radius: number,
    color: string | CanvasGradient,
    { turn = state.turn, alpha = 1, locked = 0 } = {}
  ) {
    if (!isRingVisible(view, radius, 0)) return;
    const { ctx } = view;
    const size = radius / 305;
    ctx.save();
    ctx.scale(size, size);
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha * 0.4;
    ctx.lineWidth = 16;
    circle(ctx, 0, 0, 305);
    ctx.stroke();
    ctx.globalAlpha = alpha * 0.8;
    const length = 18.5 + locked * 15;
    const angles = rings.inner.map((angle) => angle - 9 - locked * 7.5);
    drawArcs(ctx, angles, length, 336.5, 17, turn);
    drawArcs(ctx, angles, length, 353, 6, turn);
    ctx.globalAlpha = alpha * 0.55;
    drawArcs(ctx, rings.outer, 32, 387.5, 29, -turn * 0.6);
    drawArcs(ctx, rings.squares, 4.2, 387.5, 29, -turn * 0.6);
    ctx.restore();
  }
  function drawTicks(view: SceneView, radius: number, color: string, turn = 0) {
    if (!isRingVisible(view, radius, 14)) return;
    const { ctx } = view;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 120; i++) {
      const angle = i * 3 * degree + turn;
      const length = i % 10 ? 6 : 14;
      ctx.beginPath();
      ctx.moveTo(radius * cos(angle), radius * sin(angle));
      ctx.lineTo((radius - length) * cos(angle), (radius - length) * sin(angle));
      ctx.stroke();
    }
  }

  /* Holes */

  /* The next scene has to cover the window before it can replace this one */
  function roundHole(radius: number, x = 0, y = 0) {
    return {
      hole() {
        const { left, top, right, bottom } = state.area;
        const farthest = hypot(max(-left, right), max(-top, bottom));
        return { x, y, ratio: farthest / radius };
      },
      cut(ctx: Context) {
        circle(ctx, x, y, radius);
        ctx.clip();
      },
    };
  }
  function getRectRatio(width: number, height: number) {
    const { left, top, right, bottom } = state.area;
    return max(max(-left, right) / width, max(-top, bottom) / height) * 2;
  }

  /* 0. A dot at the end of a sentence */

  const dot: Scene = {
    cover: () => blue,
    ...roundHole(8),
    draw(view) {
      const { ctx } = view;
      fill(view, colors.page);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 480);
      glow.addColorStop(0, "rgba(33, 160, 255, 0.16)");
      glow.addColorStop(1, "rgba(33, 160, 255, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(-480, -480, 960, 960);
      drawRings(view, 300, colors.rings);
      drawTicks(view, 262, colors.ticks, state.turn * 0.3);
      drawRings(view, 74, colors.rings, { turn: -state.turn * 1.4 });
      drawRings(view, 18.5, colors.smallRings, { turn: state.turn * 2 });
      ctx.fillStyle = blue;
      circle(ctx, 0, 0, 8);
      ctx.fill();
    },
  };

  /* 1. A zoomed page that scrolls */

  const article = {
    /* Of the picture with the next scene */
    pictureY: 1130,
    pictureWidth: 300,
    pictureHeight: 200,
    /* Where each line of the text is, once it's known how many there are */
    lines: undefined as [number, string][] | undefined,
  };
  const frame = { left: -320, top: -262, width: 640, height: 524, bar: 44 };

  const scroll: Scene = {
    cover: () => blue,
    hole(progress) {
      const { pictureY, pictureWidth, pictureHeight } = article;
      const ratio = getRectRatio(pictureWidth, pictureHeight);
      return { x: 0, y: pictureY * (1 - progress), ratio };
    },
    cut(ctx, progress) {
      const { pictureY, pictureWidth: width, pictureHeight: height } = article;
      const { left, top, bar } = frame;
      ctx.beginPath();
      ctx.rect(left, top + bar, frame.width, frame.height - bar);
      ctx.clip();
      const y = pictureY * (1 - progress);
      ctx.beginPath();
      ctx.rect(-width / 2, y - height / 2, width, height);
      ctx.clip();
    },
    draw(view) {
      const { ctx, progress, zoom } = view;
      const { left, top, width, height, bar } = frame;
      const { left: start } = state.area;
      const gradient = ctx.createLinearGradient(start, 0, 200, 0);
      gradient.addColorStop(0, colors.desk[0]);
      gradient.addColorStop(1, colors.desk[1]);
      fill(view, gradient);
      if (zoom < 0.02) return;
      if (zoom < 4)
        drawRings(view, 470, "white", { alpha: 0.16, turn: state.turn * 0.7 });

      const corners = [12, 12, 0, 0];
      ctx.fillStyle = colors.shadow;
      roundRect(ctx, left + 10, top + 14, width, height, corners);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, top + bar, width, height - bar);
      ctx.clip();
      ctx.fillStyle = colors.page;
      ctx.fillRect(left, top, width, height);
      drawArticle(ctx, progress, zoom);
      ctx.restore();
      ctx.fillStyle = colors.bar;
      roundRect(ctx, left, top, width, bar, corners);
      ctx.fill();
      ctx.fillStyle = colors.buttons;
      for (const i of [0, 1, 2]) {
        circle(ctx, left + 24 + i * 20, top + bar / 2, 5.5);
        ctx.fill();
      }
      ctx.fillStyle = colors.page;
      roundRect(ctx, left + 96, top + 10, width - 120, bar - 20, 12);
      ctx.fill();
      if (state.showOutline) {
        ctx.strokeStyle = state.outlineColor;
        ctx.lineWidth = 3;
        const y = top + bar + 1.5;
        ctx.strokeRect(left + 1.5, y, width - 3, height - bar - 3);
      }
      drawMouse(ctx, 404, 0, progress * article.pictureY);
    },
  };
  const articleFont = "31px Georgia, serif";
  /* The wheel is between the first two parts */
  function getLines(ctx: Context) {
    const parts: [number | undefined, string][] = [
      [
        250,
        getText(
          "articleStart",
          "A wheel is a round thing that turns. People have used it for thousands of years, mostly to move things that are too heavy to carry."
        ),
      ],
      [
        780,
        getText(
          "articleMouse",
          "Later it found its way onto the mouse, where it moves pages."
        ),
      ],
      [undefined, getText("articleEnd", "It now keeps doing that while you are zoomed in.")],
    ];
    const lines: [number, string][] = [];
    let y = 0;
    ctx.save();
    ctx.font = articleFont;
    for (const [start = y + 30, text] of parts) {
      y = start;
      let line = "";
      // After spaces, and between the characters of Japanese and Chinese
      for (const word of text.split(/(?<=\s)|(?<=[\u3040-\u30ff\u4e00-\u9fff、。，])(?![、。，])/)) {
        if (line && ctx.measureText((line + word).trim()).width > 552) {
          lines.push([y, line.trim()]);
          y += 48;
          line = "";
        }
        line += word;
      }
      lines.push([y, line]);
      y += 48;
    }
    ctx.restore();
    return lines;
  }
  function drawArticle(ctx: Context, progress: number, zoom: number) {
    const { pictureY, pictureWidth, pictureHeight } = article;
    const lines = (article.lines ||= getLines(ctx));
    ctx.save();
    ctx.translate(0, pictureY * (1 - progress) - pictureY);
    const left = -276;
    // Only in view at the start
    if (progress < 0.9 && zoom > 0.1) {
      const title = getText("articleTitle", "Wheel");
      const getFont = (size: number) => `600 ${size}px Georgia, serif`;
      ctx.font = getFont(150);
      const size = 150 * min(1, 560 / ctx.measureText(title).width);
      write(ctx, title, left - 6, 40, getFont(size), colors.ink);
      write(
        ctx,
        getText("articleSource", "From the encyclopedia of round things"),
        left,
        104,
        "italic 25px Georgia, serif",
        colors.quiet
      );
      ctx.fillStyle = colors.line;
      ctx.fillRect(left, 150, 620, 2);
    }
    ctx.fillStyle = colors.words[0];
    for (const [y, text] of lines)
      // Too small to read, and text is slow while its size changes
      if (zoom < 0.3) ctx.fillRect(left, y - 17, text.length * 15, 12);
      else write(ctx, text, left, y, articleFont, colors.text);
    drawWoodenWheel(ctx, 0, 580, 125, progress * 7);
    ctx.fillStyle = colors.bar;
    ctx.fillRect(
      -pictureWidth / 2 - 10,
      pictureY - pictureHeight / 2 - 10,
      pictureWidth + 20,
      pictureHeight + 20
    );
    write(
      ctx,
      getText("articlePicture", "Fig. 2. There is more in this picture."),
      -pictureWidth / 2 - 10,
      pictureY + pictureHeight / 2 + 44,
      "italic 21px Georgia, serif",
      colors.quiet
    );
    ctx.restore();
  }
  function drawWoodenWheel(
    ctx: Context,
    x: number,
    y: number,
    radius: number,
    turn: number
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = colors.wood[0];
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-276, radius + 9);
    ctx.lineTo(330, radius + 9);
    ctx.stroke();
    ctx.rotate(turn);
    ctx.strokeStyle = colors.wood[1];
    ctx.lineWidth = 16;
    circle(ctx, 0, 0, radius);
    ctx.stroke();
    ctx.strokeStyle = colors.wood[2];
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = (i * PI) / 5;
      ctx.moveTo(24 * cos(angle), 24 * sin(angle));
      ctx.lineTo((radius - 8) * cos(angle), (radius - 8) * sin(angle));
    }
    ctx.stroke();
    ctx.fillStyle = blue;
    circle(ctx, 0, 0, 24);
    ctx.fill();
    ctx.fillStyle = colors.page;
    circle(ctx, 0, 0, 9);
    ctx.fill();
    ctx.restore();
  }
  function drawMouse(ctx: Context, x: number, y: number, scrolled: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = colors.mouse[0];
    roundRect(ctx, -43, -76, 86, 152, 43);
    ctx.fill();
    ctx.strokeStyle = colors.mouse[1];
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -76);
    ctx.lineTo(0, -12);
    ctx.moveTo(-43, -12);
    ctx.lineTo(43, -12);
    ctx.stroke();
    ctx.fillStyle = "#0d74cf";
    roundRect(ctx, -10, -60, 20, 42, 10);
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = "#8fcbff";
    ctx.beginPath();
    // Seen from above, so the notches are closer together near the edges
    for (let i = 0; i < 6; i++) {
      const angle = ((scrolled / 90 + i) % 6) * (PI / 6);
      const notchY = -39 - 21 * cos(angle);
      ctx.moveTo(-10, notchY);
      ctx.lineTo(10, notchY);
    }
    ctx.stroke();
    ctx.restore();
  }

  /* 2. Every step of the wheel, as a ring */

  const steps: Scene = {
    cover: () => colors.page,
    ...roundHole(8),
    draw(view) {
      const { ctx, zoom } = view;
      fill(view, colors.page);
      if (zoom < 0.02) return;
      drawSteps(view, 0.05, colors.steps, 1.4);
      drawSteps(view, state.strength, blue, 4);
      drawRings(view, 330, colors.rings, { alpha: 0.9, turn: state.turn * 0.4 });
      ctx.fillStyle = colors.page;
      circle(ctx, 0, 0, 30);
      ctx.fill();
      ctx.fillStyle = blue;
      circle(ctx, 0, 0, 14);
      ctx.fill();
    },
  };
  /* Each ring shows how much of the page is left in view after another step */
  function drawSteps(
    view: SceneView,
    strength: number,
    color: string,
    width: number
  ) {
    const { ctx } = view;
    ctx.strokeStyle = color;
    let previous = 314;
    for (let i = 1; i < 200; i++) {
      const radius = 314 / (1 + i * strength);
      if (radius < 34) break;
      // Thinner where they get closer together
      ctx.lineWidth = max(0.8, min(width, (previous - radius) * 0.36));
      previous = radius;
      if (!isRingVisible(view, radius, width)) continue;
      circle(ctx, 0, 0, radius);
      ctx.stroke();
    }
  }

  /* 3. The icon in the toolbar, which turns with the wheel. It's on a page that is
  zoomed out, with its outline and the background around it. Sounds spread from it. */

  const { shapes, angles, tilt, cycle, getColor } = toolbarIcon.design;
  const shape = shapes[shapes.length - 1]; // The biggest one
  const iconSize = 4.75;
  /* The outline is at the edge of it, and the background starts there */
  const pageSize = 288;
  const backgroundWidth = 44;
  const gear = {
    /* It moves for this many seconds after the last event */
    left: 0,
    speed: 0,
    /* Seconds, for the colors */
    time: 0,
    /* In degrees. It follows the steps of the wheel. */
    turn: 0,
    target: 0,
    /* How long ago each sound was, in seconds. It's negative before it plays. */
    sounds: [] as number[],
  };

  const look: Scene = {
    cover: () => blue,
    ...roundHole(8),
    draw(view) {
      const { ctx, zoom } = view;
      fill(view, colors.page);
      if (zoom < 0.02) return;
      const time = gear.time + state.turn;
      const look = { time, tint: { value: 1, speed: 0, target: 1 } } as Look;
      const [inner, outer] = [getColor(look), getColor(look, cycle / 8)];
      if (zoom < 4) {
        for (const age of gear.sounds) drawSound(ctx, age, inner);
        drawPage(ctx, String(outer.map(round)));
      }
      drawIcon(view, `rgb(${inner.map(round)})`, `rgb(${outer.map(round)})`);
      // The way to the next scene, which starts with a curtain in this color
      const start = shape.ring[0] * iconSize;
      for (let i = 1; i < 8; i++) {
        const radius = start / (1 + i * 0.5);
        if (!isRingVisible(view, radius, 1)) continue;
        ctx.lineWidth = radius / 45;
        ctx.strokeStyle = `rgba(${inner.map(round)}, ${0.5 - i * 0.045})`;
        circle(ctx, 0, 0, radius);
        ctx.stroke();
      }
      ctx.fillStyle = getOutlineColor();
      circle(ctx, 0, 0, 14);
      ctx.fill();
    },
  };
  function getOutlineColor() {
    return state.showOutline ? state.outlineColor : colors.noOutline;
  }
  function drawPage(ctx: Context, rgb: string) {
    const { customBackground, backgroundColor } = state;
    ctx.fillStyle = colors.page;
    circle(ctx, 0, 0, pageSize);
    ctx.fill();
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, pageSize);
    ctx.fillStyle = fade(light, rgb, [[0.3, 0.16], [1, 0.03]]);
    ctx.fill();
    ctx.lineWidth = backgroundWidth;
    ctx.strokeStyle = customBackground ? backgroundColor : colors.noBackground;
    circle(ctx, 0, 0, pageSize + backgroundWidth / 2);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = getOutlineColor();
    circle(ctx, 0, 0, pageSize);
    ctx.stroke();
  }
  /* The same parts as in background/icon.ts, which calculates each pixel */
  function drawIcon(view: SceneView, inner: string, outer: string) {
    const { ctx } = view;
    const { tooth, short, long } = angles;
    const drawParts = (edges: number[], parts: number[][]) => {
      const [from, to] = edges.map((edge) => edge * iconSize);
      if (!isRingVisible(view, from, 0)) return;
      ctx.lineWidth = to - from;
      for (const [start, end] of parts) {
        ctx.beginPath();
        ctx.arc(0, 0, (from + to) / 2, start * degree, end * degree);
        ctx.stroke();
      }
    };
    const teeth = [0, 90, 180, 270].map((middle) => [middle - tooth, middle + tooth]);
    const longArcs = [90, 270].map((middle) => [middle + long - 90, middle + 90 - long]);
    const shortArcs = [0, 180].map((middle) => [middle + short[0], middle + short[1]]);
    shortArcs.push(...[0, 180].map((middle) => [middle - short[1], middle - short[0]]));
    ctx.save();
    ctx.rotate((gear.turn + tilt) * degree + state.turn);
    ctx.strokeStyle = inner;
    drawParts(shape.ring, [[0, 360]]);
    drawParts(shape.teeth!, teeth);
    drawParts(shape.ringLines!, teeth);
    ctx.strokeStyle = outer;
    drawParts(shape.arcLines!, longArcs);
    drawParts(shape.arcs, [...longArcs, ...shortArcs]);
    ctx.restore();
  }
  /* A ring that gets bigger and fades, also toward the caption */
  function drawSound(ctx: Context, age: number, color: number[]) {
    if (age <= 0) return;
    const left = 1 - age / soundLength;
    const alpha = 0.65 * left ** 1.5;
    const side = ctx.createLinearGradient(-440, 0, -240, 0);
    ctx.strokeStyle = fade(side, String(color.map(round)), [[0, 0], [1, alpha]]);
    ctx.lineWidth = 3 + 9 * left;
    circle(ctx, 0, 0, (pageSize + backgroundWidth) * (1 + 0.9 * (1 - left ** 2)));
    ctx.stroke();
  }
  const soundLength = 1.1;
  function playIcon() {
    gear.left = 4;
  }
  /* Steps of the wheel, one after the other. Zooming out is negative. */
  function turnIcon(steps: number, hasSound = false) {
    playIcon();
    gear.target += steps * 30;
    // The same pauses as in zoomSounds.preview()
    if (hasSound) for (let i = 0; i < steps; i++) gear.sounds.push(-0.15 * i);
  }
  /* Returns if something is still moving */
  function moveIcon(seconds: number) {
    gear.left = max(0, gear.left - seconds);
    const speed = gear.left ? 1 : 0;
    gear.speed += (speed - gear.speed) * (1 - exp(-seconds * 2.5));
    if (!speed && gear.speed < 0.02) gear.speed = 0;
    gear.time += seconds * gear.speed;
    gear.turn += (gear.target - gear.turn) * (1 - exp(-seconds * 8));
    gear.sounds = gear.sounds
      .map((age) => age + seconds)
      .filter((age) => age < soundLength);
    const isTurning = abs(gear.target - gear.turn) > 0.1;
    return gear.speed > 0 || isTurning || gear.sounds.length > 0;
  }
  /* If a click there hits the icon */
  function isOnIcon({ x, y }: Point) {
    return hypot(x, y) < shape.arcs[1] * iconSize;
  }

  /* 4. A film with the smaller features. The dot before it is its curtain. */

  const film = {
    /* How many seconds of it were shown */
    time: 0,
    /* It slows down and stops this many seconds after the last move */
    left: 0,
    speed: 0,
    /* From 0 to 1 while the picture freezes */
    frost: 0,
    /* The camera follows the cursor, and so do the eyes of the cat */
    look: { x: 0, y: 0 },
  };
  const house = { x: 250, y: 225, scale: 1.8 };
  const stars = Array.from({ length: 170 }, (_, i) => ({
    x: -1300 + random(i) * 2100,
    y: -640 + random(i + 500) * 800,
    size: 0.7 + random(i + 900) ** 3 * 2.2,
  }));
  const flakes = Array.from({ length: 240 }, (_, i) => ({
    x: -1300 + random(i + 60) * 2100,
    y: random(i + 260) * 1300,
    size: 0.8 + random(i + 460) ** 3 * 3.4,
  }));
  function getHills(y: number, height: number, seed: number, step: number) {
    const path = new Path2D();
    path.moveTo(-3000, 1700);
    path.lineTo(-3000, y);
    for (let i = 0, x = -3000; x < 3000; i++, x += step) {
      const size = random(seed + i);
      const peak = height * (i % 2 ? 0.35 + 0.65 * size : 0.15 * size);
      path.lineTo(x + step * 0.3 * random(seed - i), y - peak);
    }
    path.lineTo(3000, 1700);
    path.closePath();
    return path;
  }
  /* The further they are, the more they move with the camera */
  const mountains = [
    { path: getHills(290, 400, 21, 210), color: "#22456f", distance: 0.034 },
    { path: getHills(320, 260, 5, 150), color: "#183657", distance: 0.017 },
  ];
  const snow = new Path2D(
    "M-3000 1700V365C-1500 405 -1100 305 -700 337S-250 325 -60 300 160 279 330 296 900 375 1300 335L3000 355V1700Z"
  );
  const nearSnow = new Path2D(
    "M-3000 1700V450C-1300 420 -900 350 -520 382S60 440 330 392 1000 310 1500 370L3000 380V1700Z"
  );
  const trees = Array.from({ length: 34 }, (_, i) => {
    const x = -1250 + i * 60 + random(i + 40) * 44;
    return { x, y: 330 + random(i + 70) * 34, size: 1 + random(i + 10) * 1.2 };
  }).filter(({ x }) => x < 90 || x > 420);

  const glow: [number, number][] = [
    [0, 0.6],
    [0.2, 0.3],
    [0.5, 0.08],
    [1, 0],
  ];

  const movie: Scene = {
    cover: getOutlineColor,
    hole: roundHole(6).hole,
    cut(ctx, _progress, zoom) {
      circle(ctx, 0, 0, 6 * getDialogSize(zoom));
      ctx.clip();
    },
    draw(view) {
      const { ctx, zoom } = view;
      // Opens while the page zooms in
      const curtain = {
        top: smooth(log(zoom), log(0.11), log(0.75)),
        bottom: smooth(log(zoom), log(0.15), log(0.95)),
      };
      if (curtain.bottom && zoom < 14) {
        drawNight(view);
        drawHouse(ctx);
        follow(ctx, -0.03, () => {
          ctx.fillStyle = "#c3d7ee";
          ctx.fill(nearSnow);
        });
        drawSnowfall(view);
        drawFrost(view);
        // The caption is on top of this
        const darkness = smooth(zoom, 0.3, 0.9);
        const shade = ctx.createLinearGradient(state.area.left, 0, -170, 0);
        ctx.fillStyle = fade(shade, "10, 26, 54", [
          [0, 0.8 * darkness],
          [0.6, 0.66 * darkness],
          [1, 0],
        ]);
        fillLeft(view, -170);
      }
      const size = 0.6 * getDialogSize(zoom);
      if (size) {
        ctx.save();
        ctx.scale(size, size);
        drawDialog(ctx);
        ctx.restore();
      }
      const alpha = min(smooth(zoom, 0.7, 1), smooth(3 - zoom, 0, 1.6));
      drawVideoControls(ctx, view.area, alpha);
      if (curtain.bottom < 1) drawCurtain(ctx, curtain.top, curtain.bottom);
    },
  };
  /* Pops up when the film almost fills the page */
  function getDialogSize(zoom: number) {
    const x = max(0, min(1 - log(zoom) / log(0.62), 1)) - 1;
    return max(0, 1 + 2.4 * x ** 3 + 1.4 * x ** 2);
  }
  /* Things in the distance move with the camera, and the closest ones against
  it. The house stays where it is. */
  function follow(ctx: Context, distance: number, draw: () => void) {
    ctx.save();
    ctx.translate(film.look.x * distance, film.look.y * distance);
    draw();
    ctx.restore();
  }
  function drawNight(view: SceneView) {
    const { ctx } = view;
    const sky = ctx.createLinearGradient(0, -450, 0, 330);
    sky.addColorStop(0, "#0a1730");
    sky.addColorStop(0.6, "#1b3a66");
    sky.addColorStop(1, "#4a78a8");
    fill(view, sky);
    follow(ctx, 0.05, () => {
      ctx.fillStyle = "white";
      for (const { x, y, size } of stars) ctx.fillRect(x, y, size, size);
      ctx.translate(385, -290);
      const moon = ctx.createRadialGradient(0, 0, 40, 0, 0, 420);
      ctx.fillStyle = fade(moon, "190, 215, 250", glow);
      ctx.fillRect(-420, -420, 840, 840);
      ctx.fillStyle = "#f3f8ff";
      circle(ctx, 0, 0, 52);
      ctx.fill();
      ctx.fillStyle = "#dbe7f7";
      for (const [x, y, radius] of [
        [-18, -14, 11],
        [16, 18, 15],
        [10, -26, 6],
      ]) {
        circle(ctx, x, y, radius);
        ctx.fill();
      }
    });
    for (const { path, color, distance } of mountains)
      follow(ctx, distance, () => {
        ctx.fillStyle = color;
        ctx.fill(path);
      });
    const ground = ctx.createLinearGradient(0, 280, 0, 520);
    ground.addColorStop(0, "#8fb0d6");
    ground.addColorStop(1, "#45709f");
    ctx.fillStyle = ground;
    ctx.fill(snow);
    ctx.fillStyle = "#12304f";
    for (const { x, y, size } of trees)
      for (const [bottom, width, height] of [
        [0, 17, 34],
        [-16, 13, 30],
        [-31, 9, 26],
      ]) {
        ctx.beginPath();
        ctx.moveTo(x - width * size, y + bottom * size);
        ctx.lineTo(x, y + (bottom - height) * size);
        ctx.lineTo(x + width * size, y + bottom * size);
        ctx.fill();
      }
  }
  function drawHouse(ctx: Context) {
    ctx.save();
    ctx.translate(house.x, house.y);
    ctx.scale(house.scale, house.scale);
    // Light on the snow
    ctx.save();
    ctx.translate(0, 58);
    ctx.scale(1, 0.32);
    const light = ctx.createRadialGradient(0, 0, 10, 0, 0, 200);
    ctx.fillStyle = fade(light, "255, 214, 130", glow);
    ctx.fillRect(-200, -200, 400, 400);
    ctx.restore();
    // Smoke
    for (let i = 0; i < 6; i++) {
      const age = (film.time * 0.12 + i / 6) % 1;
      ctx.fillStyle = `rgba(205, 220, 240, ${0.3 * (1 - age) * min(1, age * 8)})`;
      const x = 32 + age * 34 + 5 * sin(age * 9 + i);
      circle(ctx, x, -80 - age * 84, 4 + age * 13);
      ctx.fill();
    }
    ctx.fillStyle = "#3a2c33";
    ctx.fillRect(26, -72, 13, 34);
    ctx.fillStyle = "#e4eefa";
    ctx.fillRect(24, -76, 17, 6);
    ctx.fillStyle = "#4b3a42";
    ctx.fillRect(-52, -30, 112, 76);
    ctx.fillStyle = "#5a4750";
    for (let y = -30; y < 46; y += 8) ctx.fillRect(-52, y, 112, 1);
    ctx.fillStyle = "#e4eefa";
    ctx.beginPath();
    ctx.moveTo(-68, -26);
    ctx.lineTo(-44, -66);
    ctx.lineTo(52, -66);
    ctx.lineTo(76, -26);
    ctx.fill();
    ctx.fillStyle = "#33262c";
    ctx.fillRect(30, 4, 20, 42);
    ctx.fillStyle = "#ffcf73";
    circle(ctx, 34, 26, 1.4);
    ctx.fill();
    ctx.fillStyle = "#2b2025";
    ctx.fillRect(-36, -18, 44, 34);
    ctx.fillStyle = "#ffdf9c";
    ctx.fillRect(-33.5, -15.5, 39, 29);
    drawCat(ctx);
    ctx.fillStyle = "#e4eefa";
    ctx.fillRect(-38, 15, 48, 3);
    ctx.fillStyle = "#cfe0f3";
    ctx.beginPath();
    ctx.ellipse(4, 48, 96, 9, 0, 0, 2 * PI);
    ctx.fill();
    ctx.restore();
  }
  /* The same as in img/cat.svg, except for the eyes */
  const catHead = getParts([
    {
      color: "#aaa19b",
      path: "M0-252C92-252 164-206 176-138C188-66 140 4 64 8C40 10-40 10-64 8C-140 4-188-66-176-138C-164-206-92-252 0-252Z",
    },
    {
      color: "rgba(141, 132, 129, 0.55)",
      path: "M-88-234C-60-247-30-252 0-252S60-247 88-234C72-206 58-186 30-184Q0-196-30-184C-58-186-72-206-88-234Z",
    },
    {
      color: "#dfd5c9",
      path: "M0-168C-5-186-12-208-24-224C-40-216-42-194-37-172C-31-146-26-116-36-96C-52-74-104-88-150-52C-134-16-104 6-64 8C-40 10 40 10 64 8C104 6 134-16 150-52C104-88 52-74 36-96C26-116 31-146 37-172C42-194 40-216 24-224C12-208 5-186 0-168Z",
    },
    {
      color: "#ece4da",
      path: "M0-88C46-92 76-66 72-36C66-8 32 0 0 0S-66-8-72-36C-76-66-46-92 0-88Z",
    },
    {
      color: "#837a77",
      line: 10,
      path: "M0-244V-196M-56-236Q-54-214-60-194M56-236Q54-214 60-194",
    },
    {
      color: "rgba(131, 122, 119, 0.75)",
      line: 9,
      path: "M-168-112Q-150-106-134-90M-168-82Q-154-80-142-70M168-112Q150-106 134-90M168-82Q154-80 142-70",
    },
  ]);
  const catEar = getParts([
    {
      color: "#aaa19b",
      path: "M92-226C112-246 138-258 162-258Q178-250 182-228C187-200 184-172 174-138Z",
    },
    {
      color: "#6f6663",
      path: "M114-222C128-234 142-240 156-243C168-218 173-192 168-164Z",
    },
    {
      color: "#aaa19b",
      path: "M130-251C148-260 174-258 184-226Q166-219 147-225Q136-236 130-251Z",
    },
    {
      color: "#dfd5c9",
      path: "M141-250C155-254 170-249 176-231Q163-227 152-231Q145-239 141-250Z",
    },
    {
      color: "#837a77",
      line: 5,
      path: "M130-249Q136-235 147-224Q166-218 183-225",
    },
  ]);
  const catFace = getParts([
    {
      color: "#9c675f",
      path: "M-20-80Q0-88 20-80Q15-66 3-58Q0-56-3-58Q-15-66-20-80Z",
    },
    {
      color: "#7d6a69",
      line: 6,
      path: "M0-57V-45M-30-40Q-15-25 0-45Q15-25 30-40",
    },
    {
      color: "#fffdf9",
      line: 3.5,
      path: "M-62-56Q-140-84-222-82M-62-47Q-142-58-228-42M-60-38Q-136-36-212-4M62-56Q140-84 222-82M62-47Q142-58 228-42M60-38Q136-36 212-4",
    },
  ]);
  function getParts(parts: { color: string; path: string; line?: number }[]) {
    return parts.map((part) => ({ ...part, path: new Path2D(part.path) }));
  }
  function drawParts(ctx: Context, parts: ReturnType<typeof getParts>) {
    ctx.lineCap = ctx.lineJoin = "round";
    for (const { color, path, line } of parts) {
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.lineWidth = line || 0;
      if (line) ctx.stroke(path);
      else ctx.fill(path);
    }
  }
  /* It says hi from the window, and is only seen well after zooming in */
  function drawCat(ctx: Context) {
    ctx.save();
    ctx.translate(-14, 0);
    // Curtains and a plant
    ctx.fillStyle = "#e88b5a";
    ctx.beginPath();
    ctx.moveTo(-19.5, -15.5);
    ctx.quadraticCurveTo(-9, -12, -17, 13.5);
    ctx.lineTo(-19.5, 13.5);
    ctx.moveTo(19.5, -15.5);
    ctx.quadraticCurveTo(9, -12, 17, 13.5);
    ctx.lineTo(19.5, 13.5);
    ctx.fill();

    ctx.fillStyle = "#968d88";
    ctx.beginPath();
    ctx.moveTo(-7, 13.5);
    ctx.bezierCurveTo(-8, 3, -5, 1, 0, 1);
    ctx.bezierCurveTo(5, 1, 8, 3, 7, 13.5);
    ctx.fill();
    // The paw that waves
    ctx.save();
    ctx.translate(6, 6.5);
    ctx.rotate(0.5 + 0.35 * sin(film.time * 5));
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.strokeStyle = "#aaa19b";
    ctx.moveTo(0, 0);
    ctx.lineTo(1.5, -8.5);
    ctx.stroke();
    ctx.strokeStyle = "#dfd5c9";
    ctx.beginPath();
    ctx.moveTo(1.3, -7.6);
    ctx.lineTo(1.5, -8.5);
    ctx.stroke();
    ctx.restore();

    const { x, y } = film.look;
    const [dx, dy] = [x - house.x + 25, y - house.y];
    const distance = hypot(dx, dy) + 60;
    // Its collar has the logo
    ctx.strokeStyle = blue;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, -1.5, 5.7, 0.9, PI - 0.9);
    ctx.stroke();
    ctx.fillStyle = "white";
    circle(ctx, 0, 5.3, 1.5);
    ctx.fill();
    ctx.lineWidth = 0.4;
    circle(ctx, 0, 5.3, 1);
    ctx.stroke();
    ctx.save();
    ctx.translate(0, 2.85);
    ctx.scale(0.044, 0.044);
    drawParts(ctx, catHead);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      drawParts(ctx, catEar);
      ctx.restore();
      ctx.save();
      ctx.translate(side * 78, -120);
      for (const [color, radius] of [
        ["#51484a", 48],
        ["#94793c", 42],
        ["#c3a55a", 39],
      ] as const) {
        ctx.fillStyle = color;
        circle(ctx, 0, 0, radius);
        ctx.fill();
      }
      ctx.translate((dx / distance) * 8, (dy / distance) * 8);
      ctx.fillStyle = "#15131a";
      circle(ctx, 0, 0, 31);
      ctx.fill();
      ctx.fillStyle = "white";
      circle(ctx, -11, -11, 9);
      ctx.fill();
      ctx.restore();
    }
    drawParts(ctx, catFace);
    ctx.restore();
    ctx.restore();
  }
  function drawSnowfall({ ctx, area }: SceneView) {
    const { time, look } = film;
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    flakes.forEach((flake, i) => {
      const { size } = flake;
      const x = flake.x + 12 * sin(time * 0.7 + i) - look.x * size * 0.03;
      const fallen = flake.y + time * (22 + size * 16) - look.y * size * 0.03;
      const y = -700 + (((fallen % 1300) + 1300) % 1300);
      if (x < area.left || x > area.right) return;
      if (y < area.top || y > area.bottom) return;
      circle(ctx, x, y, size);
      ctx.fill();
    });
  }

  /* Ice that grows from the edges of the screen */
  const fern = new Path2D();
  for (let i = 0; i < 11; i++) {
    const x = 14 + i * 13;
    const length = (168 - x) * 0.46;
    fern.moveTo(x - 14, 0);
    fern.lineTo(x, 0);
    for (const side of [-1, 1]) {
      const [dx, dy] = [length * 0.6, length * 0.8 * side];
      fern.moveTo(x, 0);
      fern.lineTo(x + dx, dy);
      for (const part of [0.35, 0.65]) {
        const twig = length * (0.42 - part * 0.3);
        fern.moveTo(x + dx * part, dy * part);
        fern.lineTo(x + dx * part + twig, dy * part);
        fern.moveTo(x + dx * part, dy * part);
        fern.lineTo(x + dx * part - twig * 0.28, dy * part + twig * 0.96 * side);
      }
    }
  }
  function drawFrost(view: SceneView) {
    const { frost } = film;
    if (!frost) return;
    const { ctx } = view;
    fill(view, `rgba(196, 218, 240, ${0.24 * frost})`);
    const { left, top, right, bottom } = state.area;
    const [width, height] = [right - left, bottom - top];
    ctx.save();
    ctx.translate(left + width / 2, top + height / 2);
    ctx.scale(width / 2, height / 2);
    const haze = ctx.createRadialGradient(0, 0, 0.6, 0, 0, 1.45);
    haze.addColorStop(0, "rgba(232, 243, 255, 0)");
    haze.addColorStop(1, `rgba(232, 243, 255, ${0.85 * frost})`);
    ctx.fillStyle = haze;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
    ctx.lineWidth = 1.5;
    const count = 60;
    for (let i = 0; i < count; i++) {
      // Around the screen, starting in the top left corner
      let distance = ((i + 0.7 * random(i)) / count) * 2 * (width + height);
      let [x, y, angle] = [left + distance, top, PI / 2];
      if ((distance -= width) > 0)
        [x, y, angle] = [right, top + distance, PI];
      if ((distance -= height) > 0)
        [x, y, angle] = [right - distance, bottom, -PI / 2];
      if ((distance -= width) > 0)
        [x, y, angle] = [left, bottom - distance, 0];
      // Not behind the links in the corner, and bigger near the others
      if (x > right - 280 && y < top + 110) continue;
      const [centerX, centerY] = [left + width / 2, top + height / 2];
      const corner =
        (abs(x - centerX) / width) * 2 + (abs(y - centerY) / height) * 2 - 1;
      const delay = random(i + 30) * 0.4;
      const growth = smooth(frost, delay, delay + 0.6);
      if (!growth) continue;
      const size = growth * (0.25 + 0.7 * corner ** 2 + 0.6 * random(i + 90) ** 2);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle + (random(i + 60) - 0.5) * 1.3);
      ctx.scale(size, size);
      ctx.stroke(fern);
      ctx.restore();
    }
    fadeEdges(view, "70, 98, 138", 0.4 * frost);
  }
  /* It has the color of the outline. The bottom is always a bit behind. */
  function drawCurtain(ctx: Context, top: number, bottom: number) {
    const { left, right, top: start, bottom: end } = state.area;
    const size = hypot(max(-left, right), max(-start, end)); // Fills the round hole
    const color = getOutlineColor();
    ctx.fillStyle = `rgba(5, 12, 28, ${0.75 * (1 - top)})`;
    ctx.fillRect(-size, -size, 2 * size, 2 * size);
    const folds = 9;
    for (const side of [-1, 1])
      for (let i = 0; i < folds; i++) {
        const outer = side * size * (1 - i / folds);
        const inner = side * size * (1 - (i + 1.04) / folds);
        const edge = side * size;
        const [topOuter, topInner, bottomOuter, bottomInner] = [
          outer + (edge - outer) * top,
          inner + (edge - inner) * top,
          outer + (edge - outer) * bottom,
          inner + (edge - inner) * bottom,
        ];
        ctx.beginPath();
        ctx.moveTo(topOuter, -size);
        ctx.quadraticCurveTo(topOuter, 0, bottomOuter, size);
        ctx.lineTo(bottomInner, size);
        ctx.quadraticCurveTo(topInner, 0, topInner, -size);
        ctx.fillStyle = color;
        ctx.fill();
        const from = (topOuter + bottomOuter) / 2;
        const to = (topInner + bottomInner) / 2;
        const shade = ctx.createLinearGradient(from, 0, to, 0);
        shade.addColorStop(0, "rgba(40, 0, 20, 0.6)");
        shade.addColorStop(0.45, "rgba(40, 0, 20, 0.12)");
        shade.addColorStop(0.7, "rgba(40, 0, 20, 0.24)");
        shade.addColorStop(1, "rgba(40, 0, 20, 0.6)");
        ctx.fillStyle = shade;
        ctx.fill();
      }
  }
  function drawVideoControls(ctx: Context, area: Area, alpha: number) {
    const { left, right, bottom } = state.area;
    if (!alpha || area.bottom < bottom - 120) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const [top, width] = [bottom - 130, area.right - area.left];
    const shade = ctx.createLinearGradient(0, top, 0, bottom);
    shade.addColorStop(0, "rgba(8, 20, 40, 0)");
    shade.addColorStop(1, "rgba(8, 20, 40, 0.75)");
    ctx.fillStyle = shade;
    ctx.fillRect(area.left, top, width, area.bottom - top);
    // Next to the magnification
    const [start, end, y] = [left + 90, right - 200, bottom - 58];
    const played = (0.4 + film.time * 0.01) % 1;
    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    ctx.fillRect(start, y, end - start, 4);
    ctx.fillStyle = blue;
    ctx.fillRect(start, y, (end - start) * played, 4);
    circle(ctx, start + (end - start) * played, y + 2, 8);
    ctx.fill();
    ctx.fillStyle = "white";
    if (state.isFollowing) {
      ctx.fillRect(start, y + 20, 5, 18);
      ctx.fillRect(start + 10, y + 20, 5, 18);
    } else {
      ctx.beginPath();
      ctx.moveTo(start, y + 19);
      ctx.lineTo(start + 17, y + 29);
      ctx.lineTo(start, y + 39);
      ctx.fill();
    }
    ctx.restore();
  }
  /* 0, 0 is the dot of the letter i */
  function drawDialog(ctx: Context) {
    ctx.fillStyle = "rgba(5, 14, 32, 0.4)";
    roundRect(ctx, -222, -84, 440, 310, 14);
    ctx.fill();
    ctx.fillStyle = colors.page;
    roundRect(ctx, -230, -96, 440, 310, 14);
    ctx.fill();
    // Points to the window of the house
    ctx.beginPath();
    ctx.moveTo(90, 210);
    ctx.lineTo(268, 296);
    ctx.lineTo(166, 210);
    ctx.fill();
    // "Hi", because the next scene is inside the dot of the i
    ctx.fillStyle = colors.ink;
    ctx.fillRect(-88, -10, 16, 108);
    ctx.fillRect(-36, -10, 16, 108);
    ctx.fillRect(-74, 36, 40, 15);
    ctx.fillRect(-8, 22, 16, 76);
    ctx.fillStyle = blue;
    circle(ctx, 0, 0, 10);
    ctx.fill();
    ctx.fillStyle = colors.words[1];
    ctx.fillRect(-190, 120, 360, 9);
    roundRect(ctx, -80, 156, 116, 38, 8);
    ctx.fill();
    ctx.fillStyle = blue;
    roundRect(ctx, 54, 156, 116, 38, 8);
    ctx.fill();
  }
  /* What can be clicked in the film */
  function getFilmPart({ x, y }: Point) {
    const { left, bottom } = state.area;
    if (x > -138 && x < 126 && y > -58 && y < 128) return "dialog";
    if (abs(x - left - 98) < 24 && abs(y - bottom + 29) < 22) return "pause";
  }
  function playFilm() {
    film.left = 5;
  }
  /* Returns if something is still moving */
  function moveFilm(seconds: number) {
    const { isFollowing, pointer } = state;
    const frost = isFollowing ? 0 : 1;
    const step = seconds * 1.8;
    film.frost += max(-step, min(frost - film.frost, step));
    // A frozen picture stops at once
    if (!isFollowing) film.left = film.speed = 0;
    film.left = max(0, film.left - seconds);
    const speed = film.left ? 1 : 0;
    film.speed += (speed - film.speed) * (1 - exp(-seconds * 2.5));
    if (!speed && film.speed < 0.02) film.speed = 0;
    film.time += seconds * film.speed;
    const isMoving = film.frost != frost || film.speed > 0;
    if (!isFollowing || !pointer) return isMoving;
    const left = { x: pointer.x - film.look.x, y: pointer.y - film.look.y };
    const amount = 1 - exp(-seconds * 7);
    film.look.x += left.x * amount;
    film.look.y += left.y * amount;
    return isMoving || hypot(left.x, left.y) > 0.5;
  }

  /* 5. Many different sites */

  const site = { width: 132, height: 92, gapX: 164, gapY: 122 };
  const hues = ["#ff7a59", "#2fb67c", "#7b61ff", "#f2b632", "#0d74cf", "#e8508a"];
  /* Of the sites that were turned off by clicking on them */
  const disabledSites = new Set<string>();
  let bulge = { x: 0, y: 0, strength: 0 };

  const sites: Scene = {
    cover: () => blue,
    hole() {
      const { ratio } = avatar.hole();
      const { x, y, size } = placeSite(0, 0);
      return { x, y: y - 10 * size, ratio: ratio / size };
    },
    cut(ctx) {
      const { x, y, size } = placeSite(0, 0);
      circle(ctx, x, y - 10 * size, 9 * size);
      ctx.clip();
    },
    draw(view) {
      const { ctx, area, zoom, progress } = view;
      const gradient = ctx.createLinearGradient(state.area.left, 0, 300, 0);
      gradient.addColorStop(0, colors.desk[0]);
      gradient.addColorStop(1, colors.desk[1]);
      fill(view, gradient);
      if (zoom < 0.02) return;
      const placed = [];
      for (let row = -5; row <= 5; row++)
        for (let column = -9; column <= 6; column++) {
          const { x, y, size } = placeSite(column, row);
          const [width, height] = [site.width * size, site.height * size];
          if (x + width / 2 < area.left || x - width / 2 > area.right) continue;
          if (y + height / 2 < area.top || y - height / 2 > area.bottom) continue;
          placed.push({ column, row, x, y, size });
        }
      // The biggest ones are on top
      placed.sort((a, b) => a.size - b.size);
      for (const { column, row, x, y, size } of placed) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(size, size);
        // The caption is on top of these
        const isMain = !column && !row;
        ctx.globalAlpha = isMain ? 1 : smooth(x, -400, -120) * 0.92 + 0.08;
        drawSite(ctx, column, row, progress);
        ctx.restore();
      }
      if (zoom < 6) fadeEdges(view, colors.edges);
    },
  };
  const avatar = roundHole(9);
  /* The sites near the cursor are bigger and push the others away */
  function placeSite(column: number, row: number) {
    const x = column * site.gapX + (row % 2 ? site.gapX / 2 : 0);
    const y = row * site.gapY;
    const [dx, dy] = [x - bulge.x, y - bulge.y];
    const distance = hypot(dx, dy) / 210;
    const near = exp(-distance * distance) * bulge.strength;
    const push = 52 * near * (distance < 0.001 ? 0 : 1);
    const length = hypot(dx, dy) || 1;
    return {
      x: x + (dx / length) * push * min(1, distance * 2),
      y: y + (dy / length) * push * min(1, distance * 2),
      size: 1 + 0.5 * near,
    };
  }
  function getSiteAt(point: Point) {
    let nearest = { distance: 80, key: "" };
    for (let row = -5; row <= 5; row++)
      for (let column = -9; column <= 6; column++) {
        const { x, y } = placeSite(column, row);
        const distance = hypot(x - point.x, y - point.y);
        const isCaption = column * site.gapX < -400;
        if (distance < nearest.distance && !isCaption)
          nearest = { distance, key: column + " " + row };
      }
    return nearest.key;
  }
  /* Moves the bulge after the cursor. Returns if it's still moving. */
  function moveBulge(seconds: number, isActive: boolean) {
    const { pointer } = state;
    if (!pointer) return false;
    if (!bulge.strength) Object.assign(bulge, pointer);
    const amount = 1 - exp(-seconds * 11);
    const left = {
      x: pointer.x - bulge.x,
      y: pointer.y - bulge.y,
      strength: (isActive ? 1 : 0) - bulge.strength,
    };
    bulge.x += left.x * amount;
    bulge.y += left.y * amount;
    bulge.strength += left.strength * amount;
    if (abs(left.strength) < 0.004) bulge.strength = isActive ? 1 : 0;
    return hypot(left.x, left.y) > 0.3 || abs(left.strength) > 0.004;
  }
  function drawSite(ctx: Context, column: number, row: number, progress: number) {
    const { width, height } = site;
    const isDisabled = disabledSites.has(column + " " + row);
    const isMain = !column && !row;
    const seed = column * 13 + row * 57;
    const kind = isMain ? 0 : Math.floor(random(seed) * 6);
    const color = hues[Math.floor(random(seed + 9) * 6)];
    const scrolled = progress * 40;
    ctx.fillStyle = isDisabled ? colors.disabled : colors.page;
    roundRect(ctx, -width / 2, -height / 2, width, height, 7);
    ctx.fill();
    if (isDisabled) {
      // The symbol for power, which is off
      ctx.strokeStyle = "white";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 2, 17, -0.95, PI + 0.95);
      ctx.moveTo(0, -22);
      ctx.lineTo(0, -4);
      ctx.stroke();
      return;
    }
    if (isMain) {
      ctx.fillStyle = colors.words[2];
      ctx.fillRect(-26, 12, 52, 6);
      ctx.fillRect(-40, 24, 80, 4);
      ctx.fillRect(-34, 32, 68, 4);
      ctx.fillStyle = blue;
      circle(ctx, 0, -10, 13);
      ctx.fill();
      return;
    }
    // Cut off by hand, because clipping each site would be slow
    const [top, bottom] = [-height / 2 + 10, height / 2 - 6];
    const drawBlock = (x: number, y: number, w: number, h: number) => {
      const start = max(y, top);
      if (y + h > top && y < bottom)
        ctx.fillRect(x, start, w, min(y + h, bottom) - start);
    };
    const isRtl = kind == 1;
    const isSidebar = kind == 2;
    const lineStart = isSidebar ? 46 : 8;
    ctx.fillStyle = colors.words[3];
    for (let i = 0; i < 9; i++) {
      const longest = width - 8 - lineStart;
      const length = longest * (0.55 + 0.45 * random(seed + i));
      const x = isRtl ? width - lineStart - length : lineStart;
      drawBlock(x - width / 2, top + 18 + i * 13 - scrolled, length, 5);
    }
    ctx.fillStyle = color;
    if (isSidebar) drawBlock(-width / 2 + 8, top + 14, 28, 60);
    if (kind == 3) {
      // An embedded frame
      const y = -8 - scrolled * 0.6;
      drawBlock(-46, y, 92, 44);
      ctx.fillStyle = colors.page;
      drawBlock(-43, y + 3, 86, 38);
      ctx.fillStyle = color;
    }
    if (kind == 4) drawBlock(-width / 2 + 8, -22 - scrolled, width - 16, 34);
    // The header stays in place
    roundRect(ctx, -width / 2, -height / 2, width, 14, [7, 7, 0, 0]);
    ctx.fill();
  }

  /* The last one is the first one again */
  const scenes = [dot, scroll, steps, look, movie, sites];

  return {
    state,
    scenes,
    smooth,
    setTheme(isDark: boolean) {
      colors = isDark ? themes.dark : themes.light;
    },
    updateTexts() {
      article.lines = undefined;
    },
    getSiteAt,
    toggleSite(key: string) {
      if (!disabledSites.delete(key)) disabledSites.add(key);
    },
    getFilmPart,
    playFilm,
    moveFilm,
    moveBulge,
    playIcon,
    turnIcon,
    moveIcon,
    isOnIcon,
  };
})();
