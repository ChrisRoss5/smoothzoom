/* Puts the captured pages into the images. The idea of all of them is the cone: it
starts at the part of the small page that the zoomed one shows. */

const field = { width: 1280, height: 776, bar: 56 };
const mouse = `<svg viewBox="-104 -164 208 328" fill="none">${art.mouse({ line: "#101b29" })}</svg>`;
const urls = {
  dashboard: "patchwork.example/overview",
  people: "intranet.varden.example/people",
  offer: "kesselgym.example/join",
  lesson: "openhall.example/biology-1/4",
};

/* Where the windows are, and how wide they and the headline are. With a height, only the middle of the zoomed
page is shown, without a window. */
const layouts = {
  screenshot: { headline: 1192, before: { x: 40, y: 528, width: 372 }, after: { x: 440, y: 268, width: 800 } },
  "screenshot-5": { headline: 460, before: { x: -372, y: 528, width: 784 }, after: { x: 604, y: 60, width: 636, height: 813 } },
  "tile-small": { headline: 140, before: { x: -76, y: 172, width: 240 }, after: { x: 214, y: 0, width: 226, height: 280 } },
  "tile-marquee": { headline: 512, before: { x: 472, y: 356, width: 368 }, after: { x: 880, y: 0, width: 520, height: 560 } },
};

const bar = (name) => `
  <div class="bar">
    <svg viewBox="0 0 70 18" fill="none" stroke="#3b4a5b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 9H2M8 3L2 9L8 15M50 9H66M60 3L66 9L60 15" />
    </svg>
    <span>${urls[name]}</span>
    <img src="../../src/img/icon.svg" alt="" />
    <svg viewBox="0 0 96 18" fill="none" stroke="#3b4a5b" stroke-width="2"><path d="M4 9H18M42 3H54V15H42ZM80 3L92 15M92 3L80 15" /></svg>
  </div>`;
/* x and y are where it points to */
const cursor = ({ x, y }, size) => `
  <svg class="cursor" style="left: ${x}px; top: ${y}px" width="${size}" viewBox="0 0 20 30">
    <path d="M0 0V24L5.5 19L9.5 28L14 26L10 17.5H17.5Z" fill="white" stroke="#101b29" stroke-width="1.8" stroke-linejoin="round" />
  </svg>`;

function getWindow(page, file, { x, y, width }, view, isZoomed) {
  const scale = width / field.width;
  const position = { x: view.cursor.x, y: view.cursor.y + field.bar };
  return `
    <div class="window" style="transform: translate(${x}px, ${y}px) scale(${scale})">
      ${bar(page)}
      <img src="/captures/${file}.png" alt="" />
      ${cursor(position, (isZoomed ? 26 : 13) / scale)}
    </div>`;
}

/* The others in the call. One is too close, and one shows us his ceiling. */
function getCall({ x, y, width }, view) {
  const scale = width / field.width;
  const stage = 980 / field.width;
  const { portrait } = people;
  const close = portrait({ skin: "dark", hair: "curly", hairColor: "#1e1717", shirt: "#8a3b3b", background: "#d9c7a8", smile: 1 });
  const usual = portrait({ skin: "rosy", hair: "fringe", hairColor: "#9b9ba0", shirt: "#50585f", background: "#b9c9d2", glasses: "#33383d", collar: "#ffffff" });
  const tiles = [
    ["Grace", close.replace("0 0 100 100", "19 20 62 43")],
    ["Per", usual.replace("0 0 100 100", "-10 6 120 83").replace("M0 0H100V100H0Z", "M-20 0H120V100H-20Z")],
    ["Henrik", `
      <svg viewBox="0 0 244 168" fill="none">
        <path d="M0 0H244V168H0Z" fill="#e9e4da" />
        <path d="M0 0H244L196 60H40Z" fill="#f6f3ec" />
        <path d="M118 0V22" stroke="#8d8576" stroke-width="3" />
        <path d="M84 52Q86 22 118 22T152 52Z" fill="#d9a441" />
        <ellipse cx="118" cy="52" rx="34" ry="5" fill="#fff6d8" />
        <path d="M64 176C64 128 92 112 126 112C160 112 188 128 188 176Z" fill="#f3bda0" />
        <path d="M98 158Q106 152 114 157M138 157Q146 152 154 158" stroke="#c98a6b" stroke-width="4" stroke-linecap="round" />
      </svg>`],
    ["Tom", `
      <svg viewBox="0 0 244 168">
        <path d="M0 0H244V168H0Z" fill="#323a45" />
        <circle cx="122" cy="76" r="44" fill="#6d59a8" />
        <text x="122" y="90" text-anchor="middle" font-size="38" fill="white">TR</text>
      </svg>`],
  ];
  const buttons = [
    "M37 26a7 7 0 0 1 14 0V38a7 7 0 0 1-14 0ZM31 36a13 13 0 0 0 26 0M44 50V57",
    "M27 32H49V52H27ZM49 39L60 33V51L49 45Z",
    "M28 28H60V48H42L34 55V48H28Z",
    "M28 47Q44 34 60 47L55 53L49 49V44M39 44V49L33 53L28 47",
  ];
  return `
    <div class="window call" style="transform: translate(${x}px, ${y}px) scale(${scale})">
      <header>Monday numbers</header>
      <div class="stage">
        <img src="/captures/dashboard-zoomed.png" alt="" />
        ${cursor({ x: view.cursor.x * stage, y: view.cursor.y * stage }, 26 / scale)}
      </div>
      ${tiles.map(([name, picture], i) => `<div class="tile" style="top: ${58 + i * 176}px">${picture}<span>${name}</span></div>`).join("")}
      <div class="buttons">
        ${buttons.map((path, i) => `
          <svg viewBox="0 0 88 88" fill="none" stroke="white" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
            <rect width="88" height="84" rx="42" stroke="none" style="fill: ${i == 3 ? "#d93a3a" : "var(--call-button)"}" />
            <path d="${path}" />
          </svg>`).join("")}
      </div>
    </div>`;
}

/* Around all points, in the direction of the clock */
function getHull(points) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const isOutside = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) <= 0;
  const getHalf = (points) => {
    const half = [];
    for (const point of points) {
      while (half.length > 1 && isOutside(half.at(-2), half.at(-1), point)) half.pop();
      half.push(point);
    }
    return half.slice(0, -1);
  };
  return [...getHalf(sorted), ...getHalf(sorted.reverse())];
}
const getCorners = ({ x, y, width, height }) =>
  [[x, y], [x + width, y], [x, y + height], [x + width, y + height]].map(([x, y]) => ({ x, y }));

/* The part of the small page that the zoomed one shows */
function getFrame(before, after, view) {
  const scale = before.width / field.width;
  const height = (field.height - field.bar) / view.zoom;
  const width = after.height ? (height * after.width) / after.height : field.width / view.zoom;
  const middle = view.x + field.width / view.zoom / 2;
  return {
    x: before.x + (middle - width / 2) * scale,
    y: before.y + (view.y + field.bar) * scale,
    width: width * scale,
    height: height * scale,
  };
}
function drawCone(section, before, after, frame) {
  const scale = before.width / field.width;
  const height = after.height || (after.width / field.width) * field.height;
  // A bit smaller, because of the round corners
  const end = { x: after.x + 5, y: after.y + 2, width: after.width - 10, height: height - 4 };
  const points = getHull([...getCorners(frame), ...getCorners(end)]);
  const path = `M${points.map(({ x, y }) => `${x} ${y}`).join("L")}Z`;
  const getSvg = (content) => `<svg class="cone" fill="none">${content}</svg>`;
  return {
    back: getSvg(`<path d="${path}" style="fill: var(--cone)" />`),
    front: getSvg(`
      <clipPath id="${section.id}-before">
        <rect x="${before.x}" y="${before.y}" width="${before.width}" height="${field.height * scale}" />
      </clipPath>
      <path d="${path}" fill-opacity="0.22" style="fill: var(--cone)" clip-path="url(#${section.id}-before)" />
      <rect x="${frame.x - 2}" y="${frame.y - 2}" width="${frame.width + 4}" height="${frame.height + 4}" stroke-width="4" style="stroke: var(--cone)" />`),
  };
}

/* All fonts get the same width */
function fitHeadline(headline, width) {
  const size = Math.min(128, (100 * width) / headline.offsetWidth);
  headline.style.fontSize = size + "px";
  if (width > 1000) headline.style.top = 134 - size / 2 + "px";
}

/* theme and font are the ones in images.css. Returns where the images are. */
async function compose(views, theme, font) {
  Object.assign(document.documentElement.dataset, { theme, font });
  for (const el of document.querySelectorAll("svg-mouse")) el.outerHTML = mouse;
  const logo = await (await fetch("../../dist/img/smooth-zoom.svg")).text();
  for (const el of document.querySelectorAll("svg-logo")) el.innerHTML = logo;
  const areas = {};
  for (const section of document.querySelectorAll("section")) {
    const { id, dataset } = section;
    const { page } = dataset;
    const file = `${page}-${dataset.view || "zoomed"}`;
    const { headline, before, after } = layouts[id] || layouts.screenshot;
    const view = views[file];
    let frame = getFrame(before, after, view);
    let zoomed = getWindow(page, file, after, view, true);
    if (id == "screenshot-1") zoomed = getCall(after, view);
    if (id == "screenshot-5") {
      // The icon of the extension opens the popup
      const scale = before.width / field.width;
      frame = { x: before.x + 1100 * scale, y: before.y + 4 * scale, width: 48 * scale, height: 48 * scale };
      zoomed = `<img class="popup" src="/captures/popup.png" alt="" />`;
    } else if (after.height) {
      zoomed = `
        <div class="panel" style="left: ${after.x}px; top: ${after.y}px; width: ${after.width}px; height: ${after.height}px">
          <img src="/captures/${file}.png" alt="" />
        </div>`;
    }
    const { back, front } = drawCone(section, before, after, frame);
    section.insertAdjacentHTML("afterbegin", back + getWindow(page, page, before, view) + front + zoomed);
    fitHeadline(section.querySelector("h2"), headline);
    areas[id] = section.getBoundingClientRect().toJSON();
  }
  await Promise.all([...document.images].map((image) => image.decode()));
  document.getAnimations().forEach((animation) => animation.finish()); // The logo
  return areas;
}
