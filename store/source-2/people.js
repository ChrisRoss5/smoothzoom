/* A drawing of a person who doesn't exist, for the video in the lesson. Returns SVG
markup for a square of 100. */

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
  return { person };
})();
