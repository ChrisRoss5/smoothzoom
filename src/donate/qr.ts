/* Creates QR codes without any library or service, so that nothing leaves the
page. Only what is needed here: bytes, medium error correction (M), which the
guidelines for bank transfers ask for, and versions 1-13 (up to 331 bytes). */

const qr = (() => {
  /* For each version: error correction codewords per block, then the number of
  blocks and their data codewords, which are one longer in the second group */
  const blockTable = [
    [10, 1, 16, 0],
    [16, 1, 28, 0],
    [26, 1, 44, 0],
    [18, 2, 32, 0],
    [24, 2, 43, 0],
    [16, 4, 27, 0],
    [18, 4, 31, 0],
    [22, 2, 38, 2],
    [22, 3, 36, 2],
    [26, 4, 43, 1],
    [30, 1, 50, 4],
    [22, 6, 36, 2],
    [22, 8, 37, 1],
  ];
  /* Centers of the small squares */
  const alignmentTable = [
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
  ];
  const masks: ((x: number, y: number) => boolean)[] = [
    (x, y) => (x + y) % 2 == 0,
    (_x, y) => y % 2 == 0,
    (x) => x % 3 == 0,
    (x, y) => (x + y) % 3 == 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 == 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) == 0,
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 == 0,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 == 0,
  ];

  /* Reed-Solomon error correction, in the field GF(256) */
  function multiply(a: number, b: number) {
    let product = 0;
    for (; b; b >>= 1) {
      if (b & 1) product ^= a;
      a = (a << 1) ^ (a & 128 ? 0x11d : 0);
    }
    return product;
  }
  function getGenerator(degree: number) {
    let generator = [1];
    for (let i = 0, root = 1; i < degree; i++, root = multiply(root, 2)) {
      const next = [...generator, 0];
      generator.forEach((value, j) => (next[j + 1] ^= multiply(value, root)));
      generator = next;
    }
    return generator.slice(1);
  }
  function getCorrection(data: number[], generator: number[]) {
    const remainder = generator.map(() => 0);
    for (const byte of data) {
      const factor = byte ^ remainder.shift()!;
      remainder.push(0);
      generator.forEach((value, i) => (remainder[i] ^= multiply(value, factor)));
    }
    return remainder;
  }

  /* All codewords, in the order in which they are drawn */
  function encode(text: string) {
    const bytes = [...new TextEncoder().encode(text)];
    const getCapacity = ([, count, size, longCount]: number[]) =>
      count * size + longCount * (size + 1);
    // The mode takes 4 bits, and the length 8 of them, or 16 since version 10
    const version =
      1 +
      blockTable.findIndex(
        (row, i) => bytes.length + (i < 9 ? 2 : 3) <= getCapacity(row)
      );
    if (!version) throw new Error("Too long for a QR code");

    const [correctionSize, count, size, longCount] = blockTable[version - 1];
    const capacity = getCapacity(blockTable[version - 1]);
    const toBits = (value: number, length: number) =>
      value.toString(2).padStart(length, "0");
    let bits = "0100" + toBits(bytes.length, version < 10 ? 8 : 16);
    for (const byte of bytes) bits += toBits(byte, 8);
    bits += "0000";
    const data = bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2));
    for (let i = 0; data.length < capacity; i++) data.push(i % 2 ? 17 : 236);

    const generator = getGenerator(correctionSize);
    const blocks: number[][] = [];
    for (let i = 0, start = 0; i < count + longCount; i++) {
      const end = start + size + (i < count ? 0 : 1);
      blocks.push(data.slice(start, end));
      start = end;
    }
    const corrections = blocks.map((block) => getCorrection(block, generator));
    const interleave = (lists: number[][], length: number) =>
      ([] as number[]).concat(
        ...Array.from({ length }, (_, i) => lists.map((list) => list[i]))
      );
    const codewords = [
      ...interleave(blocks, size + 1).filter((value) => value != undefined),
      ...interleave(corrections, correctionSize),
    ];
    return { version, codewords };
  }

  /* Adds the remainder of a division, which protects the format and version */
  function protect(value: number, divisor: number, length: number) {
    let remainder = value << length;
    const size = divisor.toString(2).length;
    while (remainder.toString(2).length >= size)
      remainder ^= divisor << (remainder.toString(2).length - size);
    return (value << length) | remainder;
  }

  /* Rows of modules, true is dark */
  function create(text: string) {
    const { version, codewords } = encode(text);
    const size = 17 + 4 * version;
    const modules = Array.from({ length: size }, () => Array(size).fill(false));
    const isFixed = modules.map((row) => [...row]);
    const set = (x: number, y: number, isDark: boolean) => {
      if (x < 0 || y < 0 || x >= size || y >= size) return;
      modules[y][x] = isDark;
      isFixed[y][x] = true;
    };

    /* Patterns that help to find it. The distance is from the middle. */
    const drawSquare = (centerX: number, centerY: number, radius: number) => {
      for (let y = -radius; y <= radius; y++)
        for (let x = -radius; x <= radius; x++) {
          const distance = Math.max(Math.abs(x), Math.abs(y));
          const isDark = radius == 4 ? distance != 2 && distance != 4 : distance != 1;
          set(centerX + x, centerY + y, isDark);
        }
    };
    for (let i = 0; i < size; i++) {
      set(6, i, i % 2 == 0);
      set(i, 6, i % 2 == 0);
    }
    const last = size - 7;
    const centers = alignmentTable[version - 1];
    for (const x of centers)
      for (const y of centers) {
        const isCorner =
          (x == 6 && y == 6) || (x == 6 && y == last) || (x == last && y == 6);
        if (!isCorner) drawSquare(x, y, 2);
      }
    drawSquare(3, 3, 4);
    drawSquare(size - 4, 3, 4);
    drawSquare(3, size - 4, 4);

    const drawVersion = () => {
      const bits = protect(version, 0x1f25, 12);
      for (let i = 0; i < 18; i++) {
        const isDark = !!((bits >> i) & 1);
        const [near, far] = [Math.floor(i / 3), size - 11 + (i % 3)];
        set(near, far, isDark);
        set(far, near, isDark);
      }
    };
    /* The level M is 00, so only the number of the mask is left */
    const drawFormat = (mask: number) => {
      const bits = protect(mask, 0x537, 10) ^ 0x5412;
      const isDark = (i: number) => !!((bits >> i) & 1);
      for (let i = 0; i < 15; i++) {
        const near = i < 6 ? i : i < 8 ? i + 1 : size - 15 + i;
        set(8, near, isDark(i));
        const x = i < 8 ? size - 1 - i : i == 8 ? 7 : 14 - i;
        set(x, 8, isDark(i));
      }
      set(8, size - 8, true);
    };
    if (version > 6) drawVersion();
    drawFormat(0);

    /* The data goes up and down in columns of two, from the right */
    const isData = isFixed.map((row) => row.map((value) => !value));
    let index = 0;
    for (let right = size - 1, isUp = true; right > 0; right -= 2, isUp = !isUp) {
      if (right == 6) right--;
      for (let i = 0; i < size; i++)
        for (const x of [right, right - 1]) {
          const y = isUp ? size - 1 - i : i;
          if (!isData[y][x]) continue;
          const codeword = codewords[index >> 3] ?? 0;
          modules[y][x] = !!((codeword >> (7 - (index & 7))) & 1);
          index++;
        }
    }

    /* The mask with the fewest patterns that are hard to scan wins */
    const toggleMask = (mask: number) => {
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++)
          if (isData[y][x] && masks[mask](x, y)) modules[y][x] = !modules[y][x];
      drawFormat(mask);
    };
    let best = { mask: 0, penalty: Infinity };
    for (let mask = 0; mask < masks.length; mask++) {
      toggleMask(mask);
      const penalty = getPenalty(modules);
      if (penalty < best.penalty) best = { mask, penalty };
      toggleMask(mask);
    }
    toggleMask(best.mask);
    return modules as boolean[][];
  }
  function getPenalty(modules: boolean[][]) {
    const size = modules.length;
    let penalty = 0;
    const columns = modules.map((_, x) => modules.map((row) => row[x]));
    for (const line of [...modules, ...columns]) {
      const text = line.map(Number).join("");
      for (const run of text.match(/0{5,}|1{5,}/g) || []) penalty += run.length - 2;
      // Looks like the big squares in the corners
      penalty += 40 * (text.match(/(?=10111010000|00001011101)/g) || []).length;
    }
    for (let y = 1; y < size; y++)
      for (let x = 1; x < size; x++) {
        const color = modules[y][x];
        const isBlock =
          color == modules[y - 1][x] &&
          color == modules[y][x - 1] &&
          color == modules[y - 1][x - 1];
        if (isBlock) penalty += 3;
      }
    const darkCounts = modules.map((row) => row.filter(Boolean).length);
    const dark = darkCounts.reduce((sum, count) => sum + count) / size ** 2;
    return penalty + 10 * Math.floor(Math.abs(dark * 100 - 50) / 5);
  }

  /* Draws it into an <svg>, with the empty border that scanners need */
  function draw(svg: Element, text: string) {
    const modules = create(text);
    const size = modules.length + 8;
    let path = "";
    modules.forEach((row, y) =>
      row.forEach((isDark, x) => {
        if (isDark) path += `M${x + 4} ${y + 4}h1v1h-1z`;
      })
    );
    svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
    svg.innerHTML = `<path d="${path}" />`;
  }

  return { create, draw };
})();
