"use strict";

// Stopwatch. Elapsed time is derived from timestamps, not counted in a tick
// handler: setInterval drifts because late ticks are lost for good.

const clockText = document.getElementById("clock");
const csText = document.getElementById("centiseconds");
const startButton = document.getElementById("start");
const lapButton = document.getElementById("lap");
const resetButton = document.getElementById("reset");
const lapList = document.getElementById("laps");
const lapEmpty = document.getElementById("laps-empty");
const themeButton = document.getElementById("theme");

// Theme. The stylesheet resolves day vs night from the system preference on
// its own, so this only handles an explicit override. No attribute on <html>
// is the meaningful "follow the system" state.

const THEME_KEY = "stopwatch:theme";
const root = document.documentElement;
const dayQuery = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: light)") : null;

// Storage throws rather than returning null when cookies are blocked, and on
// file:// in some browsers. No preference is not an error worth surfacing.
function readStoredTheme() {
    try {
        return localStorage.getItem(THEME_KEY);
    } catch {
        return null;
    }
}

function storeTheme(theme) {
    try {
        localStorage.setItem(THEME_KEY, theme);
    } catch {
        // Preference is not persisted; the session still works.
    }
}

// Only a theme we actually ship, so a hand-edited value falls back to the
// system rather than stamping an unknown attribute.
function resolveStoredTheme() {
    const saved = readStoredTheme();
    return saved === "day" || saved === "night" ? saved : null;
}

function systemTheme() {
    return dayQuery && dayQuery.matches ? "day" : "night";
}

function currentTheme() {
    return root.dataset.theme || systemTheme();
}

// The button shows the theme it will switch to, so label and icon are the
// inverse of what is on screen.
function syncThemeButton() {
    const theme = currentTheme();
    themeButton.dataset.theme = theme;
    themeButton.setAttribute(
        "aria-label",
        theme === "day" ? "Switch to night theme" : "Switch to day theme"
    );
}

function applyTheme(theme) {
    root.dataset.theme = theme;
    syncThemeButton();
}

function toggleTheme() {
    const next = currentTheme() === "day" ? "night" : "day";
    applyTheme(next);
    storeTheme(next);
}

// `startedAt` is when the current run began, `accumulated` what earlier runs
// banked. Elapsed = accumulated + (now - startedAt).
let startedAt = 0;
let accumulated = 0;
let running = false;
let ticker = null;
let laps = [];

function elapsed() {
    return running ? accumulated + (performance.now() - startedAt) : accumulated;
}

const pad = (n, width = 2) => String(n).padStart(width, "0");

function formatTime(ms) {
    const total = Math.floor(ms / 10); // centiseconds
    const cs = total % 100;
    const seconds = Math.floor(total / 100) % 60;
    const minutes = Math.floor(total / 6000) % 60;
    const hours = Math.floor(total / 360000);

    return {
        clock: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
        cs: pad(cs),
    };
}

// One string, used for the display, the lap rows and the labels.
function stamp(ms) {
    const { clock, cs } = formatTime(ms);
    return `${clock}.${cs}`;
}

function paint() {
    const { clock, cs } = formatTime(elapsed());
    clockText.textContent = clock;
    csText.textContent = cs;
}

// A timer, not requestAnimationFrame: rAF stalls in a background tab or an
// embedded webview, which would freeze the readout mid-run. Elapsed time comes
// from timestamps either way, so the repaint cadence costs no accuracy.
const PAINT_INTERVAL = 32;

function startPainting() {
    stopPainting();
    ticker = setInterval(paint, PAINT_INTERVAL);
}

function stopPainting() {
    clearInterval(ticker);
    ticker = null;
}

// The single place button labels and disabled states are decided, so no
// transition can leave the controls contradicting the clock.
function setRunning(next) {
    running = next;
    startButton.textContent = running ? "Pause" : (accumulated ? "Resume" : "Start");
    startButton.dataset.state = running ? "running" : "stopped";
    lapButton.disabled = !running;
    resetButton.disabled = running || (!accumulated && laps.length === 0);
}

function start() {
    if (running) return;
    startedAt = performance.now();
    setRunning(true);
    startPainting();
}

function pause() {
    if (!running) return;
    accumulated += performance.now() - startedAt;
    stopPainting();
    setRunning(false);
    paint();
}

function toggle() {
    running ? pause() : start();
}

function reset() {
    stopPainting();
    startedAt = 0;
    accumulated = 0;
    laps = [];
    lapList.replaceChildren();
    lapEmpty.hidden = false;
    setRunning(false);
    paint();
}

function addLap() {
    if (!running) return;

    const total = elapsed();
    const previous = laps.length ? laps[laps.length - 1].total : 0;
    laps.push({ total, split: total - previous });

    lapEmpty.hidden = true;
    // Only the new row is built. Rebuilding the list would restart the
    // slide-in animation on every row already on screen.
    lapList.prepend(buildLapRow(laps.length - 1));
    markExtremes();
}

function buildLapRow(index) {
    const lap = laps[index];
    const row = document.createElement("li");
    row.className = "lap";

    const name = document.createElement("span");
    name.className = "lap__name";
    name.textContent = `Lap ${index + 1}`;

    const split = document.createElement("span");
    split.className = "lap__split";
    split.textContent = stamp(lap.split);

    const total = document.createElement("span");
    total.className = "lap__total";
    total.textContent = stamp(lap.total);

    // Column headers are not programmatically tied to these cells, so each row
    // carries its own reading for assistive technology.
    row.setAttribute("aria-label",
        `Lap ${index + 1}, split ${stamp(lap.split)}, total ${stamp(lap.total)}`);

    row.append(name, split, total);
    return row;
}

// Highlights quickest and slowest. Rows are newest-first, so lap i sits at
// position (count - 1 - i).
function markExtremes() {
    const rows = lapList.children;

    for (const row of rows) {
        row.classList.remove("lap--fast", "lap--slow");
    }

    if (laps.length < 2) return;

    const splits = laps.map((lap) => lap.split);
    const fastest = Math.min(...splits);
    const slowest = Math.max(...splits);

    // Every split identical: no fastest or slowest to show.
    if (fastest === slowest) return;

    laps.forEach((lap, index) => {
        const row = rows[laps.length - 1 - index];
        if (!row) return;
        if (lap.split === fastest) row.classList.add("lap--fast");
        else if (lap.split === slowest) row.classList.add("lap--slow");
    });
}

startButton.addEventListener("click", toggle);
lapButton.addEventListener("click", addLap);
resetButton.addEventListener("click", reset);
themeButton.addEventListener("click", toggleTheme);

// Follow the system until the user chooses here; their choice then outranks
// the OS switching at sunset.
if (dayQuery && typeof dayQuery.addEventListener === "function") {
    dayQuery.addEventListener("change", () => {
        if (!resolveStoredTheme()) syncThemeButton();
    });
}

document.addEventListener("keydown", (event) => {
    // Leave browser and OS chords alone: Ctrl+R must still reload.
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.code === "Space") {
        // A focused button already activates on Space; handling it here too
        // would fire twice. The Element check matters because the target is
        // the document when nothing has focus, and Document has no .closest().
        if (event.target instanceof Element && event.target.closest("button")) return;
        event.preventDefault();
        toggle();
    } else if (event.key === "l" || event.key === "L") {
        // Unlike Space, L and R are not button activation keys, so they stay
        // available while a control holds focus, as it does after any click.
        addLap();
    } else if (event.key === "r" || event.key === "R") {
        if (!running) reset();
    } else if (event.key === "t" || event.key === "T") {
        toggleTheme();
    }
});

// A stored choice is stamped on <html>; with none, no attribute is set and the
// stylesheet's prefers-color-scheme rules stay in charge.
const storedTheme = resolveStoredTheme();
if (storedTheme) applyTheme(storedTheme);
else syncThemeButton();

setRunning(false);
paint();
