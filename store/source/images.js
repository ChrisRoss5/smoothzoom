/* The cat holds a page with the same picture, and so on */
function repeat(picture, depth = 6) {
  const { width, height, cat, page, paws, draw } = picture;
  const ratio = width / page;
  const inside = depth ? repeat(picture, depth - 1) : "";
  return `
    ${draw()}
    <g transform="translate(${cat.x} ${cat.y}) scale(${cat.size})">${art.cat()}</g>
    <g transform="translate(${cat.x - page / 2} ${cat.y}) scale(${1 / ratio})">
      <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inside}</svg>
      <rect width="${width}" height="${height}" fill="none" stroke="#ff0000" stroke-width="${3.4 * ratio}" />
    </g>
    <g transform="translate(${cat.x} ${cat.y - 9 * cat.size}) scale(${cat.size})">${art.paws(paws)}</g>`;
}
function fill(id, picture) {
  const { width, height } = picture;
  document.querySelector(id).innerHTML = `
    <svg viewBox="0 0 ${width} ${height}">
      <radialGradient id="${id.slice(1)}-glow" gradientUnits="userSpaceOnUse"
        cx="${picture.cat.x}" cy="${height * 0.4}" r="${width * 0.6}">
        <stop stop-color="#ffe27d" />
        <stop offset="1" stop-color="#ffb02e" />
      </radialGradient>
      ${repeat(picture)}
    </svg>`;
}
fill("#share", {
  width: 1200,
  height: 630,
  cat: { x: 850, y: 322, size: 1.05 },
  page: 540,
  paws: 209,
  draw: () => `
    <path d="M0 0H1200V630H0Z" fill="url(#share-glow)" />
    ${art.rings(850, 220, 275, "white", { opacity: 0.85, turn: 6 })}
    <image href="../../src/img/icon.svg" x="62" y="150" width="68" height="68" />
    <g fill="#2a2f45" font-weight="700">
      <text x="144" y="199" font-size="42" letter-spacing="-1">SmoothZoom</text>
      <text x="58" y="338" font-size="104" letter-spacing="-4">Zoom into</text>
      <text x="58" y="440" font-size="104" letter-spacing="-4">any page.</text>
    </g>`,
});
