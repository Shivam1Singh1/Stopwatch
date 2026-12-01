# Stopwatch

A drift-free stopwatch with centisecond resolution, lap splits, day/night themes and keyboard shortcuts. Built as a single static page with no framework, no build step and no dependencies.

Elapsed time is **derived from timestamps** rather than counted up in a tick handler, so the reading stays in step with the system clock even when timers fire late or the page is throttled in a background tab.

---

## Contents

- [Features](#features)
- [Themes](#themes)
- [Technology stack](#technology-stack)
- [Project structure](#project-structure)
- [Running the application](#running-the-application)
- [Tests](#tests)
- [How it works](#how-it-works)
- [Keyboard reference](#keyboard-reference)
- [Accessibility](#accessibility)
- [Browser support](#browser-support)
- [Security notes](#security-notes)
- [Known limitations](#known-limitations)

---

## Features

- **Centisecond display** in `HH:MM:SS.CS` format. The hours field is not clamped, so sessions past 99 hours still read correctly.
- **Start / Pause / Resume** from one primary button that relabels itself to match the current state.
- **Lap splits** — every lap records both its own split and the running total. The fastest and slowest splits are highlighted once there is something to compare, and are left unmarked when every split is identical.
- **Reset** that genuinely clears the elapsed time, the lap list and the display.
- **Day and night themes**, each a four-colour gradient with silver as the shared accent metal. Follows the operating system by default and remembers an explicit choice. See [Themes](#themes).
- **Keyboard shortcuts** — `Space` to start/pause, `L` to record a lap, `R` to reset, `T` to switch theme.
- **Disabled-state feedback** — Lap is unavailable while stopped; Reset while running or when there is nothing to clear.
- Newest laps appear first, and the list scrolls inside the card so a long session never pushes the controls off-screen.
- Tabular figures keep the digits from jittering as they change.
- Respects `prefers-reduced-motion`, and drops the hint line and fixed backdrop on touch devices.

---

## Themes

Both themes are built from a **four-colour gradient wash** laid over the backdrop photo, with **silver** as the shared accent metal. The photo is the same file in both — only the wash above it changes, which is what turns a midday beach into a moonlit one without shipping a second image.

| | Gradient (160°) | Silver |
|---|---|---|
| **Night** | midnight blue `#10203e` → indigo `#1a1c42` → violet `#1e1638` → near black `#080a1a` | bright chrome, `#cdd4e0` flat |
| **Day** | white `#ffffff` → sky `#cee3f7` → silver `#c4ccd9` → warm sand `#f0e2cc` | gunmetal, `#5c6678` flat |

### Why the night wash ramps its opacity

The backdrop is not uniformly bright: blue sky at the top, blue sea through the middle, then **near-white sand across the bottom third**. A wash at one flat opacity cannot cover that — whatever is opaque enough to hide the sand crushes the sky to mud.

So the night wash ramps from `0.82` to `0.95` along the gradient, and its **darkest** stop is placed last, where the sand is. Getting that backwards — putting the palest stop at the bottom-right, over the brightest part of the photo — is what turns the lower half of the page into lavender haze.

A second `--floor` layer sits above the wash and does the finishing: a radial vignette to settle the corners, and a vertical gradient to take down the sand, which survives even a `0.95` wash. It stops short of full opacity deliberately, so a hint of sand texture remains rather than the page ending in a black band.

Day needs far less of this. Its wash is light, so the bright sand works *with* it; the day floor only settles the corners and warms the foreground.

> Worth testing at full width. A narrow viewport crops to the photo's sky and sea and hides the problem entirely — the sand only dominates once the window is wide.

The readout itself is painted with a silver **sheen** — a five-stop gradient clipped to the glyphs whose mid-stops are darker than its ends, which is the light-dark-light run that reads as brushed metal rather than a flat tint.

### How the theme is chosen

1. An explicit `data-theme` attribute on `<html>` always wins.
2. With none set, the stylesheet's `prefers-color-scheme` rules decide.

That ordering matters: a visitor who has never touched the toggle gets the correct theme **from CSS alone**, with no script involved and nothing to flash on first paint. JavaScript only ever stamps the attribute when there is a stored preference to apply, and the "no attribute" state is meaningful — it means *follow the system*, so the page keeps tracking the OS switching at sunset until the user overrides it.

An explicit choice is saved to `localStorage` under `stopwatch:theme`. Storage access is wrapped in `try`/`catch`, because browsers throw rather than return `null` when cookies are blocked or the page is on `file://`; a failure there degrades to "no preference" instead of breaking the page.

### Colour contrast

Each palette is defined once and the active theme is selected by remapping tokens, so the two themes cannot drift apart. Foreground/background pairs meet **WCAG AA (4.5:1)**:

| Pair | Ratio |
|---|---|
| Night — Pause button ink on pink | 6.85:1 |
| Night — Start button ink on green | 9.92:1 |
| Day — Start button white on green | 4.70:1 |
| Day — Pause button white on crimson | 4.91:1 |
| Day — fastest split on panel | 5.65:1 |
| Day — slowest split on panel | 4.76:1 |

Note that the running button is inked **dark** in the night theme rather than white: white on `#ff6b81` measures 2.74:1 and fails AA.

---

## Technology stack

| Layer | Technology |
|---|---|
| Markup | HTML5 |
| Styling | CSS3 — custom properties, Grid, Flexbox, `clamp()`, `backdrop-filter` |
| Logic | Vanilla JavaScript (ES2020+), no framework |
| Browser APIs | `performance.now()`, `setInterval`, `matchMedia`, `localStorage`, `String.prototype.padStart` |
| Tests | Node.js (built-in only — no test framework) |
| Build tooling | None. The files in this repo are the deployable artifact. |

There are **no runtime or build dependencies**. `package.json` exists only to provide an `npm test` entry point.

---

## Project structure

```
Stopwatch/
├── index.html                  Display, controls, lap table, keyboard hint
├── style.css                   Theme tokens, layout, lap list styling
├── script.js                   Timing model, formatting, lap handling
├── package.json                Test script entry point (no dependencies)
├── .gitignore
├── README.md
├── assets/
│   └── background.jpg          Backdrop photo (shown behind a dark wash)
└── tests/
    └── stopwatch.test.mjs      Behaviour tests against a stubbed DOM
```

---

## Running the application

No server or install step is required — the page works straight from the filesystem:

```bash
start index.html          # Windows
open index.html           # macOS
xdg-open index.html       # Linux
```

To serve it over HTTP instead (useful for testing with a Content-Security-Policy header, or from another device on your network):

```bash
npm run serve             # npx serve .
# or, with no Node at all:
python -m http.server 8000
```

---

## Tests

```bash
npm test
# or directly:
node tests/stopwatch.test.mjs
```

The suite runs **62 checks** covering time formatting, pause/resume accumulation, reset semantics, lap split arithmetic, fastest/slowest highlighting, keyboard handling, control enabled-states, and theme resolution, persistence and storage failure.

The app is browser JavaScript with no module exports, so rather than pull in a headless browser the suite stubs the handful of DOM and timing APIs that `script.js` actually touches, evaluates the **real source file** against them, and asserts on the resulting state. `performance.now()` is stubbed as a plain variable, which means tests can advance time instantly — the whole suite exercises hours of stopwatch time in a few milliseconds, with no sleeping and no flakiness.

---

## How it works

### Timing model

Two variables describe the clock:

| Variable | Meaning |
|---|---|
| `startedAt` | the `performance.now()` timestamp at which the current run began |
| `accumulated` | the milliseconds banked by all previous runs |

```js
elapsed = running ? accumulated + (performance.now() - startedAt) : accumulated
```

Because the elapsed value is *computed* rather than incremented, a late or dropped timer tick cannot make the clock lose time. Pausing folds the current run into `accumulated`; resetting assigns zero to both.

`performance.now()` is used in preference to `Date.now()` because it is monotonic — it cannot jump backwards if the system clock is adjusted or the machine crosses a DST boundary mid-run.

### Repainting

The display repaints on a 32 ms interval (`PAINT_INTERVAL`). A timer is used in preference to `requestAnimationFrame` because rAF only runs while the page is producing frames: it stalls in a background tab or an embedded webview, which would freeze the readout mid-run. Since the elapsed value comes from timestamps, the repaint cadence costs no accuracy — only how often the user sees a fresh number.

### Lap handling

Adding a lap creates and prepends **only the new row**. Rebuilding the whole list on each lap would restart the CSS `slide-in` animation on every row already on screen, and would make the cost of a lap grow with the number of laps already recorded.

Fastest/slowest highlighting is reapplied across the list after each lap, since a new split can change which rows hold the extremes. Rows are newest-first, so lap `i` lives at DOM position `count - 1 - i`.

### Key functions

| Function | Responsibility |
|---|---|
| `elapsed()` | current elapsed milliseconds |
| `formatTime(ms)` | splits milliseconds into `{ clock, cs }` strings |
| `stamp(ms)` | one `HH:MM:SS.CS` string, used for rows and labels |
| `setRunning(next)` | the single place button labels and disabled states are decided |
| `start()` / `pause()` / `reset()` | transport controls |
| `addLap()` / `buildLapRow()` / `markExtremes()` | record a split, render its row, re-mark the extremes |
| `currentTheme()` / `applyTheme()` / `toggleTheme()` | resolve, stamp and flip the day/night theme |
| `resolveStoredTheme()` | a stored preference, but only when it names a theme we actually ship |

---

## Keyboard reference

| Key | Action |
|---|---|
| `Space` | Start / pause |
| `L` | Record a lap (while running) |
| `R` | Reset (while stopped) |
| `T` | Switch between day and night |

Two details matter here:

- **`Space` is ignored while a button has focus**, because a focused button already activates on `Space` — handling it again would fire the action twice. `L`, `R` and `T` are *not* button activation keys, so they stay live even while a control holds focus, which it does immediately after any click.
- **Modifier chords are left to the browser.** `Ctrl`/`Cmd`/`Alt` combinations return early, so `Ctrl+R` still reloads, `Cmd+L` still focuses the address bar and `Ctrl+T` still opens a tab.

---

## Accessibility

- The timer is marked `role="timer"` with `aria-live="off"`, so a screen reader does not announce every centisecond.
- The decimal separator is a real DOM element rather than CSS generated content. `::before` content is invisible to `textContent`, which previously made the timer copy and read aloud as `00:00:0000`.
- Controls are real `<button>` elements — focusable, activatable by keyboard, and correctly announced. The previous version used `<img onclick>`, which is unreachable by keyboard and has no accessible role or name.
- The lap table's column headers are not programmatically tied to its cells, so each row carries its own `aria-label` (`"Lap 3, split 00:00:00.50, total 00:00:04.50"`).
- Focus is visible via `:focus-visible` outlines, and animation is suppressed under `prefers-reduced-motion`.
- The theme toggle carries an `aria-label` naming the theme it will switch *to* (`"Switch to day theme"`), updated on every change, since its icon alone carries no accessible name. Its SVGs are `aria-hidden` so they are not announced twice.
- Under `forced-colors` the silver sheen is dropped and the readout falls back to `CanvasText`. Without that, the transparent fill that lets the gradient show through the glyphs would erase the digits entirely.

---

## Browser support

Any current version of Chrome, Edge, Firefox or Safari. The features with the narrowest support are `backdrop-filter`, `100dvh` and `:focus-visible`; all degrade gracefully rather than breaking layout. `background-attachment: fixed` is disabled on coarse-pointer devices, where it performs poorly.

The silver sheen on the readout is gated behind `@supports ((background-clip: text) or (-webkit-background-clip: text))`. The guard is not optional: painting a gradient through text requires transparent text, so a browser that ignored `background-clip` would render the digits invisible. Without support, the readout falls back to flat silver.

---

## Security notes

This is a static page with no network calls, no user input, no storage and no third-party code, so its attack surface is very small. The measures that matter have been applied:

- **No inline event handlers.** All listeners are attached in `script.js`, which keeps the page compatible with a strict Content-Security-Policy.
- **No `innerHTML`, `eval`, or `document.write`.** Lap rows are built with `createElement` and `textContent`, and the list is cleared with `replaceChildren()`. There is no path by which text can be interpreted as markup.
- **No external resources.** No CDN scripts, fonts or images, so there is nothing third-party to compromise and no referrer leakage.
- **No dependencies**, and therefore no dependency supply chain to audit.

If you deploy this behind a web server, sending a CSP header is worth the two minutes:

```
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'
```

This is deliberately **not** set as a `<meta>` tag in `index.html`, because `'self'` does not match `file://` URLs in some browsers and would break opening the page by double-clicking it.

---

## Known limitations

These are design choices, not defects — listed so the scope is unambiguous:

- **Lap times are not persisted.** Reloading the page clears the session, and there is no export. Only the theme preference is stored.
- **The clock does not survive a reload.** `performance.now()` is relative to page load by design.
- **No countdown or interval timer mode** — this is a stopwatch only.
- **Laps have no delete or rename.** The list is append-only until Reset.
- **The display updates at ~31 fps** (32 ms). The underlying value is exact to the millisecond; only the rendered centisecond field is sampled.
