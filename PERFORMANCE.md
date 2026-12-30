# What makes the zoom fast

Everything that made SmoothZoom faster or slower since version 1.2 (June 2023), why, and what
can be learned from it. 2.0 won on some pages and lost on others, because it did much more.
2.1 is the big step: on all pages in the results, the zoom starts sooner than in both. Most
parts end with a rule that also applies to other projects. The code is in
`src/inject/content-script.ts` unless another file is named.

## Table of Contents

- [The basics](#the-basics)
  - [What the browser does for a frame](#what-the-browser-does-for-a-frame)
  - [Two different problems](#two-different-problems)
- [Starting the zoom](#starting-the-zoom)
  - [1. Finding fixed elements](#1-finding-fixed-elements-20-and-21)
  - [2. Layout thrashing](#2-layout-thrashing-20-and-21)
  - [3. The empty first frame](#3-the-empty-first-frame-21)
- [While it moves](#while-it-moves)
  - [4. Mouse moves cut off the zoom step](#4-mouse-moves-cut-off-the-zoom-step-21)
  - [5. Changing `style` can check the whole page](#5-changing-style-can-check-the-whole-page-20-and-21)
  - [6. Inherited CSS variables](#6-inherited-css-variables-20)
- [Drawing](#drawing)
  - [7. Complex SVG paths](#7-complex-svg-paths-20)
  - [8. Why the graphics chip doesn't do all of it](#8-why-the-graphics-chip-doesnt-do-all-of-it)
  - [9. Zooming a screenshot](#9-zooming-a-screenshot-21)
- [The popup](#the-popup)
  - [10. One file instead of many](#10-one-file-instead-of-many-20)
- [What made it slower](#what-made-it-slower)
  - [11. The price of 2.0](#11-the-price-of-20)
- [How to measure](#how-to-measure)
- [Results](#results)
- [What's still possible](#whats-still-possible)

Unless noted, all times are medians from the developer's laptop (Core Ultra 7 165U, Intel
graphics) in headless Chrome. They come from different days and tests, so only compare
numbers within one table or sentence.

## The basics

### What the browser does for a frame

At 60 Hz there are 16.7 ms for each frame, and everything has to fit in:

1. **Script**: our event listeners, and those of the page
2. **Style**: which CSS rules apply to which elements ("Recalculate style" in DevTools)
3. **Layout**: where everything is, and how large
4. **Paint**: the list of what to draw
5. **Raster and compositing**: the actual drawing, mostly on the graphics chip

The zoom itself is only `transform: scale()` on `<html>`, which skips layout. That's why it
can be fast at all. Zooming with `width` or `font-size` would lay out the page in each frame.

But the page isn't ours. It can have 40,000 elements or 19,000 CSS rules, and things that cost
nothing in your own app cost 50 ms there. Most of what follows is about not touching anything
that makes the browser look at the whole page again.

### Two different problems

- **Latency**: how long until something moves after the wheel turns. It's caused by the work
  before the first frame: searching, measuring, changing styles.
- **Smoothness**: how many frames are shown while it moves. It's caused by the work in each
  frame, mostly style and drawing.

A fix for one often does nothing for the other. In 2.1, the zoom on a YouTube video starts
about 35% sooner than in 2.0, but shows about as many frames.

## Starting the zoom

### 1. Finding fixed elements (2.0 and 2.1)

**Why it's needed:** a `transform` on `<html>` makes it the containing block of all
`position: fixed` elements. They stop being fixed to the window and jump away. So before the
zoom, each one has to be found, measured and put in its place by hand.

There's no API for "all fixed elements". There are two ways to find them:

- **A: ask every element** with `getComputedStyle(el).position`. It always works, but the time
  grows with the number of elements.
- **B: read the CSS rules**, collect the selectors that have `position: fixed`, and call
  `querySelectorAll()` with them. The time grows with the number of rules. It isn't possible
  for stylesheets from other domains, because reading those throws an error.

1.2 only had way B, and skipped the stylesheets it couldn't read. That was fast, but it missed
elements. 2.0 added way A for these pages, and also searches nested rules and shadow roots.
That made the search slower at first, and it was improved in four steps:

1. **2.0, `26159cf`: remember the selectors.** While zoomed, a `MutationObserver` looks for new
   fixed elements. On pages that change all the time, it read all rules again for each change.
   Now it keeps the selectors, along with a cheap signature: the number of rules in each
   stylesheet. It only reads the rules again if the signature changes.
2. **2.0, `a59afcb`: cheap checks first** in way A. On a page with 15,000 elements, the zoom
   started after 81 instead of 140 ms.
3. **2.0, `761bf80`: read less of each rule** in way B. The loop read the selector, the type
   and the constructor name of 18,856 rules on GitHub, though only 49 of them mattered. Now it
   reads the position first, and the rest only if that matches. The first zoom on GitHub went
   from 107 to 67 ms, which was as fast as 1.2 in that
   test (65 ms). A later test still had 2.0 behind, see part 11.
4. **2.1, `e74178e`: pick the shorter way.** Checking one element takes about as long as
   reading one rule. So it counts both, and takes the smaller number. GitHub has 19,000 rules
   but 2,000 elements, so asking the elements wins by far. In the first zoom,
   our script went from about 90 to 40 ms there.

Step 4 also corrected step 2. `offsetParent` and `getClientRects()` were thought to be cheap,
but they need a finished **layout**. `getComputedStyle(el).position` only needs the **style**.
On a page that changes in each frame, that's a big difference: our script went from 7.5 to
1.7 ms per frame.

**In Vue terms:** the signature works like the dependencies of a `computed`: no new result
without a change. The difference is that Vue tracks them for you. Here, we have to know
ourselves what the result depends on, and the signature can miss something: if a page replaces
one rule with another, the number stays the same.

> **Rule:** find out what the time grows with (elements? rules? changes?), and how large that
> is on real pages. Then do the check that sorts out the most for the least first.

### 2. Layout thrashing (2.0 and 2.1)

Browsers are lazy. If you change a style, they only note that something changed, and update
once before the next frame. But if you **read** something that depends on it, they have to
update right away, because the answer has to be correct:

```js
a.style.width = "10px";     // noted
a.getBoundingClientRect();  // the page is updated now
b.style.width = "10px";     // noted again
b.getBoundingClientRect();  // and updated again
```

Reads that do this include `getBoundingClientRect()`, `offsetWidth`, `clientHeight`,
`scrollY` and any value of `getComputedStyle()`.

**1.2 did this in a loop.** It measured one fixed element, changed its styles, and went on with
the next. So the page could be updated once per fixed element, and YouTube has many of them.
Since `a90f5fa`, 2.0 measures all of them first and changes them afterwards. Our script at the
start went from 111 to 63 ms on a YouTube video. The loop is probably the main reason, but it
wasn't measured on its own.

**2.0 still did it between the steps of the start.** Changes and measurements alternated,
because the code was written step by step: hide the scrollbars, measure, place the outline,
measure, freeze the fixed elements, measure. That was up to 5 updates of the whole page before
the first frame, and one can take 40 ms on large pages.

The fix in 2.1 (`f423ead`) is the order: measure what's needed from before, make all changes,
then measure once. The end of the zoom got the same treatment (`9f3cad2`).

- The start went from 258 to 206 ms on a long text page, and from 108 to 73 ms on a YouTube
  video (single runs).
- Our part of the end went from about 87 to 52 ms on the long text page.

Some reads were hidden in small helpers. `getCSSZoom()` looks harmless, but it needs up-to-date
styles. Its value is now read once and kept in `htmlZoom`.

**In Vue terms:** it's the reason why Vue collects changes and updates the DOM once, and why
you measure in `nextTick()`. The comparison ends there: Vue only saves its own DOM updates.
If you read `el.offsetHeight` between two manual style changes in a component, the browser
updates the page twice there too.

> **Rule:** first all reads, then all writes. In the Performance panel, look for "Forced
> reflow", or for several purple blocks in one task.

### 3. The empty first frame (2.1)

A CSS transition starts with the old value. So its first frame shows what was already there,
and the movement is only visible in the second one. It's 16 ms that look like a delay.

Since `f7fe221`, a negative delay starts the transition as if it had been running already:

```css
transition: transform 200ms -16ms;
```

The first frame then shows some movement. The transition also ends 16 ms sooner, which nobody
notices. On a simple page, the first movement comes after 27 instead of 47 ms. It's the only
improvement that helps every page equally, however simple it is.

> **Rule:** what counts is when the user **sees** something, not when the code ran.

## While it moves

### 4. Mouse moves cut off the zoom step (2.1)

This one was in every version before 2.1, also in 1.1.1. With "Always follow cursor", the
page follows the mouse without a delay. For that, each mouse move set `transition: none`. But
the zoom step that was still running used the same `transition`, so it jumped to its end. In
numbers, the scale went 1.00, 1.08, 2.00. A 200 ms animation ended after two frames, and it
felt like lag, though no frame was late.

Since `b29504a`, they are separate. The `transform` keeps its transition, and only the
`transform-origin` changes with the mouse. A step shows about 12 sizes instead of 3.

> **Rule:** not everything that feels slow is slow. Look at the values of each frame, not just
> at how long it took.

### 5. Changing `style` can check the whole page (2.0 and 2.1)

`el.style.x = ...` changes the `style` **attribute**. If the page has CSS like
`[style*="color"]`, the browser has to check which elements that affects. On Wikipedia, this
took about 50 ms, in each frame.

The way out is the Web Animations API: an animation that is paused and never plays, and only
holds the current values.

```js
const animation = new Animation(new KeyframeEffect(el, null, { duration: 1, fill: "both" }));
// In each frame. Both keyframes are the same, so nothing moves by itself.
animation.effect.setKeyframes({ transformOrigin: ["300px 200px", "300px 200px"] });
animation.currentTime = 0; // Applies it without playing
```

It wins over normal styles, but the attribute stays the same. 2.0 did this for scrolling while
zoomed. 2.1 also does it for following the cursor (`b29504a`): on a long text page, moving the
mouse went from 17 to 57 frames per second, and the style part from 44 to 0.4 ms per frame.

An animation loses against `!important`, which is why some other values are still set with
`style`.

### 6. Inherited CSS variables (2.0)

1.2 had the position of the outline in CSS variables on `<html>`, and the first builds of 2.0
also its look. That's how you'd do a theme. But variables are **inherited**: if one changes on
`<html>`, the browser has to update all elements, because any of them could use it. On large
pages, that took up to a second.

There were two fixes (`5af58e1`):

- The outline gets its own stylesheet (`outlineSheet`), and the values are changed right in the
  rule.
- For the position, which changes in each frame, even that was slow. So these two variables are
  registered as not inherited:

```css
@property --top {
  syntax: "<length>";
  inherits: false;
  initial-value: 0px;
}
```

The popup had the same problem (`5b1e064`). `--up` and `--down` fade the ends of the list and
were set on the container, so all styles were calculated three times while it opened. Now they
aren't inherited, and are set on the few elements that use them.

**In Vue terms:** `v-bind()` in `<style>` also creates CSS variables, on the root element of the
component. That's fine for a component. It only gets expensive with a large tree below it and a
value that changes in each frame.

> **Rule:** variables on `<html>` are great for things that rarely change, like a theme. For
> values that change in each frame, set them where they are used, with `inherits: false`.

## Drawing

### 7. Complex SVG paths (2.0)

The test page felt slower than in 1.2, though script, style, layout and paint were all short.
The time went into the graphics chip. When the scale changes, everything has to be drawn again
at the new size, and the big cat behind the page was expensive: about 500 of 830 ms, spread
over 8 zoom steps.

- `ad7e846`: the cat's rings were 36 arcs in 3 huge paths. A graphics chip draws many small
  shapes faster than one complicated one. As single paths they look the same, and are much
  faster.
- `c6d4771`: the cat is now hidden until the page is below 100%, because it's covered until
  then.

Zooming in went from 8 dropped frames to 1.

> **Rule:** if the main thread is idle and it still stutters, look at the GPU row. Turning
> parts off one by one quickly shows which one it is.

### 8. Why the graphics chip doesn't do all of it

With `will-change: transform`, the browser could draw the page once and only scale the
finished picture. That's very smooth: in one test on YouTube, a step had 10 frames instead of 2.
But the picture is made for 100%, so text is blurry while it moves and gets sharp afterwards.
For an extension that people use to read things, that's the wrong trade.

"Use screenshot" is the same trade as an option, see part 9.

### 9. Zooming a screenshot (2.1)

With "Use screenshot", a picture of the page is zoomed instead of the page. The browser doesn't
have to calculate or draw the page again, but the picture gets blurry sooner, and videos stand
still.

**The start isn't instant**, because the picture has to be taken first. The first movement comes
after about 65 ms on the small test page, and after about 135 ms on YouTube. So on a page that's
already fast, the option makes the start slower. It's for pages where zooming takes much longer
than taking a picture. By hand, the difference was the biggest on the
[ECMAScript standard](https://tc39.es/ecma262/), where the wait without it is too long.

**Why there's no option for the quality:** it would hardly change the time. Chrome can only make
JPG and PNG screenshots. On a search page of YouTube:

| Format | Taking it | Unpacking it | Size |
|---|---|---|---|
| **JPG 100% (used)** | 49 ms | 12 ms | 451 KB |
| JPG 90% | 46 ms | 11 ms | 240 KB |
| JPG 80% | 46 ms | 10 ms | 183 KB |
| PNG | 143 ms | 18 ms | 480 KB |

A lower quality saves about 5 of 61 ms, and zooming makes its flaws bigger. The size doesn't
matter, because the picture never leaves the computer.

**"Only on start"** (`c4b20a3`) brings the real page back once the zoom stands still, so
text gets sharp. The work isn't gone, it moves to the end, where nothing moves anymore. Frames in
the first step of 200 ms, and how long the page is blocked when it comes back:

| Page | Normal zoom | With the option | Blocked at the end |
|---|---|---|---|
| YouTube (video paused) | 12 frames | 12 frames | 40-44 ms |
| GitHub | 13 frames | 12 frames | 19 ms |
| Wikipedia (World War II) | 9 frames, with a gap of 60 ms | 12 frames, no gap above 19 ms | 122 ms |

So it only helps on very heavy pages, and it's off by default.

> **Rule:** if work can't be avoided, move it to a moment when nothing moves.

## The popup

### 10. One file instead of many (2.0)

Browsers show a popup once all its files are loaded. Even from the disk, each file takes time.
Since `6b2131a`, `scripts/build.mjs` puts all scripts into one file and the cat right into the
HTML. A picture that is only found late is loaded ahead with `<link rel="preload">`.

Together with the styles in part 6, the popup opens after 84 instead of 99 ms (1.2: 82 ms).
With the CPU slowed down 4 times, it's 207 instead of 253 ms (1.2: 139 ms).

**In Vue terms:** it's what Vite does for a build. The source stays in separate files, only the
result is one.

## What made it slower

### 11. The price of 2.0

2.0 fixed many bugs, and most fixes are extra work. These are the losses since 1.2, and what's
left of them:

| What was added | Where it was measured | 1.2 | 2.0 | Now |
|---|---|---|---|---|
| A `MutationObserver` that finds fixed elements which appear while zoomed | Moving the mouse on the page that changes all the time, with the CPU slowed down 4 times | 37 frames per second (1.1.1) | 14 frames per second | 30 frames per second |
| Searching every element if a stylesheet can't be read, nested rules, shadow roots | First zoom on GitHub | 120 ms | 136 ms | 73 ms |
| The same | First zoom on the page that changes all the time | 116 ms | 167 ms | 91 ms |
| More measuring at the start, so nothing moves by itself | Start on the long text page, with the CPU slowed down 4 times | 1301 ms | 1702 ms | 749 ms |
| A popup with more options | Opening the popup | 82 ms | 99 ms (before part 10) | 84 ms |

Two more weren't measured on their own:

- **The moving icon in the toolbar** gets up to 30 new pictures per second while zoomed.
  "Animate the icon" can be turned off.
- **Sounds** need a hidden page that plays them. They are off by default.

Smaller things were fixed before 2.0 came out: shadow roots are only searched once per zoom
(`5774098`), and messages of a page can't circulate between its iframes forever anymore
(`f82aaf1`).

2.1 has a price too. With "Use screenshot" and "Scroll while zoomed", the first scroll replaces
the picture with the real page, so the work that the picture saved is done then. On a page with
40,000 elements, that took about 0.6 s, measured before the other improvements of 2.1.

> **Rule:** a bug fix can be a performance bug. Measure the version before it and after it, also
> on a page that is much larger than your own.

## How to measure

Half of the work was finding out whether something is really faster.

- **Alternate between versions** in the same run: old, new, new, old. A laptop gets warm, and
  pages change, so "all old ones first, then all new ones" compares the wrong things.
- **Use medians and look at the spread.** Single stalls of 100-400 ms happen in all versions,
  also in 1.2. An average is ruined by one of them.
- **Doubt a surprising number.** In one run, 2.1 had 47 frames per second on GitHub, and the
  version before it 55. Repeated with more runs, it was 59 and 55. It was a coincidence.
- **Keep the first zoom apart.** Scripts aren't compiled yet, and nothing is cached. On GitHub
  it takes about 1.5 to 2 times as long as the later ones.
- **Slow down the CPU 4 times** (Performance panel -> CPU). Many users have an old computer,
  and there a small cost becomes a visible one.
- **Use real pages.** Our own test page was always fast. The problems came from GitHub's rules,
  Wikipedia's selectors and pages that change all the time.
- **Nothing else may run**, also no other tests.

## Results

From the wheel step to the first movement, without the first zoom after loading:

| Page | 1.2 | 2.0 | 2.1 |
|---|---|---|---|
| YouTube video | 185 ms | 130 ms | **83 ms** |
| GitHub | 79 ms | 66 ms | **44 ms** |
| News page | 58 ms | 51 ms | **42 ms** |
| Long text page | 277 ms | 289 ms | **154 ms** |
| Page that changes all the time | 103 ms | 139 ms | **88 ms** |

So 2.1 starts 15-55% sooner than 1.2, and 18-47% sooner than 2.0.

The same with the CPU slowed down 4 times, as on an old computer. These are only 4 zooms per
version, so they vary more:

| Page | 1.2 | 2.0 | 2.1 |
|---|---|---|---|
| YouTube video | 802 ms | 583 ms | **411 ms** |
| GitHub | 402 ms | 361 ms | **194 ms** |
| Long text page | 1301 ms | 1702 ms | **749 ms** |
| Page that changes all the time | 406 ms | 544 ms | **269 ms** |

2.0 was faster than 1.2 on YouTube, GitHub and the news page, but slower on the other two.
Part 11 has the reasons.

## What's still possible

| Idea | Gain | Price |
|---|---|---|
| Search for fixed elements when the right button is pressed, before the wheel turns | About 22 ms on YouTube | Each normal right click costs 20-25 ms |
| A curve that starts faster (`ease-out`) | Half of a step about 30 ms sooner (estimate) | It feels different, which is a matter of taste |
| Don't change the `style` attribute for zoom steps either | 40-70 ms per step (estimate) | Only helps pages like Wikipedia |
| Let the graphics chip scale the page | 10 instead of 2 frames in a step, in one test on YouTube | Blurry text while it moves |
