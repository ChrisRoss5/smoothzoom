/* Puts the scenes into each other */

const { many, random } = art;

const drawings = {
  "svg-village": () => art.village(),
  "svg-mouse": () => art.mouse(),

  "svg-window": () => `
    <svg viewBox="0 0 1280 800">
      <defs>
        <linearGradient id="wall">
          <stop stop-color="#423239" />
          <stop offset="1" stop-color="#53414a" />
        </linearGradient>
        <radialGradient id="room" cx="0.5" cy="0.35" r="0.8">
          <stop stop-color="#fff0c2" />
          <stop offset="0.55" stop-color="#ffd98a" />
          <stop offset="1" stop-color="#f0ab58" />
        </radialGradient>
        <linearGradient id="curtain">
          <stop stop-color="#c9602f" />
          <stop offset="0.3" stop-color="#ee8f5c" />
          <stop offset="0.55" stop-color="#d06a38" />
          <stop offset="0.8" stop-color="#ee8f5c" />
          <stop offset="1" stop-color="#c9602f" />
        </linearGradient>
        <linearGradient id="sill" x2="0" y2="1">
          <stop stop-color="white" />
          <stop offset="1" stop-color="#b9cfe9" />
        </linearGradient>
        <clipPath id="inside"><path d="M624 72H1196V676H624Z" /></clipPath>
      </defs>
      <path d="M0 0H1280V800H0Z" fill="url(#wall)" />
      ${many(9, (i) => `<path d="M0 ${i * 100}H1280" stroke="#30232a" stroke-width="7" /><path d="M0 ${i * 100 + 6}H1280" stroke="#66515b" stroke-width="3" />`)}
      ${many(26, (i) => {
        const [x, y] = [random(i) * 1280, 14 + i * 31 + random(i + 9) * 14];
        return `<path d="M${x} ${y}q90 ${-6 + random(i + 5) * 12} ${120 + random(i + 3) * 180} 0" stroke="#3a2c33" stroke-width="3" fill="none" opacity="0.6" />`;
      })}
      <path d="M592 40H1228V712H592Z" fill="#2b2025" />
      <path d="M624 72H1196V676H624Z" fill="url(#room)" />
      <g clip-path="url(#inside)">
        <path d="M640 250H1190V262H640Z" fill="#b9753f" />
        <path d="M742 176h20v74h-20z" fill="#2f7fbf" /><path d="M766 190h16v60h-16z" fill="#e4eefa" />
        <path d="M786 168h22v82h-22z" fill="#c9503f" />
        <circle cx="1090" cy="218" r="32" fill="#e8508a" />
        <path d="M1064 204q30 -14 52 8M1060 220q34 -14 60 6M1068 238q26 -8 46 2M1078 190q-14 30 4 58"
          fill="none" stroke="#b83067" stroke-width="4" />
        <path d="M620 60H716C716 260 690 520 634 700H620Z" fill="url(#curtain)" />
        <path d="M1200 60H1104C1104 260 1130 520 1186 700H1200Z" fill="url(#curtain)" />
        <g transform="translate(910 395)">
          ${art.cat()}
          <rect x="-203" y="0" width="406" height="264" rx="16" fill="#e9eef6" stroke="#9fb0c8" stroke-width="3" />
        </g>
      </g>
      <path d="M572 700Q590 664 640 672T760 668T900 674T1040 666T1160 672T1250 700Q1256 742 1220 738H600Q566 742 572 700Z"
        fill="url(#sill)" />
      ${many(44, (i) => {
        const [x, y] = [random(i + 31) * 1280, random(i + 130) * 800];
        // Not on the text and the face
        if ((x < 580 && y > 170 && y < 650) || (x > 730 && x < 1090 && y < 400)) return "";
        return `<circle cx="${x}" cy="${y}" r="${3 + random(i + 71) ** 3 * 11}" fill="white" opacity="${0.35 + random(i) * 0.5}" />`;
      })}
    </svg>`,
  /* On top of the thing that it holds */
  "svg-paws": () => `
    <svg viewBox="0 0 1280 800"><g transform="translate(910 377)">${art.paws(150)}</g></svg>`,

  "svg-hold": () => `
    <svg viewBox="0 0 1280 800">
      <path d="M0 0H1280V800H0Z" fill="#fff8ea" />
      <circle cx="1030" cy="262" r="210" fill="#dcebf8" />
      <path d="M1030 90C1030 20 960 40 930 0" fill="none" stroke="#7f9cc9" stroke-width="9" />
      <g transform="translate(1030 256) scale(1.08)">
        ${art.mouse({ line: "#b9cbe4" })}
        <path d="M-100-60A100 100 0 0 1 100-60V60A100 100 0 0 1-100 60Z" fill="none" stroke="#7f9cc9" stroke-width="5" />
      </g>
      <g fill="none" stroke="#e8432e" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
        <path d="M876 206V132M856 152L876 130L896 152M876 236V310M856 290L876 312L896 290" />
      </g>
      <g transform="translate(1136 236) rotate(-52)">
        <path d="M-52 8C-54-52-30-70 4-70S62-52 58 8L62 260H-50Z" fill="#aaa19b" />
        <path d="M-52 2C-52-52-30-70 4-70S59-52 58 2C38-18-32-18-52 2Z" fill="#dfd5c9" />
        <path d="M-16-28V-62M20-28V-62" stroke="#837a77" stroke-width="7" stroke-linecap="round" />
      </g>
    </svg>`,

  "svg-colors": () => `
    <svg viewBox="0 0 1280 800">
      <defs>
        <radialGradient id="dusk" cx="0.76" cy="0.5" r="0.7">
          <stop stop-color="#24427e" />
          <stop offset="1" stop-color="#0b1530" />
        </radialGradient>
      </defs>
      <path d="M0 0H1280V800H0Z" fill="url(#dusk)" />
      ${art.colorRings(979, 400, 352)}
    </svg>`,

  "svg-tunnel": () => `
    <svg viewBox="0 0 1280 800">
      <defs>
        <linearGradient id="blue">
          <stop stop-color="#0a6fc9" />
          <stop offset="0.75" stop-color="#21a0ff" />
        </linearGradient>
      </defs>
      <path d="M0 0H1280V800H0Z" fill="url(#blue)" />
      ${art.rings(988, 400, 1000, "white", { turn: 8, opacity: 0.12 })}
      ${art.rings(988, 400, 550, "white", { turn: 40, opacity: 0.2 })}
      ${art.rings(988, 400, 285, "white", { opacity: 0.75 })}
    </svg>`,
};

const templates = [...document.querySelectorAll("template")];
/* Enough to see the same things in the first scene when it comes again */
const count = templates.length + 3;
let parent = document.body;
let [x, y, ratio, zoom] = [0, 0, 1, 1];
for (let i = 0; i < count; i++) {
  const template = templates[i % templates.length];
  const scene = document.createElement("section");
  scene.className = "scene " + template.id;
  scene.append(template.content.cloneNode(true));
  for (const el of scene.querySelectorAll("*")) {
    const draw = drawings[el.localName];
    if (draw) el.outerHTML = draw();
  }
  zoom *= ratio;
  const numberEl = scene.querySelector(".number");
  if (numberEl) numberEl.textContent = Math.round(zoom).toLocaleString("en-US") + "×";
  scene.style.setProperty("--ratio", ratio);
  if (i) scene.style.transform = `translate(${x}px, ${y}px) scale(${1 / ratio})`;
  if (i % templates.length != 1) scene.classList.add("outline");
  parent.append(scene);
  if (template.id == "window") {
    // The paws are above the next scene
    const pawsEl = document.createElement("template");
    pawsEl.innerHTML = drawings["svg-paws"]();
    scene.append(pawsEl.content);
  }
  const { dataset } = template;
  [x, y, ratio] = [dataset.x, dataset.y, dataset.ratio].map(Number);
  // Below the things that were added to the scene later
  const placeEl = document.createElement("div");
  scene.insertBefore(placeEl, template.id == "window" ? scene.lastElementChild : null);
  parent = placeEl;
}
/* Covers windows of other sizes */
document.querySelector(".scene").style.scale = Math.max(innerWidth / 1280, innerHeight / 800);

/* Shows how the page gets zoomed, for the animation. Popovers that open while
zoomed keep their size. */
function showCursor(x, y, turn) {
  let el = document.querySelector("#cursor");
  if (!el) {
    el = document.createElement("div");
    el.id = "cursor";
    el.popover = "manual";
    document.body.append(el);
  }
  el.innerHTML = `
    <svg viewBox="0 0 1280 800">
      <g transform="translate(655 712) scale(0.42)" style="filter: drop-shadow(0 6px 14px rgb(5 14 32 / 0.55))">
        ${art.mouse({ turn })}
      </g>
      <path d="M0 0V34L8 26.5L13.5 39L19.5 36.5L14 24.5H25Z" transform="translate(${x} ${y}) scale(1.15)"
        fill="white" stroke="#11131f" stroke-width="2.5" stroke-linejoin="round" />
    </svg>`;
  el.showPopover();
}
function hideCursor() {
  document.querySelector("#cursor").hidePopover();
}
