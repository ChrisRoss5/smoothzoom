/* Makes the tiles: the redhead looks at the zoomed fisherman. The windows and the logo
are the ones of ../images.js. */

/* before is the small page, and after the zoomed part of it. "wide" says how much of the
page fits into the width of it. headline is the size.
x is the middle of the face. */
const files = { tile: "tile-small", marquee: "tile-marquee" };
const getDesign = (headline, [x, y, width], [left, top, size], [middle, up, height]) => ({
  headline,
  before: { x, y, width },
  after: { x: left, y: top, width: size, height: size, wide: 150, isRound: true },
  face: { name: "glance", x: middle, y: up, height },
});
const designs = {
  tile: getDesign(42, [18, 140, 236], [208, 146, 112], [374, 60, 240]),
  marquee: getDesign(112, [56, 252, 640], [586, 248, 290], [1156, 50, 530]),
};

/* The part of the page that is in the panel */
function getPart(view, after) {
  const width = after.wide;
  const height = (width * after.height) / after.width;
  return { x: view.target.x - width / 2, y: view.target.y - height / 2, width, height };
}
/* On the small page */
function getSmallPart(before, part) {
  const scale = before.width / field.width;
  return {
    x: before.x + part.x * scale,
    y: before.y + (part.y + field.bar) * scale,
    width: part.width * scale,
    height: part.height * scale,
  };
}
function getPanel(file, after, view, part) {
  const position = `left: ${after.x}px; top: ${after.y}px; width: ${after.width}px; height: ${after.height}px`;
  if (after.isCard) return `<div class="panel" style="${position}"></div>`;
  const scale = after.width / (part.width * view.zoom);
  const left = (view.x - part.x) * view.zoom * scale;
  const top = (view.y - part.y) * view.zoom * scale;
  return `
    <div class="panel${after.isRound ? " round" : ""}" style="${position}">
      <img src="/captures/${file}.png" alt="" style="left: ${left}px; top: ${top}px; width: ${field.width * scale}px" />
    </div>`;
}
/* Like drawCone(), but it can end at a circle, or start without a small page */
function drawBeam({ x, y, width, height }, { isRound, ...after }, page) {
  let end = getCorners({ x: after.x + 2, y: after.y + 2, width: after.width - 4, height: after.height - 4 });
  if (isRound)
    end = Array.from({ length: 60 }, (_, i) => ({
      x: after.x + (after.width / 2) * (1 + Math.cos((i / 30) * Math.PI)),
      y: after.y + (after.width / 2) * (1 + Math.sin((i / 30) * Math.PI)),
    }));
  const points = getHull([...getCorners({ x, y, width, height }), ...end]);
  const path = `M${points.map(({ x, y }) => `${x} ${y}`).join("L")}Z`;
  const frame = `<rect x="${x - 2}" y="${y - 2}" width="${width + 4}" height="${height + 4}" stroke-width="4" style="stroke: var(--cone)" />`;
  return {
    back: `<svg class="cone" fill="none"><path d="${path}" style="fill: var(--cone)" /></svg>`,
    // Also over the page, like in the screenshots, but stronger
    front: `
      <svg class="cone" fill="none">
        <clipPath id="${page.id}"><rect x="${page.x}" y="${page.y}" width="${page.width}" height="${(page.width * field.height) / field.width}" /></clipPath>
        <path d="${path}M${x} ${y}h${width}v${height}h${-width}Z" fill-rule="evenodd" fill-opacity="0.65" style="fill: var(--cone)" clip-path="url(#${page.id})" />
        ${frame}
      </svg>`,
  };
}
const getFace = ({ name, x, y, height }) => `
  <div class="face" style="left: ${x}px; top: ${y}px; height: ${height}px">
    <img src="faces/cutouts/${name}.png" alt="" />
    <div class="shade"></div>
  </div>`;

/* theme and font are the ones in ../images.css. Returns where the images are. */
async function composeFaces(views, theme, font) {
  Object.assign(document.documentElement.dataset, { theme, font });
  const logo = await (await fetch("../../dist/img/smooth-zoom.svg")).text();
  const page = "portraits";
  const file = page + "-closer";
  const view = views[file];
  const areas = {};
  for (const [type, { headline, before, after, face }] of Object.entries(designs)) {
    const section = document.createElement("section");
    section.className = type;
    document.body.append(section);
    const part = getPart(view, after);
    const { back, front } = drawBeam(getSmallPart(before, part), after, { ...before, id: type });
    // The parts of a page are in front of her, but the cone is behind her
    section.innerHTML = [
      back, getFace(face), getWindow(page, page, before, view), front, getPanel(file, after, view, part),
      `<svg-logo>${logo}</svg-logo>`, `<h2 style="font-size: ${headline}px">Enhance.</h2>`,
    ].join("");
    areas[files[type]] = section.getBoundingClientRect().toJSON();
  }
  await Promise.all([...document.images].map((image) => image.decode()));
  document.getAnimations().forEach((animation) => animation.finish()); // The logo
  return areas;
}
