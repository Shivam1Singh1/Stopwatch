# Stopwatch

## Application Overview

A single-page stopwatch with centisecond resolution, lap splits and full
keyboard control. Elapsed time is derived from timestamps rather than
accumulated from timer callbacks, so the reading stays accurate regardless of
how irregularly the browser schedules repaints.

Everything runs in the browser with no backend, no build step and no runtime
dependencies.

## Key Features

- **Centisecond display** — hours, minutes, seconds and hundredths.
- **Start, pause, resume and reset**, with a single control that toggles between
  start and pause.
- **Lap splits** — each lap records both its own duration and the cumulative
  time at which it was taken.
- **Fastest and slowest lap highlighting**, recalculated as laps are added.
- **Keyboard shortcuts** — Space or Enter to start/pause, `L` to lap, `R` to
  reset, `T` to switch theme. Shortcuts are ignored when a modifier key is held,
  so browser bindings such as Ctrl+T still work.
- **Light and dark themes**, persisted in `localStorage` and defaulting to the
  system preference, tracked live while no explicit choice has been made.
- **Drift-free timing** — the clock keeps running correctly across theme
  switches, background tabs and throttled timers.
- **Accessible** — labelled controls and a live-region readout.

## Technology Stack

| Layer | Technology |
|---|---|
| Markup | HTML5 |
| Styling | CSS3 — custom properties, attribute-driven theming, `clamp()` |
| Logic | Vanilla JavaScript (ES2020+), strict mode |
| Browser APIs | `performance.now` / `Date`, `localStorage`, `matchMedia` |
| Testing | Custom harness run under Node (`node tests/stopwatch.test.mjs`) |
| Dependencies | None (runtime or build) |
| Build tooling | None |

## Technical Implementation

**Timestamp-derived elapsed time.** The core design decision is that elapsed
time is never accumulated. The stopwatch stores the moment it was started and,
when paused, the total banked so far; `elapsed()` then computes the current
reading as "banked plus (now minus start)". A repaint that arrives late, early
or not at all therefore cannot introduce error — the display is always a
function of the real clock, not of how many callbacks have fired. This is what
keeps the reading correct when the tab is backgrounded and timers are throttled.

**Painting separated from timing.** A ~32 ms repaint interval drives the
display — fast enough that the hundredths column reads as continuous. Because
it only triggers a read of `elapsed()` rather than advancing a counter, its
exact cadence is not load-bearing; it stops with the running state, so a paused
stopwatch costs nothing.

**Lap bookkeeping.** Each lap stores the cumulative stamp at which it was taken,
and the per-lap duration is derived by differencing consecutive stamps. Storing
the cumulative value is what keeps both figures consistent, and
`markExtremes()` re-scans the list to flag the fastest and slowest laps after
each addition.

**Theme resolution.** `currentTheme()` returns an explicitly stored choice if
there is one and otherwise falls back to the system preference, so a
`prefers-color-scheme` change is only honoured while no choice has been made.
The media-query listener is feature-detected before attachment. Theme changes
touch a single attribute and the stored key, and deliberately share no state
with the timer — the test suite asserts that the clock keeps running and laps
survive across a theme switch.

**Keyboard handling.** A single `keydown` listener dispatches the shortcuts and
returns early when any modifier is held, which is what prevents the `T` binding
from swallowing Ctrl+T. Space and Enter are mapped to the same toggle used by
the primary button, so focus position does not change behaviour.

## Installation & Execution

No dependencies to install. Open the file directly, or serve the directory.

```bash
# Open directly
start index.html                 # Windows
open index.html                  # macOS
xdg-open index.html              # Linux
```

```bash
# Or serve it
npm run serve                    # npx serve .
python3 -m http.server 8000      # http://localhost:8000
```

### Tests

```bash
npm test                         # node tests/stopwatch.test.mjs
```

To deploy, publish the directory as a static site; no configuration is needed.
