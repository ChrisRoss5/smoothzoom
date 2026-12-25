/* Drawings for page.html and images.html. They all return SVG markup. The cat
and its house are the ones from the update page. */

const art = (() => {
  const { PI, sin, cos } = Math;
  const degree = PI / 180;
  const round = (value) => Math.round(value * 100) / 100;
  const many = (count, draw) => Array.from({ length: count }, (_, i) => draw(i)).join("");
  /* Always returns the same numbers, so the pictures don't change */
  function random(seed) {
    const value = sin(seed * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  /* The rings from the logo, the same as in img/circles.png. The arcs are given
  as their angles and lengths in degrees. */
  const angles = {
    inner: [256, 289, 320.5, 352, 24.3, 55.4, 88, 120, 151.8, 184, 220],
    outer: [241.5, 318, 34.5, 111, 188],
    squares: [287.5, 303.6, 4, 20.4, 81, 97, 157.7, 174, 234.6],
  };
  function arc(radius, start, length) {
    const [x1, y1, x2, y2] = [start, start + length].flatMap((angle) => [
      round(radius * cos(angle * degree)),
      round(radius * sin(angle * degree)),
    ]);
    return `M${x1} ${y1}A${radius} ${radius} 0 0 1 ${x2} ${y2}`;
  }
  /* Its middle is at x and y */
  function rings(x, y, radius, color, { turn = 0, opacity = 1 } = {}) {
    const paths = (list, size, length) =>
      list.map((angle) => arc(size, angle, length)).join("");
    const inner = angles.inner.map((angle) => angle - 9 + turn);
    const outer = angles.outer.map((angle) => angle + turn);
    const squares = angles.squares.map((angle) => angle + turn);
    return `
      <g transform="translate(${x} ${y}) scale(${radius / 305})" fill="none"
        stroke="${color}" opacity="${opacity}">
        <circle r="305" stroke-width="16" opacity="0.5" />
        <path d="${paths(inner, 336.5, 18.5)}" stroke-width="17" />
        <path d="${paths(inner, 353, 18.5)}" stroke-width="6" />
        <path d="${paths(outer, 387.5, 32)}${paths(squares, 387.5, 4.2)}"
          stroke-width="29" opacity="0.75" />
      </g>`;
  }

  /* The same, but each part has the color of its angle, for picking colors */
  function colorRings(x, y, radius) {
    const draw = (list, size, length, width, opacity) =>
      list
        .map((angle) => {
          const hue = (angle + length / 2 + 450) % 360;
          return `<path d="${arc(size, angle, length)}" stroke="hsl(${round(hue)} 100% 58%)"
            stroke-width="${width}" opacity="${opacity}" />`;
        })
        .join("");
    const inner = angles.inner.map((angle) => angle - 9);
    const circle = Array.from({ length: 120 }, (_, i) => i * 3);
    return `
      <g transform="translate(${x} ${y}) scale(${radius / 305})" fill="none">
        ${draw(circle, 305, 3.3, 30, 1)}
        ${draw(inner, 341, 18.5, 17, 0.75)}
        ${draw(inner, 357, 18.5, 6, 0.75)}
        ${draw(angles.outer, 391, 32, 29, 0.55)}
        ${draw(angles.squares, 391, 4.2, 29, 0.55)}
      </g>`;
  }

  /* The village */

  function hills(y, height, seed, step) {
    let path = `M-100 900V${y}`;
    for (let i = 0, x = -100; x < 1500; i++, x += step) {
      const size = random(seed + i);
      const peak = height * (i % 2 ? 0.35 + 0.65 * size : 0.15 * size);
      path += `L${round(x + step * 0.3 * random(seed - i))} ${round(y - peak)}`;
    }
    return path + "V900Z";
  }
  function tree(x, y, size) {
    const layers = [
      [0, 17, 34],
      [-16, 13, 30],
      [-31, 9, 26],
    ];
    return layers
      .map(
        ([bottom, width, height]) =>
          `M${round(x - width * size)} ${round(y + bottom * size)}` +
          `L${round(x)} ${round(y + (bottom - height) * size)}` +
          `L${round(x + width * size)} ${round(y + bottom * size)}Z`
      )
      .join("");
  }
  /* A house in the distance, standing on y */
  function smallHouse(x, y, size, windows = 2) {
    const wall = ["#3d3344", "#46363f", "#35354c"][Math.floor(random(x) * 3)];
    return `
      <g transform="translate(${x} ${y}) scale(${size})">
        <ellipse cy="1" rx="46" ry="6" fill="#ffd682" opacity="0.28" />
        <path d="M14-46h7v16h-7z" fill="#33262c" />
        <path d="M-28 0V-26H28V0Z" fill="${wall}" />
        <path d="M-35-24L-20-46H20L35-24Z" fill="#dfeaf8" />
        ${many(windows, (i) => `<path d="M${-19 + i * (windows > 2 ? 13 : 24)}-19h10v10h-10z" fill="#ffdf9c" />`)}
      </g>`;
  }
  /* 1280 x 800. The wall of the big house leaves place for the next scene. */
  function village() {
    const stars = many(210, (i) => {
      const size = round(0.6 + random(i + 900) ** 3 * 1.7);
      const [x, y] = [round(random(i) * 1280), round(random(i + 500) * 470)];
      if (x > 800 && y < 80) return ""; // The links at the top
      return `<circle cx="${x}" cy="${y}" r="${size}" opacity="${round(0.45 + 0.55 * random(i + 77))}" />`;
    });
    const flakes = many(120, (i) => {
      const size = round(0.8 + random(i + 460) ** 3 * 3);
      const [x, y] = [round(random(i + 60) * 1280), round(random(i + 260) * 800)];
      if (y < 80) return "";
      return `<circle cx="${x}" cy="${y}" r="${size}" />`;
    });
    const trees = many(30, (i) => {
      const x = i * 45 + random(i + 40) * 34;
      if (x > 120 && x < 460) return "";
      return tree(x, 602 + random(i + 70) * 26, 0.9 + random(i + 10) * 0.9);
    });
    return `
      <svg viewBox="0 0 1280 800">
        <defs>
          <linearGradient id="sky" x2="0" y2="1">
            <stop stop-color="#081228" />
            <stop offset="0.45" stop-color="#16305a" />
            <stop offset="0.78" stop-color="#4a78a8" />
          </linearGradient>
          <linearGradient id="ground" x2="0" y2="1">
            <stop stop-color="#a5c0e0" />
            <stop offset="1" stop-color="#45709f" />
          </linearGradient>
          <linearGradient id="near" x2="0" y2="1">
            <stop stop-color="#dbe8f7" />
            <stop offset="1" stop-color="#93b2d6" />
          </linearGradient>
          <radialGradient id="moonlight">
            <stop offset="0.1" stop-color="#bed7fa" stop-opacity="0.6" />
            <stop offset="0.3" stop-color="#bed7fa" stop-opacity="0.24" />
            <stop offset="0.6" stop-color="#bed7fa" stop-opacity="0.07" />
            <stop offset="1" stop-color="#bed7fa" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="light">
            <stop offset="0" stop-color="#ffd682" stop-opacity="0.75" />
            <stop offset="0.5" stop-color="#ffd682" stop-opacity="0.2" />
            <stop offset="1" stop-color="#ffd682" stop-opacity="0" />
          </radialGradient>
        </defs>
        <path d="M0 0H1280V800H0Z" fill="url(#sky)" />
        <g fill="white">${stars}</g>
        <circle cx="1128" cy="150" r="330" fill="url(#moonlight)" />
        <circle cx="1128" cy="150" r="46" fill="#f3f8ff" />
        <path d="M1112 128a10 10 0 1 0 .1 0M1142 152a13 13 0 1 0 .1 0M1137 122a5 5 0 1 0 .1 0"
          fill="#dbe7f7" />
        <path d="${hills(560, 300, 21, 150)}" fill="#22456f" />
        <path d="${hills(585, 190, 5, 110)}" fill="#183657" />
        <path d="M0 590C200 560 380 612 600 588S1010 552 1280 584V800H0Z" fill="url(#ground)" />
        ${smallHouse(548, 606, 0.62, 2)}
        ${smallHouse(655, 612, 0.8, 3)}
        ${smallHouse(792, 603, 0.6, 2)}
        ${smallHouse(884, 618, 0.95, 2)}
        ${smallHouse(1016, 606, 0.7, 3)}
        ${smallHouse(1168, 612, 0.85, 2)}
        <path d="${trees}" fill="#12304f" />
        ${house()}
        <path d="M0 706C180 688 420 700 640 716S1080 676 1280 690V800H0Z" fill="url(#near)" />
        <path d="${tree(66, 742, 2.7)}${tree(1222, 748, 3)}${tree(1140, 730, 1.9)}" fill="#0f2844" />
        <g fill="white" opacity="0.85">${flakes}</g>
      </svg>`;
  }
  function house() {
    return `
      <ellipse cx="300" cy="702" rx="290" ry="52" fill="url(#light)" />
      ${many(5, (i) => {
        const opacity = round(0.36 * (1 - i / 5));
        return `<circle cx="${400 + i * 21}" cy="${round(462 - i * 6 - 5 * sin(i * 2))}"
          r="${8 + i * 4}" fill="#cddcf0" opacity="${opacity}" />`;
      })}
      <path d="M372 474h24v60h-24z" fill="#3a2c33" />
      <path d="M368 466h32v12h-32z" fill="#e4eefa" />
      <path d="M190 560H420V706H190Z" fill="#46363e" />
      <path d="${many(23, (i) => `M190 ${562 + i * 6.25}h230`)}" stroke="#5a4750" stroke-width="0.6" />
      <path d="M352 624h40v82h-40z" fill="#33262c" />
      <circle cx="359" cy="668" r="2.4" fill="#ffcf73" />
      <path d="M160 568L206 492H404L450 568Z" fill="#e4eefa" />
      <path d="M160 568h290v6h-290z" fill="#b9cce6" />`;
  }

  /* The cat, holding something 400 wide and 260 high. 0, 0 is between its paws,
  on the top edge of the thing. */
  function cat() {
    const eye = (side) => `
      <g transform="translate(${side * 68} -128)">
        <ellipse rx="46" ry="43" fill="#e3f28a" />
        <ellipse rx="46" ry="43" fill="none" stroke="#1a1d2c" stroke-width="5" />
        <circle cy="6" r="30" fill="#11131f" />
        <circle cx="-11" cy="-7" r="10" fill="white" />
        <circle cx="12" cy="17" r="5" fill="white" opacity="0.8" />
      </g>`;
    const ear = (side) => `
      <g transform="scale(${side} 1)">
        <path d="M46-226C74-262 122-300 146-304C158-280 164-216 154-166Z" fill="#2a2f45" />
        <path d="M80-230C100-254 124-272 136-275C142-256 146-222 140-192Z" fill="#c97f8f" />
      </g>`;
    const whiskers = many(6, (i) => {
      const side = i < 3 ? -1 : 1;
      const slope = (i % 3) - 1;
      return `M${side * 74} ${-74 + slope * 9}Q${side * 140} ${-78 + slope * 18} ${side * 206} ${-70 + slope * 34}`;
    });
    return `
      <path d="M-150 260C-196 120-150-20 0-20S196 120 150 260Z" fill="#262b40" />
      ${ear(-1)}${ear(1)}
      <ellipse cy="-122" rx="166" ry="124" fill="#2a2f45" />
      <path d="M-30-238Q-26-214-28-196M0-244V-198M30-238Q26-214 28-196" fill="none"
        stroke="#1d2134" stroke-width="13" stroke-linecap="round" />
      ${eye(-1)}${eye(1)}
      <path d="M-17-84Q0-92 17-84Q12-66 0-62Q-12-66-17-84Z" fill="#f2a4a4" />
      <path d="M0-62V-50M-34-52Q-18-32 0-50Q18-32 34-52" fill="none" stroke="#8b93b5"
        stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />
      <path d="${whiskers}" fill="none" stroke="#aab3d6" stroke-width="3" stroke-linecap="round" />`;
  }
  function paws(distance = 132) {
    return [-1, 1]
      .map(
        (side) => `
      <g transform="translate(${side * distance} 8)">
        <path d="M-44 6C-46-34-26-48 0-48S46-34 44 6C44 34 26 42 0 42S-44 34-44 6Z" fill="#2a2f45" />
        <path d="M-15 14V36M15 14V36" stroke="#151828" stroke-width="6" stroke-linecap="round" />
      </g>`
      )
      .join("");
  }

  /* A mouse for computers, 200 wide and 320 high, with a pressed right button.
  0, 0 is its middle. The wheel can turn. */
  function mouse({ line = "#c3dcf6", turn = 0.5 } = {}) {
    // Seen from the front, so the notches are closer together near the edges
    const notches = many(5, (i) => {
      const y = round(-82 - 40 * cos((((turn + i) % 5) + 0.01) * (PI / 5)));
      const width = 18 - Math.abs(y + 82) / 7;
      return `M${-width} ${y}H${width}`;
    });
    return `
      <path d="M-100-60A100 100 0 0 1 100-60V60A100 100 0 0 1-100 60Z" fill="white" />
      <path d="M4-160A100 100 0 0 1 100-60V-26H4Z" fill="#21a0ff" />
      <path d="M-100-26H100M0-160V-26" stroke="${line}" stroke-width="8" />
      <rect x="-23" y="-128" width="46" height="92" rx="23" fill="#0d74cf" stroke="white" stroke-width="8" />
      <path d="${notches}" stroke="#8fcbff" stroke-width="5" stroke-linecap="round" />`;
  }

  return { random, many, rings, colorRings, village, cat, paws, mouse };
})();
