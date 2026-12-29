/* Drawings of people, for the call, the directory and the lesson. They all return
SVG markup for a square of 100. None of them exist. */

const people = (() => {
  const skins = {
    light: ["#f1c7a5", "#dfa983"],
    rosy: ["#f3bda0", "#e09d7e"],
    tan: ["#d79f72", "#bd8257"],
    brown: ["#a56b45", "#8a5433"],
    dark: ["#6f452e", "#573321"],
  };
  /* What is behind the head, and what is over it */
  const hairs = {
    short: [
      "",
      "M29 45C25 22 36 13 51 13C67 13 75 23 71 45C69 37 66 32 62 29C53 33 41 32 35 29C32 33 30 38 29 45Z",
    ],
    side: [
      "",
      "M29 46C24 24 34 11 52 12C69 12 76 25 71 46C70 38 68 33 65 30C54 30 44 27 40 22C38 29 31 34 29 46Z",
    ],
    bald: ["", ""],
    fringe: ["", "M29 48C26 41 27 34 31 29C30 37 31 42 32 50ZM71 48C74 41 73 34 69 29C70 37 69 42 68 50Z"],
    long: [
      "M26 84C18 60 20 12 50 12C80 12 82 60 74 84Q50 92 26 84Z",
      "M30 48C27 30 36 19 47 18C44 28 36 33 30 48ZM70 48C73 30 64 18 46 18C52 30 65 32 70 48Z",
    ],
    bob: [
      "M25 62C20 34 26 12 50 12C74 12 80 34 75 62Q71 68 66 62H34Q29 68 25 62Z",
      "M30 45C28 27 37 18 50 18C63 18 72 27 70 45C68 37 65 33 61 31H39C35 33 32 37 30 45Z",
    ],
    bun: [
      "M50 1a11 11 0 1 1 0 22a11 11 0 0 1 0-22Z",
      "M29 46C25 24 35 13 50 13C65 13 75 24 71 46C69 34 62 27 50 27C38 27 31 34 29 46Z",
    ],
    curly: [
      "M24 54a11 11 0 0 1-2-18a12 12 0 0 1 9-17a14 14 0 0 1 20-8a14 14 0 0 1 19 8a12 12 0 0 1 8 17a11 11 0 0 1-2 18Z",
      "M30 44C29 36 33 29 39 30C42 25 48 26 51 29C56 25 61 27 63 31C68 31 71 37 70 44C74 28 66 17 50 17C34 17 26 28 30 44Z",
    ],
  };

  function person(options) {
    const { skin, hair, hairColor, shirt, glasses, beard, smile = 3, collar } = options;
    const [light, shade] = skins[skin];
    const [back, front] = hairs[hair];
    return `
      <path d="${back}" fill="${hairColor}" />
      <path d="M6 104C7 84 20 78 38 75H62C80 78 93 84 94 104Z" fill="${shirt}" />
      <path d="M41 58H59V75Q50 86 41 75Z" fill="${shade}" />
      ${collar ? `<path d="M41 72L50 84L59 72L66 76L55 94L50 86L45 94L34 76Z" fill="${collar}" />` : ""}
      <path d="M28 43a4.5 6 0 0 0 1 12ZM72 43a4.5 6 0 0 1-1 12Z" fill="${shade}" />
      <path d="M29 40C29 24 38 17 50 17C62 17 71 24 71 40C71 58 62 70 50 70C38 70 29 58 29 40Z" fill="${light}" />
      ${beard ? `<path d="M29 44C29 62 38 73 50 73C62 73 71 62 71 44C69 52 64 55 58 54Q50 51 42 54C36 55 31 52 29 44Z" fill="${beard}" />` : ""}
      <path d="${front}" fill="${hairColor}" />
      <path d="M37 39Q41 36.5 45 38.5M55 38.5Q59 36.5 63 39" stroke="${hair == "bald" ? shade : hairColor}" stroke-width="1.8" />
      <ellipse cx="41.5" cy="44" rx="1.7" ry="2.2" fill="#2b2224" />
      <ellipse cx="58.5" cy="44" rx="1.7" ry="2.2" fill="#2b2224" />
      <path d="M50 44V51.5Q49 53 47.5 52.5" stroke="${shade}" stroke-width="1.6" />
      <path d="M43.5 ${60 - smile / 3}Q50 ${60 + smile} 56.5 ${60 - smile / 3}" stroke="${beard ? "#f4d9c6" : "#8c4a3c"}" stroke-width="1.8" />
      ${glasses ? `<path d="M34 41H47V46A6.5 5.5 0 0 1 34 46ZM53 41H66V46A6.5 5.5 0 0 1 53 46ZM47 43H53M34 43L29 42M66 43L71 42" stroke="${glasses}" stroke-width="1.7" />` : ""}`;
  }
  const portrait = ({ background, ...options }) => `
    <svg viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M0 0H100V100H0Z" fill="${background}" />
      ${person(options)}
    </svg>`;

  /* The head of compliance on his best day */
  const angler = () => `
    <svg viewBox="0 0 400 400" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M0 0H400V215H0Z" fill="#a9d3ea" />
      <path d="M0 0H400V70Q300 96 210 74T0 88Z" fill="#c3e2f1" />
      <path d="M0 176L34 150L58 166L96 128L136 164L170 144L214 170L262 134L300 160L338 138L400 172V222H0Z" fill="#5e8a76" />
      <path d="M0 196L50 182L120 194L190 184L270 196L340 182L400 194V226H0Z" fill="#3f6b59" />
      <path d="M0 214H400V400H0Z" fill="#4f93ad" />
      <path d="M0 214H400V236H0Z" fill="#6cabc2" />
      <path d="M14 256H92M300 250H384M330 276H400M0 284H54" stroke="#86bfd2" stroke-width="5" />

      <!-- Jacket, with the arms in front -->
      <path d="M58 410C56 300 88 244 160 230H240C312 244 344 300 342 410Z" fill="#6d7440" />
      <path d="M150 232L200 300L250 232L262 240V410H138V240Z" fill="#5b6134" />
      <path d="M160 226L200 288L240 226L226 214H174Z" fill="#c8483a" />
      <path d="M200 300V410" stroke="#474c27" stroke-width="5" />

      <!-- Head -->
      <path d="M166 176H234V232Q200 262 166 232Z" fill="#cd8d68" />
      <path d="M140 130H124a18 22 0 0 0 0 44H140ZM260 130H276a18 22 0 0 1 0 44H260Z" fill="#cd8d68" />
      <path d="M124 116C124 66 156 48 200 48C244 48 276 66 276 116C276 184 244 226 200 226C156 226 124 184 124 116Z" fill="#eeb592" />
      <path d="M124 132C122 200 158 240 200 240C242 240 278 200 276 132C270 164 250 172 232 170Q200 158 168 170C150 172 130 164 124 132Z" fill="#8c5a36" />
      <path d="M166 184Q200 178 234 184Q226 216 200 216Q174 216 166 184Z" fill="#fffaf2" />
      <path d="M166 184Q200 178 234 184" stroke="#6e4326" stroke-width="5" />
      <path d="M200 138V160Q196 166 190 164" stroke="#cd8d68" stroke-width="6" />
      <path d="M132 116H192V130A30 25 0 0 1 132 130ZM208 116H268V130A30 25 0 0 1 208 130Z" fill="#22262b" />
      <path d="M126 119H274" stroke="#22262b" stroke-width="8" />
      <path d="M144 124L158 146M220 124L234 146" stroke="#5d6a78" stroke-width="7" />
      <!-- Hat -->
      <path d="M134 92C134 40 158 22 200 22C242 22 266 40 266 92Z" fill="#d8c79c" />
      <path d="M132 78H268V96H132Z" fill="#8f7c4e" />
      <path d="M92 106C116 84 160 84 200 84C240 84 284 84 308 106C280 112 240 104 200 104C160 104 120 112 92 106Z" fill="#c7b485" />

      <!-- Fish -->
      <path d="M372 300L402 262Q396 302 408 344Z" fill="#7a8a3f" />
      <path d="M250 268Q286 232 322 262L318 280Z" fill="#7a8a3f" />
      <path d="M-6 308C20 268 86 254 176 256C270 258 330 280 378 302C330 332 270 352 176 354C86 354 26 340 -6 308Z" fill="#93a54c" />
      <path d="M-6 308C60 322 300 322 378 302C330 332 270 352 176 354C86 354 26 340 -6 308Z" fill="#dfe0b0" />
      <path d="M108 282h12M140 274h12M172 284h12M206 274h12M238 286h12M270 280h12M156 298h12M124 302h12M222 300h12M190 306h12M256 302h12M300 296h12"
        stroke="#d3dc8c" stroke-width="8" />
      <path d="M78 262Q100 306 76 348" stroke="#6c7a35" stroke-width="6" />
      <path d="M-6 308Q24 306 48 318" stroke="#5c682c" stroke-width="6" />
      <circle cx="46" cy="290" r="11" fill="#f6e07a" />
      <circle cx="45" cy="290" r="6" fill="#1d2016" />
      <path d="M200 352L226 384L246 346Z" fill="#c97f3c" />
      <path d="M92 350L112 378L130 353Z" fill="#c97f3c" />

      <!-- Hands -->
      <path d="M46 410C60 380 84 362 104 352L150 384L132 410Z" fill="#7d854b" />
      <path d="M354 410C342 380 322 362 300 350L254 382L270 410Z" fill="#7d854b" />
      <path d="M96 366C92 344 104 330 118 332L122 324Q130 318 135 326L139 322Q147 318 150 328Q158 324 161 334L160 366Q140 392 96 366Z" fill="#eeb592" />
      <path d="M122 326V344M136 326V344M150 330V346" stroke="#cd8d68" stroke-width="4" />
      <path d="M306 364C310 342 298 328 284 330L280 322Q272 316 267 324L263 320Q255 316 252 326Q244 322 241 332L242 364Q262 390 306 364Z" fill="#eeb592" />
      <path d="M280 324V342M266 324V342M252 328V344" stroke="#cd8d68" stroke-width="4" />
    </svg>`;

  return { person, portrait, angler };
})();
