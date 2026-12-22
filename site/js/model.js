/* Ambler, one state for the whole page. The arithmetic lives in core.js, nothing is computed twice.

   state   { widthFt, walkSec, handSec, bufferSec, person }
   person  { kind: "group", id }  or  { kind: "timed", fps, label }
           The label is for this screen only: it never goes into the address or the letter.

   Every answer is { ok: true, ... } or { ok: false, field, message }. The message is ready to show. Never NaN.
   Every moment is the moment a FOOT IS ALREADY ON THE ROAD. No second is added for the first step. */
import { groups, defaults, rule, shareLateAt, neededFlash, outcome, FT_TO_M, DISCLAIMER } from "../../core/core.js";
import { letter } from "../../core/letter.js";
import { COPY, FORMAT, inHundred } from "./copy.js";

const fail = (field, message) => ({ ok: false, field, message });
const round = (x, k) => Math.round(x * k) / k;

/* For lists of people. main groups first. fps is the average pace of the group. */
export const people = Object.freeze([...groups].sort((a, b) => Number(b.main) - Number(a.main)).map((g) => Object.freeze({
  id: g.id, label: g.label, main: g.main, fps: g.meanMps / FT_TO_M, sdMps: g.sdMps, sdDerived: g.sdDerived, source: g.source, note: g.note
})));
const byId = new Map(people.map((p) => [p.id, p]));

/* ---------- the example ---------- */
export const RUTH = Object.freeze({ kind: "group", id: "women65" }); // fictional, walks at the average of this group
export const ADULT_ID = "men50"; // the faster group Ruth is compared with
export const EXAMPLE = Object.freeze({
  widthFt: defaults.widthFt, walkSec: defaults.walkSec, handSec: rule(defaults.widthFt).clearanceSec, bufferSec: defaults.bufferSec, person: RUTH
});

/* ---------- checks ---------- */
export const LIMITS = Object.freeze({
  widthFt: [6, 300], walkSec: [1, 300], handSec: [0, 300], bufferSec: [0, 30], fps: [0.3, 8], walkFeet: [6, 200], tapSec: [2, 300]
});
const NAMES = { widthFt: ["The street width", " ft"], walkSec: ["WALK", " seconds"], handSec: ["The flashing hand", " seconds"], bufferSec: ["The steady hand", " seconds"], fps: ["The pace", " ft/s"] };
/* A number, or typed text such as "48" or "14.5". Anything else is NaN. */
const read = (v) => (typeof v === "number" ? v : typeof v === "string" && /^\s*(\d{1,6}(\.\d{0,6})?|\.\d{1,6})\s*$/.test(v) ? Number(v) : NaN);
function field(name, v) {
  const [title, unit] = NAMES[name], [lo, hi] = LIMITS[name], x = read(v);
  if (!Number.isFinite(x)) return fail(name, `${title} needs a plain number, for example ${{ widthFt: 48, walkSec: 7, handSec: 14, bufferSec: 3, fps: 2.5 }[name]}.`);
  const value = round(x, name === "fps" ? 1000 : 100);
  if (value < lo || value > hi) return fail(name, `${title} must be between ${lo} and ${hi}${unit}.`);
  return { ok: true, value };
}
function personOf(p) {
  if (p === null || typeof p !== "object") return fail("person", "Choose a group, or time one person.");
  if (p.kind === "group") return byId.has(p.id) ? { ok: true, value: Object.freeze({ kind: "group", id: p.id }) } : fail("person", "Choose a group from the list.");
  if (p.kind !== "timed") return fail("person", "Choose a group, or time one person.");
  const f = field("fps", p.fps);
  if (!f.ok) return f;
  const label = typeof p.label === "string" ? p.label.replace(/[\p{Cc}\p{Cf}\s]+/gu, " ").trim().slice(0, 40) : "";
  return { ok: true, value: Object.freeze({ kind: "timed", fps: f.value, label: label || COPY.timedLabel }) };
}
/* Checks a whole state and returns it clean: { ok: true, state }. */
export function checkState(s) {
  if (s === null || typeof s !== "object") return fail("state", "Fill in the crosswalk first.");
  const out = {};
  for (const name of ["widthFt", "walkSec", "handSec", "bufferSec"]) { const r = field(name, s[name]); if (!r.ok) return r; out[name] = r.value; }
  const p = personOf(s.person);
  if (!p.ok) return p;
  return { ok: true, state: Object.freeze({ ...out, person: p.value }) };
}

/* ---------- the address: ?w=48&walk=7&hand=14&buf=3&p=women65 or &fps=2.4 ---------- */
const KEYS = { widthFt: "w", walkSec: "walk", handSec: "hand", bufferSec: "buf" };
/* eg=w,walk,hand,fps names the numbers that are still the example's, so a shared or reloaded example stays one.
   Takes "?w=48&..." and always returns a usable state. A bad or missing piece becomes the example's piece.
   ignored: the keys that were given but not usable. dropped: the same as { field: what is wrong }.
   madeUp: fields that nobody entered. */
export function stateFromQuery(query) {
  const q = new URLSearchParams(typeof query === "string" ? query : ""), out = {}, ignored = [], dropped = {}, eg = new Set((q.get("eg") ?? "").split(","));
  const made = [];
  for (const [name, key] of Object.entries(KEYS)) {
    const r = q.has(key) ? field(name, q.get(key)) : null;
    if (r && !r.ok) { ignored.push(key); dropped[name] = r.message; }
    if (!r?.ok || eg.has(key)) made.push(name);
    out[name] = r?.ok ? r.value : EXAMPLE[name];
  }
  const timed = q.has("fps") ? personOf({ kind: "timed", fps: q.get("fps") }) : null;
  const group = q.has("p") ? personOf({ kind: "group", id: q.get("p") }) : null;
  if (timed && !timed.ok) { ignored.push("fps"); dropped.person = timed.message; }
  if (group && !group.ok) { ignored.push("p"); if (!timed?.ok) dropped.person = "The group of walkers is not on our list."; }
  out.person = timed?.ok ? timed.value : group?.ok ? group.value : EXAMPLE.person;
  if (timed?.ok && eg.has("fps")) made.push("person");
  return { state: Object.freeze(out), ignored, dropped, madeUp: made.filter((k) => k !== "bufferSec") };
}
export function queryFromState(s, made = []) {
  const q = new URLSearchParams();
  for (const [name, key] of Object.entries(KEYS)) q.set(key, String(s[name]));
  if (s.person.kind === "timed") q.set("fps", String(s.person.fps)); else q.set("p", s.person.id);
  if (made.length) q.set("eg", made.map((k) => KEYS[k] ?? "fps").join(","));
  return `?${q}`;
}
const page = typeof window === "undefined" ? null : window;
function writeAddress() {
  if (!page) return;
  const url = new URL(page.location.href), ours = new URLSearchParams(addressNow());
  for (const key of [...Object.values(KEYS), "p", "fps", "eg"]) url.searchParams.delete(key);
  for (const [k, v] of ours) url.searchParams.set(k, v);
  try { page.history.replaceState(page.history.state, "", url); } catch { /* a file opened from disk: the page still works */ }
}

/* Browsers refuse too many address changes in a row (a slider), so only the last one is written. */
let timer = 0;
const saveAddress = () => { if (page) { clearTimeout(timer); timer = setTimeout(writeAddress, 150); } };

/* ---------- state ---------- */
const opened = stateFromQuery(page?.location.search);
let state = opened.state;
const dropped = new Map(Object.entries(opened.dropped));

/* Which numbers are made up: still the example's, entered by nobody. "widthFt", "walkSec", "handSec", and "person"
   for the timed pace of the example's walker. setState counts what it is given as entered by a person, with two
   exceptions: a patch with the whole example street in it (the "Try the example" button), and the pace of the
   example's walker when it comes back. */
const STREET = ["widthFt", "walkSec", "handSec"];
const made = new Set(opened.madeUp);
let borrowed = made.has("person") ? state.person.fps : null; // the pace of the example's walker
const isStreet = (s) => [...STREET, "bufferSec"].every((k) => s[k] === EXAMPLE[k]);
function track(patch, next) {
  for (const k of Object.keys(patch)) dropped.delete(k);
  if ([...STREET, "bufferSec"].every((k) => k in patch) && isStreet(next)) {
    for (const k of STREET) made.add(k);
    borrowed = next.person.kind === "timed" ? next.person.fps : null;
  } else for (const k of STREET) if (k in patch) made.delete(k);
  if (next.person.kind === "timed" && next.person.fps === borrowed) made.add("person"); else made.delete("person");
}
const madeUpIn = (s) => (s === state || queryFromState(s) === queryFromState(state) ? [...STREET, "person"].filter((k) => made.has(k)) : isStreet(s) ? [...STREET] : []);
const addressNow = () => queryFromState(state, madeUpIn(state));
/* The person says "yes, these are my numbers" without typing them again: confirmNumbers("walkSec", "handSec").
   Without names: all of them. Call confirmNumbers("person") when a walk was really timed: its pace may happen to
   equal the example's. */
export function confirmNumbers(...names) {
  for (const k of names.length ? names : [...STREET, "person"]) { made.delete(k); if (k === "person") borrowed = null; }
  saveAddress();
}
/* A sentence for a link with unusable pieces, "" if there is nothing to say. It gets shorter as the person
   enters those numbers, so ask again at every render. Plain text. */
export function linkNotice() {
  if (!dropped.size) return "";
  const now = { widthFt: `${state.widthFt} ft`, walkSec: `${state.walkSec} s of WALK`, handSec: `${state.handSec} s of flashing hand`, bufferSec: `${state.bufferSec} s of steady hand`,
    person: state.person.kind === "group" ? `the group “${byId.get(state.person.id).label}”` : "the timed pace" };
  return `Part of this link could not be used. ${[...dropped].map(([k, why]) => `${why} Shown instead: ${now[k]}.`).join(" ")}`;
}
const listeners = new Set();
export const getState = () => state;
/* setState({ widthFt: 60 }) changes only what is given. On an error nothing changes. Typed text is accepted. */
export function setState(patch) {
  const r = checkState({ ...state, ...patch });
  if (!r.ok) return r;
  track(patch, r.state);
  state = r.state;
  saveAddress();
  for (const fn of [...listeners]) fn(state);
  return { ok: true };
}
/* fn(state) runs after every successful setState, not at once. Returns the function that stops it. */
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
/* The full link to this street, for a "copy link" button. */
export const shareLink = () => (page ? new URL(addressNow(), page.location.origin + page.location.pathname).href : addressNow());

/* ---------- the answer ---------- */
/* fps             the pace used: the average of the group, or the timed person's own
   feetAtEnd       how far they are when time is up, stepping off in the last instant of WALK
   shortFt         feet still to go at that moment, 0 if across
   lateSec         seconds they are late by, 0 if across; spareSec is the opposite
   lastSafeStepSec the latest start that still fits the time, in seconds after WALK lights. An estimate made
                   afterwards, not advice: never show it as "safe".
                   Never later than the end of WALK. null: at this pace even the first instant is too late.
                   When you print it, round DOWN: FORMAT.latest(x) from copy.js.
   across          true if they make it from the last instant of WALK
   shares          share late, 0 to 1, stepping off as WALK lights (atStart) and as it ends (atEnd).
                   The chosen group has chosen: true. Empty for a timed person: one person has no share.
   neededHandSec   flashing hand that would be enough from the last instant of WALK, whole seconds:
                   for a group so that at most 5 in 100 are late, for a timed person so that they make it
   designHandSec   width / 3.5 ft/s, rounded up, steady hand on top
   minHandSec      the same with the steady hand counted in: the shortest hand the usual calculation allows
   endSec          WALK + flashing hand + steady hand
   asWalkLights    { feetAtEnd, shortFt, lateSec, across }: the same person stepping off as WALK lights.
                   Everything above is for the last instant of WALK. Next to a number always say which start it is:
                   shortfallText(r) does.
   madeUp          the numbers nobody entered: any of "widthFt", "walkSec", "handSec", "person". [] = all real
   example         true if the whole street is the example's: write "Example street", not "Your street" */
export function result(input = state) {
  const c = checkState(input);
  if (!c.ok) return c;
  const { widthFt, walkSec, handSec, bufferSec, person } = c.state;
  const timed = person.kind === "timed", fps = timed ? person.fps : byId.get(person.id).fps;
  const signal = { widthFt, walkSec, flashSec: handSec, bufferSec };
  const [first, last] = ["walkStart", "walkEnd"].map((when) => outcome({ speedFps: fps }, widthFt, walkSec, handSec, bufferSec, when)), madeUp = madeUpIn(c.state);
  const usual = rule(widthFt, { bufferSec }), crossingSec = widthFt / fps, leftSec = handSec + bufferSec, latest = walkSec + leftSec - crossingSec;
  return {
    ok: true, fps, feetAtEnd: widthFt - last.feetLeft, shortFt: last.feetLeft, lateSec: last.secondsShort,
    spareSec: last.across ? Math.max(0, leftSec - crossingSec) : 0, across: last.across,
    lastSafeStepSec: last.across ? walkSec : latest < 0 ? null : latest,
    shares: timed ? [] : people.filter((g) => g.main || g.id === person.id).map((g) => ({
      id: g.id, label: g.label, chosen: g.id === person.id, atStart: shareLateAt(g.id, signal, "walkStart").share, atEnd: shareLateAt(g.id, signal, "walkEnd").share
    })),
    neededHandSec: timed ? Math.max(0, Math.ceil(crossingSec - bufferSec - 1e-9)) : neededFlash(person.id, signal, "walkEnd").flashSec,
    designHandSec: usual.clearanceSec, minHandSec: usual.flashMinSec,
    crossingSec, endSec: walkSec + leftSec,
    asWalkLights: { feetAtEnd: widthFt - first.feetLeft, shortFt: first.feetLeft, lateSec: first.secondsShort, across: first.across },
    madeUp, example: STREET.every((k) => madeUp.includes(k))
  };
}
/* "18.7 ft short when stepping off as WALK ends, and 3.9 ft short even as WALK lights" */
export function shortfallText(r) {
  if (r.across) return `across with ${FORMAT.secShort(r.spareSec)} to spare when stepping off as WALK ends`;
  return `${FORMAT.feetShort(r.shortFt)} short when stepping off as WALK ends${r.asWalkLights.across ? "" : `, and ${FORMAT.feetShort(r.asWalkLights.shortFt)} short even as WALK lights`}`;
}

/* ---------- the stopwatch ---------- */
/* Three taps in MILLISECONDS, straight from performance.now() or Date.now():
   WALK lit, the hand began to flash, the hand stopped flashing. */
export function signalFromTaps(taps) {
  if (!Array.isArray(taps) || taps.length < 3 || taps.slice(0, 3).some((t) => typeof t !== "number" || !Number.isFinite(t))) return fail("taps", "Three taps are needed: WALK lights, the hand starts flashing, the hand stops flashing.");
  const [a, b, c] = taps, walkSec = round((b - a) / 1000, 10), handSec = round((c - b) / 1000, 10), [lo, hi] = LIMITS.tapSec;
  if (b <= a || c <= b) return fail("taps", "The taps are out of order. Start again when WALK lights.");
  if (walkSec < lo) return fail("walkSec", `WALK lasted only ${walkSec} seconds by these taps. Start again when WALK lights.`);
  if (handSec < lo) return fail("handSec", `The flashing hand lasted only ${handSec} seconds by these taps. Start again when WALK lights.`);
  if (walkSec > hi) return fail("walkSec", "WALK lasted more than 5 minutes by these taps. Start again when WALK lights.");
  if (handSec > hi) return fail("handSec", "The flashing hand lasted more than 5 minutes by these taps. Start again when WALK lights.");
  return { ok: true, walkSec, handSec };
}
/* paceFromWalk(20, 7.6): feet walked and seconds taken. */
export function paceFromWalk(feet, seconds) {
  const f = read(feet), s = read(seconds), [lo, hi] = LIMITS.walkFeet, [slow, fast] = LIMITS.fps;
  if (!Number.isFinite(f)) return fail("feet", "The distance needs a plain number of feet, for example 20.");
  if (f < lo || f > hi) return fail("feet", `The distance must be between ${lo} and ${hi} ft.`);
  if (!Number.isFinite(s) || s <= 0) return fail("seconds", "Start the watch, walk the distance, then stop it.");
  const fps = round(f / s, 1000);
  if (fps > fast) return fail("seconds", "That is faster than a walk. Time it again at a usual pace.");
  if (fps < slow) return fail("seconds", "That is very slow, maybe the watch kept running. Time it again.");
  return { ok: true, fps };
}

/* One value from 1 to 3 tries, in seconds: median([7, 7.2, 12]) -> { ok, value: 7.2, min: 7, max: 12, n: 3 }.
   With three tries one slip does not matter. With two the value is their average, so if min and max are
   far apart ask for a third. Use it on each part: median(tries.map((t) => t.walkSec)). */
export function median(attempts) {
  if (!Array.isArray(attempts) || !attempts.length) return fail("attempts", "Time it at least once.");
  if (attempts.length > 3) return fail("attempts", "Three tries are enough. Remove one first.");
  const v = Array.from(attempts, read).sort((a, b) => a - b), n = v.length;
  if (v.some((x) => !Number.isFinite(x) || x <= 0)) return fail("attempts", "One of the tries has no usable time. Take it again.");
  return { ok: true, value: round((v[(n - 1) >> 1] + v[n >> 1]) / 2, 1000), min: v[0], max: v[n - 1], n };
}

/* ---------- the letter ---------- */
/* details, all optional: { street, cross, city, direction, observedAt, cycles, signalTries, walks, widthMethod, sender }.
   observedAt: free text or the value of a date field. cycles: how many signal cycles were timed.
   signalTries, walks: stopwatch tries behind the signal times and behind the pace.
   -> { ok, subject, body, missing, notice, madeUp, example }
   missing lists "street" and "city" while they are empty.
   notice is "" for a real letter. Otherwise it is the warning the body opens with: some numbers are the example's
   (madeUp, as in result). Show it next to the letter too, above all when only a part of the letter is visible. */
export function letterParts(input = state, details = {}) {
  const c = checkState(input);
  if (!c.ok) return c;
  const { widthFt, walkSec, handSec, bufferSec, person } = c.state, { street, cross, city, direction, observedAt, cycles, signalTries, walks, widthMethod, sender } = details ?? {};
  const madeUp = madeUpIn(c.state), r = letter({
    street, cross, city, direction, observedAt, cycles, signalTries, walks, widthMethod, sender, widthFt, walkSec, flashSec: handSec, bufferSec: bufferSec === defaults.bufferSec ? undefined : bufferSec,
    ...(person.kind === "timed" ? { timedFps: person.fps } : { group: person.id }),
    madeUp: madeUp.map((k) => (k === "handSec" ? "flashSec" : k))
  });
  return r.ok ? { ...r, madeUp, example: STREET.every((k) => madeUp.includes(k)) } : r;
}
/* One string, subject first. If something is wrong, the string is the message that says what. */
export function letterText(input = state, details = {}) {
  const r = letterParts(input, details);
  return r.ok ? `Subject: ${r.subject}\n\n${r.body}` : r.message;
}

/* ---------- numbers for the text ---------- */
export { inHundred }; // the one rule, from core/format.js
/* The example in words-ready strings. In HTML parts write {{ruthShortFt}}: the build puts the number in. */
export function facts() {
  const n1 = FORMAT.num;
  const r = result(EXAMPLE), s = Object.fromEntries(r.shares.map((x) => [x.id, x])), E = EXAMPLE;
  return {
    widthFt: n1(E.widthFt), walkSec: n1(E.walkSec), handSec: n1(E.handSec), bufferSec: n1(E.bufferSec), endSec: n1(r.endSec), leftSec: n1(E.handSec + E.bufferSec),
    ruthFps: n1(r.fps), ruthFeetAtEnd: n1(r.feetAtEnd), ruthShortFt: n1(r.shortFt), ruthLateSec: n1(r.lateSec), ruthLastSafeStepSec: n1(Math.floor(r.lastSafeStepSec * 10 + 1e-9) / 10),
    womenAtStart: inHundred(s.women65.atStart), womenAtEnd: inHundred(s.women65.atEnd), menAtStart: inHundred(s[ADULT_ID].atStart), menAtEnd: inHundred(s[ADULT_ID].atEnd),
    neededHandSec: n1(r.neededHandSec), designHandSec: n1(r.designHandSec), minHandSec: n1(r.minHandSec)
  };
}
export { DISCLAIMER };
