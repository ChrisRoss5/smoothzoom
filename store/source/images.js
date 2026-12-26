/* The window with the cat, as the extension shows it: from as small as it is on
the page to as big as it gets on the next screenshot */
{
  const file = "../images/screenshot-2.png";
  const area = { x: 572, y: 24, size: 700 }; // On the second screenshot
  const frames = [
    { x: 313, y: 636, size: 44 },
    { x: 404, y: 632, size: 88 },
    { x: 562, y: 618, size: 184 },
    { x: 1000, y: 552, size: 596 },
  ];
  const draw = ({ x, y, size }, i) => {
    const scale = size / area.size;
    const [left, top] = [x - size / 2, y - size / 2];
    return `
      <clipPath id="frame-${i}"><rect x="${left}" y="${top}" width="${size}" height="${size}" /></clipPath>
      ${i ? `<rect x="${left}" y="${top}" width="${size}" height="${size}" filter="url(#shadow)" />` : ""}
      <image href="${file}" x="${left - area.x * scale}" y="${top - area.y * scale}"
        width="${1280 * scale}" height="${800 * scale}" clip-path="url(#frame-${i})" />
      <rect x="${left}" y="${top}" width="${size}" height="${size}" fill="none"
        stroke="#ff0000" stroke-width="${2.5 + i * 1.5}" />`;
  };
  document.querySelector("#screenshot-1 svg").innerHTML = `
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="10" stdDeviation="16" flood-color="#050e20" flood-opacity="0.7" />
    </filter>
    ${frames.map(draw).join("")}`;
}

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
fill("#tile", {
  width: 440,
  height: 280,
  cat: { x: 220, y: 155, size: 0.49 },
  page: 185,
  paws: 148,
  draw: () => `
    <path d="M0 0H440V280H0Z" fill="url(#tile-glow)" />
    ${art.rings(220, 112, 138, "white", { opacity: 0.85, turn: 6 })}`,
});
fill("#marquee", {
  width: 1400,
  height: 560,
  cat: { x: 1010, y: 322, size: 1 },
  page: 530,
  paws: 215,
  draw: () => `
    <path d="M0 0H1400V560H0Z" fill="url(#marquee-glow)" />
    ${art.rings(1010, 224, 262, "white", { opacity: 0.85, turn: 6 })}
    <image href="../../src/img/icon.svg" x="82" y="100" width="80" height="80" />
    <g fill="#2a2f45" font-weight="700">
      <text x="178" y="158" font-size="50" letter-spacing="-1">SmoothZoom</text>
      <text x="78" y="312" font-size="128" letter-spacing="-5">Zoom into</text>
      <text x="78" y="436" font-size="128" letter-spacing="-5">any page.</text>
    </g>`,
});
/* The preview of zoom.k1k1.dev in messengers */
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
