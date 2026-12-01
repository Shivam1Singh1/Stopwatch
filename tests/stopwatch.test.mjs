// Stopwatch behaviour tests.  Run with:  node tests/stopwatch.test.mjs
//
// The app is plain browser JavaScript with no build step and no dependencies,
// so rather than pull in a test framework and a headless browser this file
// stubs the DOM and timing APIs script.js touches, evaluates the real source
// against them, and asserts on the resulting state.
//
// performance.now is stubbed as a plain variable, so tests advance time
// instantly: the suite exercises hours of stopwatch time in milliseconds.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = path.join(here, "..", "script.js");

// ---------------- DOM stub ----------------

class El {
    constructor(tag = "div") {
        this.tag = tag;
        this.children = [];
        this._cls = new Set();
        this._handlers = {};
        this.attrs = {};
        this.textContent = "";
        this.dataset = {};
        this.disabled = false;
        this.hidden = false;
    }

    get classList() {
        const set = this._cls;
        return {
            add: (...c) => c.forEach((x) => set.add(x)),
            remove: (...c) => c.forEach((x) => set.delete(x)),
            contains: (c) => set.has(c),
        };
    }

    set className(value) { this._cls = new Set(value.split(" ").filter(Boolean)); }
    get className() { return [...this._cls].join(" "); }

    setAttribute(key, value) { this.attrs[key] = value; }
    addEventListener(type, fn) { this._handlers[type] = fn; }
    append(...nodes) { this.children.push(...nodes); }
    prepend(node) { this.children.unshift(node); }
    replaceChildren() { this.children.length = 0; }
}

const elements = {};
for (const id of ["clock", "centiseconds", "start", "lap", "reset", "laps", "laps-empty", "theme"]) {
    elements[id] = new El();
}

const root = new El("html");
const keydown = {};
globalThis.Element = El;
globalThis.document = {
    documentElement: root,
    getElementById: (id) => elements[id],
    addEventListener: (type, fn) => { if (type === "keydown") keydown.fn = fn; },
    createElement: (tag) => new El(tag),
};

// Storage stub. `throws` models the SecurityError a browser raises when
// cookies are blocked or the page is on file:// - the app must treat that as
// "no preference", not crash.
const store = new Map();
store.throws = false;
globalThis.localStorage = {
    getItem(key) {
        if (store.throws) throw new Error("storage disabled");
        return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
        if (store.throws) throw new Error("storage disabled");
        store.set(key, String(value));
    },
};

// Media query stub with a settable `matches`, so the tests can pretend the
// operating system is in light mode.
const media = { matches: false, handlers: [] };
globalThis.matchMedia = () => ({
    get matches() { return media.matches; },
    addEventListener: (type, fn) => { if (type === "change") media.handlers.push(fn); },
});

let NOW = 0;
globalThis.performance = { now: () => NOW };
globalThis.setInterval = () => 1;
globalThis.clearInterval = () => {};

// ---------------- load the real source ----------------

const source = fs.readFileSync(SOURCE, "utf8");
const exported = "return { start, pause, reset, addLap, toggle, elapsed, formatTime, laps: () => laps,"
    + " toggleTheme, applyTheme, currentTheme, systemTheme, resolveStoredTheme, readStoredTheme };";
const app = new Function(source + "\n;" + exported)();

const rows = () => elements.laps.children;
const display = () => elements.clock.textContent + "." + elements.centiseconds.textContent;
const reading = (ms) => app.formatTime(ms).clock + "." + app.formatTime(ms).cs;

// ---------------- assertions ----------------

let passed = 0;
let failed = 0;

function check(name, got, want) {
    const ok = String(got) === String(want);
    if (ok) {
        passed++;
        console.log("  ok   " + name);
    } else {
        failed++;
        console.log(" FAIL  " + name + "  (got " + got + ", want " + want + ")");
    }
}

function group(title) {
    console.log("\n" + title);
}

// ---------------- time formatting ----------------

group("Formatting");
check("zero reads 00:00:00.00", reading(0), "00:00:00.00");
check("1h 2m 3.45s", reading(3723450), "01:02:03.45");
check("centiseconds truncate, never round up", app.formatTime(999).cs, "99");
check("hours are not clamped to two digits", app.formatTime(100 * 3600000).clock, "100:00:00");

// ---------------- Reset actually clears the clock ----------------
// Regression guard. The original re-declared its counters inside the reset
// function, so the display zeroed but Start resumed from the old time.

group("Reset clears elapsed time, not just the display");
app.reset();
NOW = 0; app.start();
NOW = 5000; app.pause();
check("paused at 5s", app.elapsed(), 5000);
app.reset();
check("elapsed is zero after reset", app.elapsed(), 0);
check("display is zeroed after reset", display(), "00:00:00.00");
NOW = 6000; app.start();
NOW = 7000;
check("restart counts from zero, not from 5s", app.elapsed(), 1000);

// ---------------- pause / resume ----------------

group("Pause and resume");
NOW = 8000; app.pause();
check("elapsed banked on pause", app.elapsed(), 2000);
NOW = 15000;
check("clock is frozen while paused", app.elapsed(), 2000);
NOW = 20000; app.start();
NOW = 21000;
check("resume adds to the banked total", app.elapsed(), 3000);
check("primary button reads Pause while running", elements.start.textContent, "Pause");
app.pause();
check("primary button reads Resume when paused", elements.start.textContent, "Resume");
app.reset();
check("primary button reads Start when cleared", elements.start.textContent, "Start");

// ---------------- laps ----------------

group("Lap splits");
NOW = 0; app.start();
NOW = 1000; app.addLap();
NOW = 4000; app.addLap();
NOW = 4500; app.addLap();
check("three laps recorded", app.laps().length, 3);
check("splits are differences, not totals", app.laps().map((l) => l.split).join(","), "1000,3000,500");
check("totals are cumulative", app.laps().map((l) => l.total).join(","), "1000,4000,4500");
check("newest lap is listed first", rows().map((r) => r.children[0].textContent).join("|"), "Lap 3|Lap 2|Lap 1");
check("fastest split highlighted", rows()[0].classList.contains("lap--fast"), true);
check("slowest split highlighted", rows()[1].classList.contains("lap--slow"), true);
check("middle split carries no highlight", rows()[2].className, "lap");
check("rows expose an accessible summary", rows()[0].attrs["aria-label"], "Lap 3, split 00:00:00.50, total 00:00:04.50");
app.pause();
app.addLap();
check("lap ignored while stopped", app.laps().length, 3);
app.reset();
check("reset empties the lap list", rows().length, 0);

group("Identical splits have no fastest or slowest");
NOW = 0; app.start();
NOW = 1000; app.addLap();
NOW = 2000; app.addLap();
check("no row marked fastest", rows().some((r) => r.classList.contains("lap--fast")), false);
check("no row marked slowest", rows().some((r) => r.classList.contains("lap--slow")), false);

// ---------------- keyboard ----------------
// A click leaves the clicked button focused, so the shortcuts have to keep
// working in that state. Only Space is suppressed there, because a focused
// button already activates on Space.

group("Keyboard shortcuts");
const focused = new El("button");
focused.closest = (sel) => (sel === "button" ? focused : null);

app.reset();
NOW = 0; app.start();
NOW = 1500;
keydown.fn({ key: "l", code: "KeyL", target: focused, preventDefault() {} });
check("L records a lap even with a button focused", app.laps().length, 1);

NOW = 2000; app.pause();
const banked = app.elapsed();
keydown.fn({ key: "r", code: "KeyR", target: focused, ctrlKey: true, preventDefault() {} });
check("Ctrl+R is left to the browser", app.elapsed(), banked);
keydown.fn({ key: "l", code: "KeyL", target: focused, metaKey: true, preventDefault() {} });
check("Cmd+L is left to the browser", app.laps().length, 1);
keydown.fn({ key: "r", code: "KeyR", target: globalThis.document, preventDefault() {} });
check("plain R resets", app.elapsed(), 0);

keydown.fn({ code: "Space", key: " ", target: focused, preventDefault() {} });
check("Space on a focused button does not double-fire", app.elapsed(), 0);
keydown.fn({ code: "Space", key: " ", target: globalThis.document, preventDefault() {} });
NOW += 1000;
check("Space starts the clock when nothing is focused", app.elapsed(), 1000);
keydown.fn({ code: "Space", key: " ", target: globalThis.document, preventDefault() {} });
NOW += 5000;
check("Space pauses it again", app.elapsed(), 1000);

// ---------------- control states ----------------

group("Control enabled states");
app.reset();
check("Lap disabled when stopped", elements.lap.disabled, true);
check("Reset disabled when there is nothing to clear", elements.reset.disabled, true);
NOW = 0; app.start();
check("Lap enabled while running", elements.lap.disabled, false);
check("Reset disabled while running", elements.reset.disabled, true);
app.pause();
check("Reset stays disabled when no time has elapsed", elements.reset.disabled, true);
app.start();
NOW = 3000; app.pause();
check("Reset enabled once time is on the clock", elements.reset.disabled, false);

// ---------------- theme ----------------
// The stylesheet resolves day vs night from the system preference on its own,
// so "no data-theme attribute" is the meaningful follow-the-system state,
// not a bug to be papered over at startup.

group("Day / night theme");
check("no override stamped when nothing is stored", root.dataset.theme, undefined);
check("falls back to the system theme", app.currentTheme(), "night");
check("button offers the opposite theme", elements.theme.attrs["aria-label"], "Switch to day theme");
check("button icon state matches the current theme", elements.theme.dataset.theme, "night");

app.toggleTheme();
check("toggle switches to day", app.currentTheme(), "day");
check("day is stamped on the root element", root.dataset.theme, "day");
check("choice is persisted", store.get("stopwatch:theme"), "day");
check("button now offers night", elements.theme.attrs["aria-label"], "Switch to night theme");

app.toggleTheme();
check("toggle switches back to night", app.currentTheme(), "night");
check("night is persisted too", store.get("stopwatch:theme"), "night");

group("Theme follows the system until overridden");
delete root.dataset.theme;
media.matches = true;
check("light system resolves to day", app.systemTheme(), "day");
check("current theme follows it with no override", app.currentTheme(), "day");
app.applyTheme("night");
check("explicit night outranks a light system", app.currentTheme(), "night");
media.matches = false;
delete root.dataset.theme;

group("Stored theme is validated and storage failures are survivable");
store.set("stopwatch:theme", "chartreuse");
check("an unknown stored value is rejected", app.resolveStoredTheme(), null);
store.set("stopwatch:theme", "day");
check("a known stored value is accepted", app.resolveStoredTheme(), "day");
store.throws = true;
check("a throwing storage reads as no preference", app.readStoredTheme(), null);
check("and does not break resolution", app.resolveStoredTheme(), null);
app.toggleTheme();
check("toggling still works without storage", app.currentTheme(), "day");
store.throws = false;

group("Theme shortcut");
delete root.dataset.theme;
keydown.fn({ key: "t", code: "KeyT", target: globalThis.document, preventDefault() {} });
check("T toggles the theme", app.currentTheme(), "day");
keydown.fn({ key: "t", code: "KeyT", target: focused, preventDefault() {} });
check("T works with a button focused", app.currentTheme(), "night");
keydown.fn({ key: "t", code: "KeyT", target: focused, ctrlKey: true, preventDefault() {} });
check("Ctrl+T is left to the browser", app.currentTheme(), "night");

group("Theme changes do not disturb the clock");
app.reset();
NOW = 0; app.start();
NOW = 2500; app.addLap();
app.toggleTheme();
NOW = 4000;
check("clock keeps running across a theme switch", app.elapsed(), 4000);
check("laps survive a theme switch", app.laps().length, 1);
app.reset();

// ---------------- result ----------------

console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
