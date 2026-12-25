"use strict";
/* The pictures of the update page. Each of them is hidden in a small part of
the previous one, called the hole, and the last one is the first one again.
0, 0 is the point the page dives into, and the picture is 900 units high. */
const world = (() => {
    const blue = "#21a0ff";
    const ink = "#1f2d3d";
    const ringColor = "#c3d5f0";
    const { PI, sin, cos, hypot, min, max, abs, exp, round } = Math;
    const degree = PI / 180;
    /* Things that the scenes react to, see updated.ts */
    const state = {
        /* The part of a scene that fits in the window */
        area: { left: -1056, top: -450, right: 544, bottom: 450 },
        /* Turns the rings while the page moves */
        turn: 0,
        pointer: undefined,
        /* If the view follows the cursor */
        isFollowing: true,
        showOutline: true,
        outlineColor: "#ff0000",
        customBackground: false,
        backgroundColor: "#000000",
        /* How much each step of the wheel zooms in */
        strength: 1,
    };
    function fill({ ctx, area }, color) {
        const { left, top, right, bottom } = area;
        ctx.fillStyle = color;
        ctx.fillRect(left, top, right - left, bottom - top);
    }
    function roundRect(ctx, x, y, width, height, radius) {
        ctx.beginPath();
        ctx.roundRect(x, y, width, height, radius);
    }
    function circle(ctx, x, y, radius) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, 2 * PI);
    }
    /* Rows of 0-255 colors and how opaque they are */
    function fade(gradient, rgb, stops) {
        for (const [position, alpha] of stops)
            gradient.addColorStop(position, `rgba(${rgb}, ${alpha})`);
        return gradient;
    }
    function fillLeft({ ctx, area }, end) {
        ctx.fillRect(area.left, area.top, end - area.left, area.bottom - area.top);
    }
    /* The links and buttons around the page are on top of the scene */
    function fadeEdges({ ctx, area }, rgb) {
        const { top, right, bottom } = state.area;
        const width = area.right - area.left;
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
    }
    function write(ctx, text, x, y, font, color) {
        ctx.font = font;
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
    }
    function smooth(value, from = 0, to = 1) {
        const x = max(0, min((value - from) / (to - from), 1));
        return x * x * (3 - 2 * x);
    }
    /* Always returns the same numbers, so the pictures don't change */
    function random(seed) {
        const value = sin(seed * 127.1 + 311.7) * 43758.5453;
        return value - Math.floor(value);
    }
    /* If a ring around 0, 0 crosses the visible part. Big ones would otherwise
    slow down the whole page. */
    function isRingVisible({ area }, radius, width) {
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
    function drawArcs(ctx, angles, length, radius, width, turn) {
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
    function drawRings(view, radius, color, { turn = state.turn, alpha = 1, locked = 0 } = {}) {
        if (!isRingVisible(view, radius, 0))
            return;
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
    function drawTicks(view, radius, color, turn = 0) {
        if (!isRingVisible(view, radius, 14))
            return;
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
    function roundHole(radius, x = 0, y = 0) {
        return {
            hole() {
                const { left, top, right, bottom } = state.area;
                const farthest = hypot(max(-left, right), max(-top, bottom));
                return { x, y, ratio: farthest / radius };
            },
            cut(ctx) {
                circle(ctx, x, y, radius);
                ctx.clip();
            },
        };
    }
    function getRectRatio(width, height) {
        const { left, top, right, bottom } = state.area;
        return max(max(-left, right) / width, max(-top, bottom) / height) * 2;
    }
    /* 0. A dot at the end of a sentence */
    const dot = Object.assign(Object.assign({ cover: () => blue }, roundHole(8)), { draw(view) {
            const { ctx } = view;
            fill(view, "white");
            const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 480);
            glow.addColorStop(0, "rgba(33, 160, 255, 0.16)");
            glow.addColorStop(1, "rgba(33, 160, 255, 0)");
            ctx.fillStyle = glow;
            ctx.fillRect(-480, -480, 960, 960);
            drawRings(view, 300, ringColor);
            drawTicks(view, 262, "#a9c3ea", state.turn * 0.3);
            drawRings(view, 74, ringColor, { turn: -state.turn * 1.4 });
            drawRings(view, 18.5, "#9cc4f3", { turn: state.turn * 2 });
            ctx.fillStyle = blue;
            circle(ctx, 0, 0, 8);
            ctx.fill();
        } });
    /* 1. A zoomed page that scrolls */
    const article = {
        /* Of the picture with the next scene */
        pictureY: 1130,
        pictureWidth: 300,
        pictureHeight: 200,
        lines: [
            [250, "A wheel is a round thing that turns."],
            [298, "People have used it for thousands of"],
            [346, "years, mostly to move things that are"],
            [394, "too heavy to carry."],
            [780, "Later it found its way onto the mouse,"],
            [828, "where it moves pages."],
            [906, "It now keeps doing that while you are"],
            [954, "zoomed in."],
        ],
    };
    const frame = { left: -320, top: -262, width: 640, height: 524, bar: 44 };
    const scroll = {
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
            gradient.addColorStop(0, "#0a6fc9");
            gradient.addColorStop(1, blue);
            fill(view, gradient);
            if (zoom < 0.02)
                return;
            if (zoom < 4)
                drawRings(view, 470, "white", { alpha: 0.16, turn: state.turn * 0.7 });
            const corners = [12, 12, 0, 0];
            ctx.fillStyle = "rgba(6, 60, 115, 0.18)";
            roundRect(ctx, left + 10, top + 14, width, height, corners);
            ctx.fill();
            ctx.save();
            ctx.beginPath();
            ctx.rect(left, top + bar, width, height - bar);
            ctx.clip();
            ctx.fillStyle = "white";
            ctx.fillRect(left, top, width, height);
            drawArticle(ctx, progress, zoom);
            ctx.restore();
            ctx.fillStyle = "#e6edf8";
            roundRect(ctx, left, top, width, bar, corners);
            ctx.fill();
            ctx.fillStyle = "#b9c9e2";
            for (const i of [0, 1, 2]) {
                circle(ctx, left + 24 + i * 20, top + bar / 2, 5.5);
                ctx.fill();
            }
            ctx.fillStyle = "white";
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
    function drawArticle(ctx, progress, zoom) {
        const { pictureY, pictureWidth, pictureHeight, lines } = article;
        ctx.save();
        ctx.translate(0, pictureY * (1 - progress) - pictureY);
        const left = -276;
        // Only in view at the start
        if (progress < 0.9 && zoom > 0.1) {
            write(ctx, "Wheel", left - 6, 40, "600 150px Georgia, serif", ink);
            write(ctx, "From the encyclopedia of round things", left, 104, "italic 25px Georgia, serif", "#8593a6");
            ctx.fillStyle = "#d5dfee";
            ctx.fillRect(left, 150, 620, 2);
        }
        ctx.fillStyle = "#b4bfce";
        for (const [y, text] of lines)
            // Too small to read, and text is slow while its size changes
            if (zoom < 0.3)
                ctx.fillRect(left, y - 17, text.length * 15, 12);
            else
                write(ctx, text, left, y, "31px Georgia, serif", "#42526a");
        drawWoodenWheel(ctx, 0, 580, 125, progress * 7);
        ctx.fillStyle = "#e6edf8";
        ctx.fillRect(-pictureWidth / 2 - 10, pictureY - pictureHeight / 2 - 10, pictureWidth + 20, pictureHeight + 20);
        write(ctx, "Fig. 2. There is more in this picture.", -pictureWidth / 2 - 10, pictureY + pictureHeight / 2 + 44, "italic 21px Georgia, serif", "#8593a6");
        ctx.restore();
    }
    function drawWoodenWheel(ctx, x, y, radius, turn) {
        ctx.save();
        ctx.translate(x, y);
        ctx.strokeStyle = "#c3d5f0";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-276, radius + 9);
        ctx.lineTo(330, radius + 9);
        ctx.stroke();
        ctx.rotate(turn);
        ctx.strokeStyle = "#7f9cc9";
        ctx.lineWidth = 16;
        circle(ctx, 0, 0, radius);
        ctx.stroke();
        ctx.strokeStyle = "#a9c0e3";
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
        ctx.fillStyle = "white";
        circle(ctx, 0, 0, 9);
        ctx.fill();
        ctx.restore();
    }
    function drawMouse(ctx, x, y, scrolled) {
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = "white";
        roundRect(ctx, -43, -76, 86, 152, 43);
        ctx.fill();
        ctx.strokeStyle = "#c3dcf6";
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
    /* 2. A magnifier for picking colors */
    const pixel = 38;
    const colors = {
        cover: () => "white",
        hole: () => ({ x: 0, y: 0, ratio: getRectRatio(pixel, pixel) }),
        cut(ctx) {
            ctx.beginPath();
            ctx.rect(-pixel / 2, -pixel / 2, pixel, pixel);
            ctx.clip();
        },
        draw(view) {
            const { ctx, zoom, area } = view;
            fill(view, "white");
            if (zoom < 4) {
                // Starts at the top, where the hue is 0
                const hues = ctx.createConicGradient(-PI / 2, 0, 0);
                for (let i = 0; i <= 12; i++)
                    hues.addColorStop(i / 12, `hsl(${i * 30}, 100%, 55%)`);
                ctx.strokeStyle = hues;
                ctx.lineWidth = 30;
                circle(ctx, 0, 0, 300);
                ctx.stroke();
                drawRings(view, 293, hues, { alpha: 0.75, turn: state.turn * 0.5 });
                const angle = getHue(state.outlineColor) * degree - PI / 2;
                ctx.fillStyle = state.outlineColor;
                ctx.strokeStyle = "white";
                ctx.lineWidth = 7;
                circle(ctx, 300 * cos(angle), 300 * sin(angle), 24);
                ctx.fill();
                ctx.stroke();
                ctx.strokeStyle = "rgba(31, 45, 61, 0.35)";
                ctx.lineWidth = 1.5;
                circle(ctx, 300 * cos(angle), 300 * sin(angle), 28);
                ctx.stroke();
            }
            ctx.save();
            circle(ctx, 0, 0, 268);
            ctx.clip();
            const gap = 1.5;
            for (let row = -7; row <= 7; row++)
                for (let column = -7; column <= 7; column++) {
                    const [x, y] = [column * pixel, row * pixel];
                    if (x > area.right + pixel || x < area.left - pixel)
                        continue;
                    if (y > area.bottom + pixel || y < area.top - pixel)
                        continue;
                    ctx.fillStyle = getPixelColor(column, row);
                    const start = -pixel / 2 + gap / 2;
                    ctx.fillRect(x + start, y + start, pixel - gap, pixel - gap);
                }
            ctx.restore();
            ctx.lineWidth = 3;
            ctx.strokeStyle = "white";
            ctx.strokeRect(-pixel / 2 - 1.5, -pixel / 2 - 1.5, pixel + 3, pixel + 3);
            ctx.strokeStyle = ink;
            ctx.strokeRect(-pixel / 2 - 4.5, -pixel / 2 - 4.5, pixel + 9, pixel + 9);
        },
    };
    /* The corner of a page that is zoomed out */
    function getPixelColor(column, row) {
        const { customBackground, backgroundColor } = state;
        const { showOutline, outlineColor } = state;
        if (column < 0 || row < 0)
            return customBackground ? backgroundColor : "#edf3fb";
        if (!column || !row)
            return showOutline ? outlineColor : "#f7f9fd";
        // Text on the page
        const isLine = row % 3 == 2 && column > 1;
        if (!isLine)
            return "white";
        const shades = ["#5d6f88", "#9fb0c8", "#c9d5e6", "#7d90ac", "#e3eaf4"];
        return shades[Math.floor(random(column * 7 + row * 31) * 5)];
    }
    function getHue(color) {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
        const highest = max(r, g, b);
        const range = highest - min(r, g, b);
        if (!range)
            return 0;
        if (highest == r)
            return (60 * ((g - b) / range) + 360) % 360;
        if (highest == g)
            return 60 * ((b - r) / range) + 120;
        return 60 * ((r - g) / range) + 240;
    }
    /* The color of the ring at a point, or undefined if it's somewhere else */
    function getRingColor({ x, y }, isDragging = false) {
        if (!isDragging && abs(hypot(x, y) - 312) > 44)
            return;
        const hue = (Math.atan2(y, x) / degree + 450) % 360;
        // The same as hsl(hue, 100%, 50%)
        const channels = [0, 8, 4].map((n) => {
            const k = (n + hue / 30) % 12;
            return round(255 * (0.5 - 0.5 * max(-1, min(k - 3, 9 - k, 1))));
        });
        return "#" + channels.map((n) => n.toString(16).padStart(2, "0")).join("");
    }
    const mainNeedle = { x: 0, y: 0, angle: -0.9, size: 1 };
    const needles = [];
    for (let row = -6; row <= 6; row++)
        for (let column = -14; column <= 8; column++) {
            const x = column * 92 + (row % 2 ? 46 : 0);
            const y = row * 84;
            if (hypot(x, y) < 330)
                continue;
            needles.push({ x, y, angle: -0.9, size: 1 });
        }
    let frost = 0;
    const follow = Object.assign(Object.assign({ cover: () => state.outlineColor }, roundHole(9)), { draw(view) {
            const { ctx, zoom, area } = view;
            fill(view, "#eef5fe");
            if (zoom < 6) {
                const front = mixColors([33, 160, 255], [150, 180, 205], frost);
                for (const [color, side] of [
                    [front, 1],
                    ["#c4d4ea", -1],
                ]) {
                    ctx.fillStyle = color;
                    for (const { x, y, angle } of needles) {
                        if (x < area.left - 40 || x > area.right + 40)
                            continue;
                        if (y < area.top - 40 || y > area.bottom + 40)
                            continue;
                        const [dx, dy] = [cos(angle), sin(angle)];
                        ctx.beginPath();
                        ctx.moveTo(x + dy * 4.5, y - dx * 4.5);
                        ctx.lineTo(x + dx * 27 * side, y + dy * 27 * side);
                        ctx.lineTo(x - dy * 4.5, y + dx * 4.5);
                        ctx.fill();
                    }
                }
                // The caption is on top of them
                const { left } = state.area;
                const color = "238, 245, 254";
                ctx.fillStyle = fade(ctx.createLinearGradient(left, 0, -260, 0), color, [
                    [0, 0.94],
                    [0.75, 0.88],
                    [1, 0],
                ]);
                fillLeft(view, -260);
                fadeEdges(view, color);
                ctx.fillStyle = "white";
                circle(ctx, 0, 0, 240);
                ctx.fill();
                const ring = mixColors([176, 203, 240], [122, 160, 196], frost);
                drawRings(view, 240, ring, {
                    alpha: 1.2,
                    locked: frost,
                    turn: state.turn * 0.4,
                });
                drawTicks(view, 222, ring);
            }
            drawMainNeedle(ctx);
        } });
    function drawMainNeedle(ctx) {
        const facets = [
            { tip: 188, side: 1, from: [33, 160, 255], to: [139, 172, 200] },
            { tip: 188, side: -1, from: [12, 124, 214], to: [106, 141, 172] },
            { tip: -150, side: 1, from: [205, 219, 240], to: [218, 229, 240] },
            { tip: -150, side: -1, from: [178, 197, 225], to: [195, 210, 226] },
        ];
        ctx.save();
        ctx.rotate(mainNeedle.angle);
        for (const { tip, side, from, to } of facets) {
            ctx.fillStyle = mixColors(from, to, frost);
            ctx.beginPath();
            ctx.moveTo(tip, 0);
            ctx.lineTo(0, 25 * side);
            ctx.lineTo(0, 0);
            ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = "white";
        circle(ctx, 0, 0, 14);
        ctx.fill();
    }
    function mixColors(from, to, amount) {
        const mixed = from.map((value, i) => round(value + (to[i] - value) * amount));
        return `rgb(${mixed.join()})`;
    }
    /* Returns if something is still moving */
    function moveNeedles(seconds) {
        const target = state.isFollowing ? 0 : 1;
        const isInstant = !isFinite(seconds);
        const step = isInstant ? 1 : seconds * 4;
        const isFreezing = frost != target;
        frost = target ? min(1, frost + step) : max(0, frost - step);
        if (!state.isFollowing || !state.pointer)
            return isFreezing;
        const { x, y } = state.pointer;
        let isMoving = isFreezing;
        for (const needle of [mainNeedle, ...needles]) {
            const wanted = Math.atan2(y - needle.y, x - needle.x);
            const turn = wanted - needle.angle;
            const shortest = Math.atan2(sin(turn), cos(turn));
            // The ones further from the cursor are slower, which looks like a wave
            const distance = hypot(x - needle.x, y - needle.y);
            const speed = 16 / (1 + distance / 450);
            needle.angle += shortest * (1 - exp(-seconds * speed));
            if (abs(shortest) > 0.002)
                isMoving = !isInstant;
        }
        return isMoving;
    }
    /* 4. A fullscreen video, with a house in the distance */
    const stars = Array.from({ length: 150 }, (_, i) => ({
        x: -1300 + random(i) * 2100,
        y: -640 + random(i + 500) * 640,
        size: 0.7 + random(i + 900) ** 3 * 2.2,
    }));
    function getHills(y, height, seed, step) {
        const path = new Path2D();
        path.moveTo(-3000, 1500);
        path.lineTo(-3000, y);
        for (let i = 0, x = -3000; x < 3000; i++, x += step) {
            const size = random(seed + i);
            const peak = height * (i % 2 ? 0.35 + 0.65 * size : 0.15 * size);
            path.lineTo(x + step * 0.3 * random(seed - i), y - peak);
        }
        path.lineTo(3000, 1500);
        path.closePath();
        return path;
    }
    const mountains = [
        { path: getHills(90, 330, 21, 170), color: "#22456f" },
        { path: getHills(120, 210, 5, 120), color: "#183657" },
    ];
    const snow = new Path2D("M-3000 1500V120C-1500 160 -1100 60 -700 92S-250 60 -60 40 160 34 330 70 900 130 1300 90L3000 110V1500Z");
    const nearSnow = new Path2D("M-3000 1500V330C-1300 300 -900 230 -520 262S60 330 330 268 1000 190 1500 250L3000 260V1500Z");
    const trees = Array.from({ length: 34 }, (_, i) => {
        const x = -1250 + i * 60 + random(i + 40) * 44;
        return { x, y: 84 + random(i + 70) * 40, size: 0.7 + random(i + 10) * 0.9 };
    }).filter(({ x }) => x < -110 || x > 120);
    const glow = [
        [0, 0.6],
        [0.2, 0.3],
        [0.5, 0.08],
        [1, 0],
    ];
    const video = {
        cover: () => "#0d1f3a",
        hole: () => ({ x: 0, y: 0, ratio: getRectRatio(9, 11) }),
        cut(ctx) {
            ctx.beginPath();
            ctx.rect(-4.5, -5.5, 9, 11);
            ctx.clip();
        },
        draw(view) {
            const { ctx, zoom, area } = view;
            const sky = ctx.createLinearGradient(0, -450, 0, 160);
            sky.addColorStop(0, "#0a1730");
            sky.addColorStop(0.6, "#1b3a66");
            sky.addColorStop(1, "#4a78a8");
            fill(view, sky);
            if (zoom < 12) {
                ctx.fillStyle = "white";
                for (const { x, y, size } of stars)
                    ctx.fillRect(x, y, size, size);
                const moon = ctx.createRadialGradient(330, -270, 40, 330, -270, 420);
                ctx.fillStyle = fade(moon, "190, 215, 250", glow);
                ctx.fillRect(-90, -690, 840, 840);
                ctx.fillStyle = "#f3f8ff";
                circle(ctx, 330, -270, 52);
                ctx.fill();
                ctx.fillStyle = "#dbe7f7";
                for (const [x, y, radius] of [
                    [312, -284, 11],
                    [346, -252, 15],
                    [340, -296, 6],
                ]) {
                    circle(ctx, x, y, radius);
                    ctx.fill();
                }
                for (const { path, color } of mountains) {
                    ctx.fillStyle = color;
                    ctx.fill(path);
                }
            }
            const ground = ctx.createLinearGradient(0, 30, 0, 330);
            ground.addColorStop(0, "#8fb0d6");
            ground.addColorStop(1, "#45709f");
            ctx.fillStyle = ground;
            ctx.fill(snow);
            if (zoom < 12) {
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
                ctx.fillStyle = "#c3d7ee";
                ctx.fill(nearSnow);
                // The caption is on top of this
                const { left } = state.area;
                const shade = ctx.createLinearGradient(left, 0, -200, 0);
                ctx.fillStyle = fade(shade, "10, 26, 54", [
                    [0, 0.75],
                    [0.5, 0.6],
                    [1, 0],
                ]);
                fillLeft(view, -200);
            }
            drawHouse(ctx, zoom);
            const alpha = min(smooth(zoom, 0.7, 1), smooth(3 - zoom, 0, 1.6));
            drawVideoControls(ctx, area, alpha);
        },
    };
    function drawHouse(ctx, zoom) {
        // Light on the snow
        ctx.save();
        ctx.translate(0, 58);
        ctx.scale(1, 0.32);
        const light = ctx.createRadialGradient(0, 0, 10, 0, 0, 230);
        ctx.fillStyle = fade(light, "255, 214, 130", glow);
        ctx.fillRect(-230, -230, 460, 460);
        ctx.restore();
        ctx.fillStyle = "#3a2c33";
        ctx.fillRect(26, -72, 13, 34);
        ctx.fillStyle = "#e4eefa";
        ctx.fillRect(24, -76, 17, 6);
        ctx.fillStyle = "#4b3a42";
        ctx.fillRect(-52, -30, 112, 76);
        ctx.fillStyle = "#5a4750";
        for (let y = -30; y < 46; y += 8)
            ctx.fillRect(-52, y, 112, 1);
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
        // The window has four panes, and the next scene is behind this one
        ctx.fillStyle = "#2b2025";
        ctx.fillRect(-19, -20, 26, 28);
        ctx.fillStyle = "#ffdf9c";
        ctx.fillRect(-16.5, -17.5, 9, 9);
        ctx.fillRect(-4.5, -17.5, 9, 9);
        ctx.fillRect(-16.5, -5.5, 9, 11);
        ctx.fillStyle = "#e4eefa";
        ctx.fillRect(-21, 7, 30, 2.6);
        if (zoom < 12) {
            ctx.fillStyle = "#cfe0f3";
            ctx.beginPath();
            ctx.ellipse(4, 48, 96, 9, 0, 0, 2 * PI);
            ctx.fill();
        }
    }
    function drawVideoControls(ctx, area, alpha) {
        const { left, right, bottom } = state.area;
        if (!alpha || area.bottom < bottom - 120)
            return;
        ctx.save();
        ctx.globalAlpha = alpha;
        const shade = ctx.createLinearGradient(0, bottom - 130, 0, bottom);
        shade.addColorStop(0, "rgba(8, 20, 40, 0)");
        shade.addColorStop(1, "rgba(8, 20, 40, 0.75)");
        ctx.fillStyle = shade;
        ctx.fillRect(left, bottom - 130, right - left, 130);
        const [start, end, y] = [left + 90, right - 90, bottom - 58];
        ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
        ctx.fillRect(start, y, end - start, 4);
        ctx.fillStyle = blue;
        ctx.fillRect(start, y, (end - start) * 0.65, 4);
        circle(ctx, start + (end - start) * 0.65, y + 2, 8);
        ctx.fill();
        ctx.fillStyle = "white";
        ctx.fillRect(start, y + 20, 5, 18);
        ctx.fillRect(start + 10, y + 20, 5, 18);
        ctx.restore();
    }
    /* 5. A laptop in that house, with a dialog on a page */
    const laptop = { left: -331, top: -190, width: 662, height: 430 };
    const dialog = {
        cover: () => "#ffdf9c",
        hole(progress) {
            return roundHole(10 * getDialogSize(progress)).hole();
        },
        cut(ctx, progress) {
            roundHole(10 * getDialogSize(progress)).cut(ctx);
        },
        draw(view) {
            const { ctx, zoom, progress } = view;
            const wall = ctx.createRadialGradient(440, -190, 40, 200, 0, 1300);
            wall.addColorStop(0, "#fffbf0");
            wall.addColorStop(0.45, "#ffeecb");
            wall.addColorStop(1, "#fbd490");
            fill(view, wall);
            if (zoom < 0.02)
                return;
            if (zoom < 6)
                drawDesk(view);
            const { left, top, width, height } = laptop;
            ctx.save();
            ctx.beginPath();
            ctx.rect(left, top, width, height);
            ctx.clip();
            ctx.save();
            // Both of them grow together
            const size = getDialogSize(progress);
            ctx.scale(size, size);
            if (zoom < 8)
                drawPageBehind(ctx);
            drawDialog(ctx);
            ctx.restore();
            if (state.showOutline) {
                ctx.globalAlpha = smooth(progress, 0, 0.1);
                ctx.strokeStyle = state.outlineColor;
                ctx.lineWidth = 6; // Half of it is outside
                ctx.strokeRect(left, top, width, height);
            }
            ctx.restore();
        },
    };
    function getDialogSize(progress) {
        return 0.6 + 0.32 * smooth(progress);
    }
    function drawDesk({ ctx, area }) {
        const { left, right, bottom } = area;
        const deskY = 274;
        const wood = ctx.createLinearGradient(0, deskY, 0, 450);
        wood.addColorStop(0, "#c98d55");
        wood.addColorStop(1, "#a86b38");
        ctx.fillStyle = wood;
        ctx.fillRect(left, deskY, right - left, bottom - deskY);
        ctx.fillStyle = "#dda46c";
        ctx.fillRect(left, deskY, right - left, 7);
        // Lamp
        ctx.fillStyle = "#1f6fb8";
        roundRect(ctx, 408, deskY - 14, 92, 16, 8);
        ctx.fill();
        ctx.strokeStyle = "#1f6fb8";
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(454, deskY - 8);
        ctx.lineTo(486, 40);
        ctx.lineTo(432, -150);
        ctx.stroke();
        ctx.fillStyle = "#fff3c9";
        circle(ctx, 412, -150, 22);
        ctx.fill();
        ctx.fillStyle = blue;
        ctx.beginPath();
        ctx.moveTo(360, -142);
        ctx.lineTo(398, -216);
        ctx.lineTo(438, -216);
        ctx.lineTo(476, -142);
        ctx.fill();
        // Laptop
        const { left: x, top: y, width, height } = laptop;
        ctx.fillStyle = "rgba(90, 50, 15, 0.25)";
        ctx.fillRect(x - 60, deskY, width + 120, 12);
        ctx.fillStyle = "#26303f";
        roundRect(ctx, x - 14, y - 16, width + 28, height + 34, 18);
        ctx.fill();
        ctx.fillStyle = "#dfe6ef";
        roundRect(ctx, x - 66, y + height + 16, width + 132, 20, [2, 2, 14, 14]);
        ctx.fill();
        ctx.fillStyle = "#b4c0cf";
        roundRect(ctx, -56, y + height + 16, 112, 8, [0, 0, 7, 7]);
        ctx.fill();
    }
    /* 0, 0 is the dot of the letter i */
    function drawPageBehind(ctx) {
        ctx.fillStyle = "white";
        ctx.fillRect(-560, -330, 1120, 750);
        ctx.fillStyle = "#e2ebf7";
        ctx.fillRect(-560, -330, 1120, 74);
        ctx.fillStyle = "#c5d6ee";
        for (const [x, y, width, height] of [
            [-520, -305, 150, 24],
            [230, -302, 80, 18],
            [330, -302, 80, 18],
            [430, -302, 80, 18],
            [-520, -210, 420, 44],
            [-520, -140, 1030, 14],
            [-520, -110, 940, 14],
        ])
            ctx.fillRect(x, y, width, height);
        const pictures = ["#8ccbff", "#ffc36b", "#8fd9b4"];
        pictures.forEach((color, i) => {
            ctx.fillStyle = color;
            roundRect(ctx, -520 + i * 354, -56, 322, 250, 10);
            ctx.fill();
            ctx.fillStyle = "#dbe5f3";
            ctx.fillRect(-520 + i * 354, 216, 322, 14);
            ctx.fillRect(-520 + i * 354, 246, 240, 14);
        });
        // The page behind an open dialog is darker
        ctx.fillStyle = "rgba(20, 40, 70, 0.42)";
        ctx.fillRect(-560, -330, 1120, 750);
    }
    function drawDialog(ctx) {
        ctx.fillStyle = "rgba(10, 25, 50, 0.28)";
        roundRect(ctx, -222, -84, 440, 310, 14);
        ctx.fill();
        ctx.fillStyle = "white";
        roundRect(ctx, -230, -96, 440, 310, 14);
        ctx.fill();
        // "Hi", because the next scene is inside the dot of the i
        ctx.fillStyle = ink;
        ctx.fillRect(-88, -10, 16, 108);
        ctx.fillRect(-36, -10, 16, 108);
        ctx.fillRect(-74, 36, 40, 15);
        ctx.fillRect(-8, 22, 16, 76);
        ctx.fillStyle = blue;
        circle(ctx, 0, 0, 10);
        ctx.fill();
        ctx.fillStyle = "#e4ebf5";
        ctx.fillRect(-190, 120, 360, 9);
        roundRect(ctx, -80, 156, 116, 38, 8);
        ctx.fill();
        ctx.fillStyle = blue;
        roundRect(ctx, 54, 156, 116, 38, 8);
        ctx.fill();
    }
    /* 6. Many different sites */
    const site = { width: 132, height: 92, gapX: 164, gapY: 122 };
    const hues = ["#ff7a59", "#2fb67c", "#7b61ff", "#f2b632", "#0d74cf", "#e8508a"];
    /* Of the sites that were turned off by clicking on them */
    const disabledSites = new Set();
    let bulge = { x: 0, y: 0, strength: 0 };
    const sites = {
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
            gradient.addColorStop(0, "#0a6fc9");
            gradient.addColorStop(1, blue);
            fill(view, gradient);
            if (zoom < 0.02)
                return;
            const placed = [];
            for (let row = -5; row <= 5; row++)
                for (let column = -9; column <= 6; column++) {
                    const { x, y, size } = placeSite(column, row);
                    const [width, height] = [site.width * size, site.height * size];
                    if (x + width / 2 < area.left || x - width / 2 > area.right)
                        continue;
                    if (y + height / 2 < area.top || y - height / 2 > area.bottom)
                        continue;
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
            if (zoom < 6)
                fadeEdges(view, "24, 135, 224");
        },
    };
    const avatar = roundHole(9);
    /* The sites near the cursor are bigger and push the others away */
    function placeSite(column, row) {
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
    function getSiteAt(point) {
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
    function moveBulge(seconds, isActive) {
        const { pointer } = state;
        if (!pointer)
            return false;
        if (!bulge.strength)
            Object.assign(bulge, pointer);
        const amount = 1 - exp(-seconds * 11);
        const left = {
            x: pointer.x - bulge.x,
            y: pointer.y - bulge.y,
            strength: (isActive ? 1 : 0) - bulge.strength,
        };
        bulge.x += left.x * amount;
        bulge.y += left.y * amount;
        bulge.strength += left.strength * amount;
        if (abs(left.strength) < 0.004)
            bulge.strength = isActive ? 1 : 0;
        return hypot(left.x, left.y) > 0.3 || abs(left.strength) > 0.004;
    }
    function drawSite(ctx, column, row, progress) {
        const { width, height } = site;
        const isDisabled = disabledSites.has(column + " " + row);
        const isMain = !column && !row;
        const seed = column * 13 + row * 57;
        const kind = isMain ? 0 : Math.floor(random(seed) * 6);
        const color = hues[Math.floor(random(seed + 9) * 6)];
        const scrolled = progress * 40;
        ctx.fillStyle = isDisabled ? "#8fb6dc" : "white";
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
            ctx.fillStyle = "#e4edf9";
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
        const drawBlock = (x, y, w, h) => {
            const start = max(y, top);
            if (y + h > top && y < bottom)
                ctx.fillRect(x, start, w, min(y + h, bottom) - start);
        };
        const isRtl = kind == 1;
        const isSidebar = kind == 2;
        const lineStart = isSidebar ? 46 : 8;
        ctx.fillStyle = "#d9e4f2";
        for (let i = 0; i < 9; i++) {
            const longest = width - 8 - lineStart;
            const length = longest * (0.55 + 0.45 * random(seed + i));
            const x = isRtl ? width - lineStart - length : lineStart;
            drawBlock(x - width / 2, top + 18 + i * 13 - scrolled, length, 5);
        }
        ctx.fillStyle = color;
        if (isSidebar)
            drawBlock(-width / 2 + 8, top + 14, 28, 60);
        if (kind == 3) {
            // An embedded frame
            const y = -8 - scrolled * 0.6;
            drawBlock(-46, y, 92, 44);
            ctx.fillStyle = "white";
            drawBlock(-43, y + 3, 86, 38);
            ctx.fillStyle = color;
        }
        if (kind == 4)
            drawBlock(-width / 2 + 8, -22 - scrolled, width - 16, 34);
        // The header stays in place
        roundRect(ctx, -width / 2, -height / 2, width, 14, [7, 7, 0, 0]);
        ctx.fill();
    }
    /* 7. Every step of the wheel, as a ring */
    const steps = Object.assign(Object.assign({ cover: () => "white" }, roundHole(8)), { draw(view) {
            const { ctx, zoom } = view;
            fill(view, "white");
            if (zoom < 0.02)
                return;
            drawSteps(view, 0.05, "#bcdcf9", 1.4);
            drawSteps(view, state.strength, blue, 4);
            drawRings(view, 330, ringColor, { alpha: 0.9, turn: state.turn * 0.4 });
            ctx.fillStyle = "white";
            circle(ctx, 0, 0, 30);
            ctx.fill();
            ctx.fillStyle = blue;
            circle(ctx, 0, 0, 14);
            ctx.fill();
        } });
    /* Each ring shows how much of the page is left in view after another step */
    function drawSteps(view, strength, color, width) {
        const { ctx } = view;
        ctx.strokeStyle = color;
        let previous = 314;
        for (let i = 1; i < 200; i++) {
            const radius = 314 / (1 + i * strength);
            if (radius < 34)
                break;
            // Thinner where they get closer together
            ctx.lineWidth = max(0.8, min(width, (previous - radius) * 0.36));
            previous = radius;
            if (!isRingVisible(view, radius, width))
                continue;
            circle(ctx, 0, 0, radius);
            ctx.stroke();
        }
    }
    /* The last one is the first one again */
    const scenes = [dot, scroll, colors, follow, video, dialog, sites, steps];
    return {
        state,
        scenes,
        smooth,
        getRingColor,
        getSiteAt,
        toggleSite(key) {
            if (!disabledSites.delete(key))
                disabledSites.add(key);
        },
        moveNeedles,
        moveBulge,
    };
})();
