/* Section #check: time your own crosswalk and your own person, read the answer, take the letter.
   All arithmetic is in model.js. Here: two stopwatches, the fields, the picture and the words. */
import { getState, setState, subscribe, result, signalFromTaps, paceFromWalk, median, letterText, people, EXAMPLE, RUTH, LIMITS, stateFromQuery, queryFromState, shareLink, confirmNumbers, shortfallText } from "./model.js";
import { COPY, FORMAT, estimateTimed, valueUsed } from "./copy.js";
import { letter as draft } from "../../core/letter.js";
import { Street, Signal } from "./street.js";

const $ = (id) => document.getElementById("ck-" + id);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const n1 = FORMAT.num, feet = FORMAT.feetShort, sec = FORMAT.secShort;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
/* build an element from strings and nodes; names typed by people go in as text only */
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };

$("split").hidden = false; // nothing in the section works without this script, so the page keeps it out of sight until now

/* ---------- the stopwatch ---------- */
/* Remembers both clocks: performance.now() is steady, Date.now() keeps going while a phone sleeps. */
const stamp = (at = performance.now()) => { const now = performance.now(), p = at > 0 && at <= now ? at : now; return { p, d: Date.now() - (now - p) }; };
function between(a, b) { const p = b.p - a.p, d = b.d - a.d; return d - p > 1000 ? { ms: d, slept: true } : { ms: p, slept: false }; }

/* One try = o.steps taps. Up to three tries; o.finish(tries) uses the middle one (of two: their average). One try is enough to go on. */
const TRIES = 3;
function stopwatch(root, o) {
  const $$ = (s) => root.querySelector(s), tap = $$(".ck-tap"), say = $$(".ck-do"), clock = $$(".ck-clock"), note = $$(".ck-note"), place = root.closest("section"), undo = place.querySelector(".ck-undo"), again = place.querySelector(".ck-again");
  const led = Signal($$(".ck-led canvas"), o.led);
  let taps = [], tries = [], pressed = null, raf = 0, lock = null, blocked = 0, failed = false;
  const running = () => taps.length > 0 && taps.length < o.steps, full = () => taps.length === o.steps;
  const times = () => taps.map((t) => between(taps[0], t).ms);
  const tell = (text, bad = false) => { note.textContent = text; note.classList.toggle("bad", bad); };

  function paint() {
    const k = taps.length, icon = o.icons[Math.min(k, o.steps - 1)];
    tap.dataset.state = k === 0 ? "ready" : running() ? "run" : "done";
    tap.setAttribute("aria-disabled", String(full()));
    led(icon.slice(0, 1), null, true);
    say.textContent = !full() ? o.say(k) : failed ? "That try did not work" : o.done(tries);
    undo.hidden = k === 0; again.hidden = k === 0 && !tries.length;
    again.textContent = running() ? "Drop this try" : k === 0 ? "Keep what I have" : failed || tries.length < TRIES ? "Time it again" : "Start over";
    if (k === 0) clock.textContent = "";
    place.classList.toggle("is-timing", running()); place.classList.toggle("is-busy", k > 0);
    cancelAnimationFrame(raf); clearTimeout(raf);
    o.turn?.(running()); if (running()) tick();
  }
  function tick() {
    const now = stamp(), last = taps[taps.length - 1];
    clock.textContent = `${(between(last, now).ms / 1000).toFixed(1)} s`;
    if (o.icons[taps.length] === "h-flash" && !calm.matches) led("h", null, (now.p / 1000) % 1 < 0.62);
    o.draw?.([...times(), between(taps[0], now).ms]);
    raf = calm.matches ? setTimeout(tick, 250) : requestAnimationFrame(tick);
  }
  async function awake() { // keep the screen on while timing; the clock does not depend on it
    try { if (running()) lock ??= await navigator.wakeLock?.request("screen"); } catch { lock = null; }
    if (lock && !running()) { const l = lock; lock = null; l.release().catch(() => {}); }
  }
  function hit(at) {
    if (full()) { if (performance.now() > blocked) tell(""); return; }
    if (taps.length && between(taps[taps.length - 1], at).ms < o.gap) { tell("Extra tap ignored."); return; }
    taps.push(at); navigator.vibrate?.(35);
    tap.classList.remove("hit"); void tap.offsetWidth; tap.classList.add("hit");
    if (!full()) tell("");
    else {
      blocked = performance.now() + 1500;
      const slept = taps.some((t, i) => i && between(taps[i - 1], t).slept), r = o.check(times());
      failed = !r.ok;
      if (failed) tell(r.message, true);
      else { tries.push(r); const s = o.finish(tries); if (!s.ok) tell(s.message, true); else { tell((slept ? "The screen slept while the watch ran; the time is kept, but look it over. " : "") + o.spread(tries)); o.moved(); } }
    }
    awake(); paint();
  }
  // The moment is the finger going down, the tap counts when it comes up: scrolling over the button does nothing.
  tap.addEventListener("pointerdown", (e) => { if (e.isPrimary && !e.button) pressed = stamp(e.timeStamp); });
  tap.addEventListener("pointercancel", () => (pressed = null));
  tap.addEventListener("keydown", (e) => { if (e.key !== "Enter" && e.key !== " ") return; if (e.repeat) e.preventDefault(); else pressed = stamp(e.timeStamp); });
  tap.addEventListener("contextmenu", (e) => e.preventDefault());
  tap.addEventListener("click", () => { const at = pressed ?? stamp(); pressed = null; hit(at); });
  const settle = () => { awake(); paint(); tap.focus({ preventScroll: true }); };
  const shelve = () => { taps = []; for (let i = 0; i < o.steps; i++) taps.push({ p: i, d: i }); failed = false; tell(o.spread(tries)); }; // back to the finished tries
  undo.onclick = () => {
    if (full() && !failed) { tries.pop(); if (tries.length) o.finish(tries); }
    failed = false; taps = taps.slice(0, -1);
    tell(taps.length ? "Last tap removed." : ""); settle();
  };
  again.onclick = () => {
    if (running() || !taps.length) { if (tries.length) shelve(); else { taps = []; tell(""); } }
    else { if (!failed && tries.length >= TRIES) tries = []; taps = []; failed = false; tell(tries.length ? `Try ${tries.length + 1} of ${TRIES}` : ""); }
    settle();
  };
  document.addEventListener("visibilitychange", () => { if (!document.hidden && running()) { lock = null; awake(); paint(); } });
  paint();
  return { paint, count: () => tries.length, clear() { if (running()) return; taps = []; tries = []; failed = false; tell(""); paint(); } };
}

/* ---------- a strip of seconds: one bar = one second ---------- */
/* parts: [{ sec, cls }]. total is what the full width stands for. */
function strip(box, parts, total) {
  let track = box.querySelector(".ck-track");
  if (!track) box.prepend(track = el("span", "ck-track"));
  box.style.setProperty("--n", total / (total > 60 ? 5 : 1));
  while (track.children.length < parts.length) track.append(el("i"));
  [...track.children].forEach((c, i) => { const p = parts[i]; c.className = p?.cls ?? ""; c.style.width = `${p ? Math.max(0, p.sec / total) * 100 : 0}%`; });
}

/* ---------- what the visitor has given ---------- */
/* The state always holds some number, the example's at first. Only what is in `given` is the visitor's (or came in a link):
   nothing else is shown as theirs, and there is no answer until all three steps have their numbers. */
const NEEDS = { signal: ["walkSec", "handSec"], street: ["widthFt"], person: ["person"] }, STEPS = Object.keys(NEEDS);
const given = new Set(), wrong = new Map(); // wrong: field -> message
const isDone = (n) => NEEDS[n].every((k) => given.has(k) && !wrong.has(k)) && !(n === "person" && wrong.has("pace"));
const ready = () => STEPS.every(isDone);
/* Until the visitor gives a first number or a first tap, the section shows a finished example of its own: Sam.
   The shared state is not touched by it, so the first screen keeps its Ruth. */
const SAM = Object.freeze({ ...EXAMPLE, person: Object.freeze({ kind: "timed", fps: 2.5, label: "Sam" }) }); // 20 ft in 8 s
let timing = false, dropped = {}; // timing: the first watch is running. dropped: what a link got wrong, field -> why
const sample = () => !given.size && !wrong.size && !timing && !Object.keys(dropped).length;
const answered = () => ready() || sample(), seen = () => (sample() ? SAM : getState());
const give = (key, on = true) => { if (on) given.add(key); else given.delete(key); };

/* ---------- fields ---------- */
const errors = { walkSec: "e1", handSec: "e1", widthFt: "e2", pace: "e3" };
const waits = { walkSec: "the WALK seconds", handSec: "the flashing hand seconds", widthFt: "the street width", pace: "the seconds of their walk", person: "the person" };
const typed = (v) => v.trim().replace(/\s*(ft|feet|s|sec|seconds?)\.?$/i, "").replace(/^(\d+),(\d+)$/, "$1.$2");
const stepOf = (node) => node.closest("#ck-steps section").id.slice(3);
function mark(key, input, message) {
  if (message) wrong.set(key, message); else wrong.delete(key);
  if (input) input.setAttribute("aria-invalid", String(!!message));
  const box = errors[key]; $(box).textContent = [...wrong].find(([k]) => errors[k] === box)?.[1] ?? "";
}
const plain = [...document.querySelectorAll("#check [data-k]")], auto = {}; // auto: how the width was found, for the letter
function take(input, final) {
  const key = input.dataset.k, r = setState({ [key]: typed(input.value) }), blank = !input.value.trim();
  if (!r.ok && !final && !wrong.has(key) && !blank) return false; // still typing
  give(key, r.ok); mark(key, input, r.ok ? "" : blank ? `Enter ${waits[key]}.` : r.message); render();
  return r.ok;
}
for (const input of plain) {
  input.addEventListener("input", () => { if (input.id === "ck-width") laneNote(0); else { signalWatch.clear(); $("lwhen").value = ""; } take(input, false); });
  input.addEventListener("change", () => { if (take(input, true) && isDone(stepOf(input))) soon(stepOf(input), 1600); }); // a good last number is the end of the step
}
for (const input of document.querySelectorAll("#ck-steps input")) {
  input.addEventListener("focus", () => input.select());
  input.addEventListener("keydown", (e) => { if (e.key !== "Enter") return;
    input.dispatchEvent(new Event("change")); const n = stepOf(input);
    if (input.id === "ck-walk" && !given.has("handSec")) $("hand").focus(); else if (isDone(n) && !wrong.size && input.id !== "ck-who") forward(n, true); });
}
function laneNote(k) {
  document.querySelectorAll("#check [data-lanes]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.lanes === k)));
  $("lanehelp").textContent = k ? `A guess: it could be ${k * 10} to ${k * 12} ft.` : ""; // a lane is 10 to 12 ft
  auto.widthMethod = k ? "estimated by counting lanes" : undefined;
}
document.querySelectorAll("#check [data-lanes]").forEach((b) => (b.onclick = () => {
  const k = +b.dataset.lanes; mark("widthFt", $("width"), ""); laneNote(k); setState({ widthFt: k * 11 }); $("width").value = k * 11; give("widthFt"); render(); soon("street");
}));

/* ---------- one step at a time, each in the place of the last ---------- */
const smooth = () => (calm.matches ? "auto" : "smooth"), narrow = () => matchMedia("(max-width:56.25em)").matches;
let started = false, current = "signal", moving = 0; // null: all three are done and the answer has the page
const after = (n) => STEPS.slice(STEPS.indexOf(n) + 1).find((x) => !isDone(x)) ?? null;
function stage() {
  $("split").classList.toggle("is-part", !answered()); $("split").classList.toggle("is-shut", current === null); $("steps").hidden = current === null;
  for (const n of STEPS) {
    const b = document.querySelector(`#check [data-to=${n}]`), next = $(n).querySelector(".ck-next");
    $(n).hidden = n !== current; $(n).classList.toggle("is-done", isDone(n)); next.textContent = after(n) ? "Next" : "See the answer";
    b.classList.toggle("is-done", isDone(n)); b.disabled = !isDone(n) || n === current; if (n === current) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
  }
}
function open(name, focus) {
  clearTimeout(moving); current = name;
  if (name && isDone(name)) { // numbers that no watch of ours has measured: show them where they can be read
    const timed = getState().person.kind === "timed";
    if (name === "signal" && !signalWatch.count()) way(name, "type"); if (name === "person") way(name, !timed ? "group" : watch.count() ? "watch" : "type");
  }
  render();
  if (name && focus) $(name).querySelector("h3").focus({ preventScroll: true });
  if (name && $("steps").getBoundingClientRect().top < 0) $("steps").scrollIntoView({ behavior: smooth(), block: "start" });
}
function forward(from, byHand) { // to the next step that has no answer yet, or to the result
  const to = after(from), inside = byHand || $(from).contains(document.activeElement);
  open(to, inside); if (!to) showAnswer(inside);
}
function showAnswer(focus) { if (focus) $("answer").focus({ preventScroll: true }); $("answer").scrollIntoView({ behavior: smooth(), block: "start" }); }
/* After a measurement the page moves on by itself. Any touch or key inside the step cancels that. */
const soon = (from, ms = 3200) => {
  clearTimeout(moving);
  moving = setTimeout(() => { const a = document.activeElement; if (current === from && !wrong.size && (a === document.body || $(from).contains(a))) forward(from); }, ms);
};
/* The ways to give one step: "watch", "type" and, for the person, "group". */
function way(n, mode) {
  for (const e of $(n).querySelectorAll("[data-mode]")) e.hidden = !e.dataset.mode.split(" ").includes(mode);
  for (const b of $(n).querySelectorAll("[data-way]")) b.hidden = b.dataset.way === mode;
}
for (const n of STEPS) {
  $(n).querySelector(".ck-next").onclick = () => forward(n, true);
  document.querySelector(`#check [data-to=${n}]`).onclick = () => open(n, true);
  for (const type of ["pointerdown", "keydown", "focusin"]) $(n).addEventListener(type, () => clearTimeout(moving));
  for (const b of $(n).querySelectorAll("[data-way]")) b.onclick = () => {
    const mode = b.dataset.way; way(n, mode);
    if (n === "person") { mark("pace", null, ""); if (mode === "group") pickGroup(); else if (pace) choose(usePace); else { give("person", false); render(); } }
    $(n).querySelector(`[data-mode="${mode}"] :is(input,select,.ck-tap)`).focus();
  };
}

/* ---------- step 1: the signal ---------- */
const says = ["Tap when WALK lights up", "Tap when the hand starts flashing", "Tap when the hand stops flashing"];
const middle = (tries, key) => median(tries.map((r) => r[key])), listed = (tries, key) => tries.map((r) => n1(r[key])).join(", ");
const third = (list) => (list.some((m) => m.n === 2 && m.max - m.min > 1.5) ? " They differ, so take a third." : "");
const signalWatch = stopwatch($("t1"), {
  steps: 3, gap: 1500, led: 6, icons: ["w", "h-flash", "h"],
  say: (k) => says[k],
  done: (tries) => `WALK ${Math.round(middle(tries, "walkSec").value)} s, flashing hand ${Math.round(middle(tries, "handSec").value)} s`,
  spread: (tries) => (tries.length === 1 ? "" : `WALK ${listed(tries, "walkSec")} s, flashing hand ${listed(tries, "handSec")} s: ${valueUsed(tries.length)}.${third([middle(tries, "walkSec"), middle(tries, "handSec")])}`),
  turn(on) { if (on !== timing) { timing = on; if (started) render(); } },
  draw([, a, b = a]) { // the seconds of the visitor's own signal grow while the watch runs
    if (given.size) return;
    strip(bar, [{ sec: a / 1000, cls: "b-walk" }, { sec: 0 }, { sec: (b - a) / 1000, cls: "b-hand" }], Math.max(24, Math.ceil(b / 1000)));
  },
  check: signalFromTaps, moved: () => soon("signal"),
  finish(tries) { // thumbs are off by a few tenths, so the middle value goes in as whole seconds
    for (const k of ["walkSec", "handSec"]) mark(k, plain.find((i) => i.dataset.k === k), "");
    const s = setState({ walkSec: Math.round(middle(tries, "walkSec").value), handSec: Math.round(middle(tries, "handSec").value) });
    if (s.ok) { give("walkSec"); give("handSec"); $("lwhen").value = new Date().toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }); }
    render(); return s;
  }
});

/* ---------- step 3: the person ---------- */
let pace = null; // the timed pace, kept while a group is being looked at
const who = () => $("who").value.replace(/\s+/g, " ").trim();
const usePace = () => pace && setState({ person: { kind: "timed", fps: pace, label: who() } });
/* Seconds that make sense for this distance, for the message beside the field. */
const span = (ft) => `Enter seconds from ${n1(Math.ceil((ft / LIMITS.fps[1]) * 10) / 10)} to ${Math.floor(ft / LIMITS.fps[0])} for a ${n1(ft)} ft walk.`;
/* An empty or impossible walk is a step not done: the old pace is forgotten and there is no answer.
   Seconds nobody has typed yet are not a mistake, only seconds that were there and are gone. */
function takeWalk(final, erased = false) {
  const f = $("feet"), i = $("secs"), blank = !i.value.trim(), ft = typed(f.value), had = wrong.has("pace");
  const far = paceFromWalk(ft, String(Math.round((Number(ft) / 3) * 100) / 100)); // the distance alone
  const r = !far.ok ? far : blank ? { ok: false } : paceFromWalk(ft, typed(i.value));
  if (far.ok && blank && !erased && !had) { render(); return r; }
  if (!r.ok && !final && !had && !blank && f.value.trim()) return r; // still typing
  for (const x of [f, i]) x.setAttribute("aria-invalid", "false");
  if (!r.ok) { mark("pace", far.ok ? i : f, far.ok ? span(Number(ft)) : r.message); pace = null; give("person", false); render(); return r; }
  mark("pace", null, "");
  pace = r.fps; usePace(); confirmNumbers("person"); give("person"); render();
  return r;
}
for (const i of [$("feet"), $("secs")]) {
  i.addEventListener("input", () => { if (i.id === "ck-secs") watch.clear(); else watch.paint(); takeWalk(false, i.id === "ck-secs"); });
  i.addEventListener("change", () => { if (takeWalk(true).ok) soon("person", 1600); });
}
const watch = stopwatch($("t2"), {
  steps: 2, gap: 1000, led: 6, icons: ["w", "w"],
  say: (k) => `Tap when ${who() || "a foot"} crosses the ${k ? "last" : "first"} mark`,
  done: (tries) => `${sec(middle(tries, "sec").value)} for ${typed($("feet").value) || "?"} ft`,
  spread: (tries) => (tries.length === 1 ? "" : `${listed(tries, "sec")} s: ${valueUsed(tries.length)}.${third([middle(tries, "sec")])}`),
  moved: () => soon("person"),
  check: ([, a]) => { const f = typed($("feet").value), r = paceFromWalk(f, a / 1000); return r.ok || r.field === "feet" ? { ok: true, sec: a / 1000 } : r; },
  finish(tries) { $("secs").value = n1(middle(tries, "sec").value); return takeWalk(true); }
});
$("who").addEventListener("input", () => { watch.paint(); if (getState().person.kind === "timed") usePace(); else render(); });
const choose = (set) => { for (const i of [$("feet"), $("secs")]) i.setAttribute("aria-invalid", "false"); mark("pace", null, ""); set(); give("person"); render(); };
for (const p of people) { const o = el("option", "", `${p.label}, ${n1(p.fps)} ft/s`); o.value = p.id; $("other").append(o); }
function pickGroup() { const id = $("other").value; if (id) choose(() => setState({ person: { kind: "group", id } })); else { give("person", false); render(); } return id; }
$("other").onchange = () => { if (pickGroup()) soon("person", 1600); };

/* ---------- the words ---------- */
const naming = (s) => (s.person.kind !== "timed" ? `The average of “${people.find((p) => p.id === s.person.id).label}”` : s.person.label === COPY.timedLabel ? "The person you timed" : cap(s.person.label));
const glue = () => { for (const n of [$("said"), ...$("said").children]) for (const c of n.childNodes) if (c.nodeType === 3) c.data = c.data.replace(/(\d) (ft|s)\b/g, "$1\u00a0$2"); }; // a number never parts from its unit

/* ---------- the picture ---------- */
const street = Street($("canvas")), road = $("road");
let at = null, drawn = ""; // at: seconds after WALK lights, while the strip is dragged; null = the end of WALK
/* Wide screens: the walk goes right. Phones: the same plan turned upright, as on the first screen. Before the answer: a low strip of road. */
function layout(s) {
  const w = road.clientWidth; if (!w) return false;
  const part = !answered(), dpr = Math.min(3, devicePixelRatio || 1), cells = s.widthFt * 4, small = narrow(), up = small && !part;
  const raw = up ? Math.min(2.4, 300 / cells) : Math.min(small ? 2.4 : 6, (w - (small ? 24 : 120)) / cells), cell = Math.floor(raw * dpr) >= 1 ? Math.floor(raw * dpr) / dpr : raw;
  const h = up ? Math.max(300, Math.round(cells * cell + 44)) : Math.max(Math.round(40 * cell + (small ? 60 : 100)), part && !small ? 300 : 0), key = [w, h, cell, s.widthFt, dpr, up].join();
  if (key === drawn) return true;
  drawn = key; road.style.height = h + "px"; $("canvas").style.cssText = `width:${w}px;height:${h}px`;
  street.layout({ w, h, cell, vertical: up, widthFt: s.widthFt, u0: Math.round(((up ? h : w) - cells * cell) / 2 / cell), vc: up ? Math.round(w * 0.36) : Math.round(h / 2) });
  return true;
}
function put(tag, x, y) { tag.style.transform = `translate(${Math.round(Math.max(0, Math.min(road.clientWidth - tag.offsetWidth, x)))}px,${Math.round(y)}px)`; }
/* The road before the answer. Each step adds to it: the true width with its paint, then the first 20 ft of footprints. */
function roadSoFar(s, r) {
  const known = { ...s, widthFt: isDone("street") ? s.widthFt : EXAMPLE.widthFt }; if (!layout(known)) return;
  const prints = [], S = street.S, tag = $("tagyou");
  if (isDone("person")) for (let k = 1, f; (f = k * 0.5 * r.fps) < Math.min(20, known.widthFt); k++) prints.push({ ft: f, side: k % 2, c: "bone", a: 1 });
  street.draw({ prints, dim: isDone("street") ? 0 : 1 }); // no width yet: the paint is still dark
  $("taggap").hidden = true; tag.hidden = !isDone("street"); tag.textContent = `${n1(s.widthFt)} ft`;
  put(tag, (street.px(0) + street.px(known.widthFt)) / 2 - tag.offsetWidth / 2, Math.min(S.h - tag.offsetHeight, (S.v0 + 40) * S.cell + 6));
}
function picture(s, r) {
  if (!layout(s)) return;
  const start = at ?? s.walkSec, W = s.widthFt, reach = Math.min(W, Math.max(0, (r.endSec - start) * r.fps)), gone = W - reach > 0.05, prints = [];
  for (let k = 1, f; (f = k * 0.5 * r.fps) < W; k++) {
    if (Math.abs(f - reach) < 2.4) continue;
    const t = start + f / r.fps, late = t > r.endSec;
    prints.push({ ft: f, side: k % 2, c: late ? "outDim" : t > s.walkSec + s.handSec ? "wait" : "bone", a: late ? 0.35 : 1 });
  }
  street.draw({ prints, lines: gone ? [{ ft: reach, c: "out" }] : [], gap: gone ? { from: reach, to: W } : null, you: reach, step: 0, c: gone ? "out" : "bone", green: false });
  const S = street.S, side = (S.v0 + 40) * S.cell, gap = $("taggap");
  $("tagyou").hidden = true; gap.hidden = !gone; gap.textContent = COPY.timeUp;
  if (S.vertical) put(gap, side + 14, Math.max(4, Math.min(S.h - gap.offsetHeight - 4, street.px(reach) - gap.offsetHeight / 2)));
  else put(gap, street.px(reach) - gap.offsetWidth / 2, side + 10);
}

/* ---------- the strip you can drag ---------- */
const bar = $("bar"), step = $("step"), grip = bar.appendChild(el("span", "ck-grip")), when = document.querySelector("#check .ck-when");
/* before the answer the strip only shows what the signal gave */
function seconds(s, r, all) {
  const start = at ?? s.walkSec, safe = all ? r.lastSafeStepSec ?? 0 : s.walkSec, set = (cls, text) => (document.querySelector(`#check .k-${cls}`).textContent = text);
  strip(bar, [{ sec: safe, cls: "b-walk" }, { sec: s.walkSec - safe, cls: "b-late" }, { sec: s.handSec, cls: "b-hand" }, { sec: s.bufferSec, cls: "b-buf" }], r.endSec);
  set("walk", `WALK ${sec(s.walkSec)}`); set("hand", `flashing hand ${sec(s.handSec)}`); set("buf", `pause ${sec(s.bufferSec)}${s.bufferSec === EXAMPLE.bufferSec ? ", assumed" : ""}`);
  document.querySelector("#check .k-late").hidden = s.walkSec - safe <= 0.05;
  grip.style.left = `${(start / r.endSec) * 100}%`;
  step.max = s.walkSec; step.value = start; step.style.width = `${(s.walkSec / r.endSec) * 100}%`; step.setAttribute("aria-valuetext", `${n1(start)} seconds, ${ends(s, r)}`);
}
/* Looking back, never advice: what the walk takes, and how it ends for this start. */
function ends(s, r) {
  const start = at ?? s.walkSec; if (start >= s.walkSec) return shortfallText(r);
  const spare = r.endSec - start - r.crossingSec, from = start === 0 ? "as WALK lights" : `${sec(start)} into WALK`;
  return `${spare >= 0 ? `across with ${sec(spare)} to spare` : `${feet(-spare * r.fps)} short`} when stepping off ${from}`;
}
function say(s, r) {
  const text = ends(s, r), k = text.indexOf(" short"), n = k < 0 ? 0 : k + 6;
  $("said").replaceChildren(`${naming(s)} is `, el("span", "hot", text.slice(0, n)), `${text.slice(n)}.`); glue();
}
const show = (s, r) => { picture(s, r); seconds(s, r, true); say(s, r); };
const move = (t) => { const s = seen(); at = Math.round(Math.min(s.walkSec, Math.max(0, t)) * 10) / 10; show(s, result(s)); };
const drag = (e) => { const b = bar.getBoundingClientRect(); move(((e.clientX - b.left) / b.width) * result(seen()).endSec); };
bar.addEventListener("pointerdown", (e) => { if (e.button || !answered()) return; bar.setPointerCapture(e.pointerId); drag(e); });
bar.addEventListener("pointermove", (e) => { if (bar.hasPointerCapture(e.pointerId)) drag(e); });
step.addEventListener("input", () => move(+step.value));

/* ---------- the answer ---------- */
let anyway = false, spoken = "", speaking = 0;
const speak = () => { clearTimeout(speaking); speaking = setTimeout(() => { const t = $("said").textContent; if (spoken && t !== spoken) $("live").textContent = t; spoken = t; }, 900); };
/* What is known so far, in one sentence, and the field that stands in the way. */
function soFar(s, r) {
  const [a, b, c] = STEPS.map(isDone), name = naming(s), signal = `Your signal gave ${sec(r.endSec)}`, W = `${n1(s.widthFt)} ft`;
  $("said").textContent = a && b ? `${signal} for ${W}.` : b && c ? `${name} needs ${sec(r.crossingSec)} for ${W}.`
    : [a && `${signal}.`, b && `Your street is ${W} wide.`, c && `${name} walks ${n1(r.fps)} ft/s.`].filter(Boolean).join(" ") || (timing ? "Timing your signal." : "Your street appears here as you time it."); glue();
  $("sub").textContent = wrong.size ? `Still needed: ${[...wrong.keys()].map((k) => waits[k]).join(" and ")}.` : "";
  when.hidden = !a && !timing; document.querySelector("#check .ck-keys").hidden = !a; if (a) seconds(s, r, false);
  roadSoFar(s, r);
}
/* A link with an unusable number says so above the answer until the visitor fills it in: it is asked for, never swapped for the example's.
   Only the pause has a fair guess. */
function notice() {
  for (const k of Object.keys(dropped)) if (given.has(k)) delete dropped[k];
  const left = Object.keys(dropped).filter((k) => k !== "bufferSec");
  $("notice").textContent = !Object.keys(dropped).length ? "" : ["Part of this link could not be used.", ...Object.values(dropped).map((why) => why.replace("The steady hand", "The pause")),
    left.length ? `Please fill in ${left.map((k) => waits[k]).join(" and ")}.` : "", dropped.bufferSec ? `We assume ${sec(EXAMPLE.bufferSec)}.` : ""].filter(Boolean).join(" ");
}
const fact = (value, name, hot) => el("div", "", el("dd", hot ? "num hot" : "num", value), el("dt", "", name));
function render() {
  const example = sample(), s = seen(), r = result(s), timed = s.person.kind === "timed", all = answered();
  stage(); notice(); speak();
  for (const id of ["copy", "save", "print", "link", "cross", "step"]) $(id).disabled = !all; // without an answer nothing leaves the page, not by keyboard either
  if (!all) $("linknote").textContent = "";
  for (const i of plain) if (i !== document.activeElement && !wrong.has(i.dataset.k)) i.value = given.has(i.dataset.k) ? n1(s[i.dataset.k]) : "";
  if (given.has("person")) { if (timed) pace = s.person.fps; else $("other").value = s.person.id; }
  $("which").textContent = example ? "Example: Sam, fictional" : "Your street"; $("change").hidden = current !== null;
  letter(s, r, all, example);
  if (!all) { soFar(s, r); return; }
  when.hidden = document.querySelector("#check .ck-keys").hidden = false; show(s, r);
  $("facts").replaceChildren(
    r.lastSafeStepSec === null ? fact("None", "No start fits the time", true)
      : r.across ? fact("Any", "Any start during WALK fits the time") : fact(`${parseFloat(FORMAT.latest(r.lastSafeStepSec))} s`, "into WALK, the latest start that still fits the time"),
    fact(sec(r.crossingSec), `to cross ${n1(s.widthFt)} ft`), fact(`${n1(r.fps)} ft/s`, "walking pace"));
  $("sub").textContent = example ? "An estimate." : timed ? estimateTimed(watch.count()) : COPY.estimate;
}

/* ---------- take it along ---------- */
const root = () => location.origin + location.pathname, MADE = ["widthFt", "walkSec", "handSec", "person"];
$("link").onclick = async () => {
  if (!answered()) return;
  const url = (sample() ? root() + queryFromState(SAM, MADE) : shareLink()) + "#check", box = $("linknote");
  try { await navigator.clipboard.writeText(url); box.textContent = "Copied, without the name."; }
  catch { const a = el("span", "ck-url", url); box.replaceChildren(a); getSelection().selectAllChildren(a); }
};
/* The same walk on the big road, in real time. The first screen follows the shared state and goes back to its start on every change. */
$("cross").onclick = () => {
  const go = document.getElementById("go"), top = document.getElementById("top"); if (!answered() || !go || !top) return;
  const s = seen(); setState(sample() ? SAM : { person: s.person });
  top.scrollIntoView({ behavior: smooth(), block: "start" }); go.focus({ preventScroll: true });
  requestAnimationFrame(() => requestAnimationFrame(() => { const text = go.textContent; setTimeout(() => { if (go.textContent === text) go.click(); }, calm.matches ? 100 : 900); })); // once the road is in sight, unless they pressed it first
};

/* ---------- the letter ---------- */
const blanks = [...document.querySelectorAll("#check [data-d]")];
const details = () => ({ ...auto, ...Object.fromEntries(blanks.map((i) => [i.dataset.d, i.value.trim()]).filter(([, v]) => v)), signalTries: signalWatch.count() || undefined, walks: watch.count() || undefined }); // typed numbers have no tries
const SENDS = "This page sends nothing.";
let full = "";
/* Folded, the paper shows the subject and goes straight to the list with this street's numbers. Copy, download and print take `full`. */
function page() {
  const parts = full.split("\n\n"), noted = parts.findIndex((x) => x.includes("\n- "));
  const text = $("paper").classList.contains("is-whole") || noted < 1 ? full : [parts[0], ...parts.slice(noted, noted + 2)].join("\n\n");
  if ($("paper").textContent !== text) $("paper").textContent = text;
}
function letter(s, r, all, example) {
  const late = s.person.kind === "timed" ? !r.across : !r.across || r.shares.find((g) => g.chosen).atEnd > 0.05, on = all && (late || anyway);
  $("letter").hidden = !all; $("sheet").hidden = $("blanks").hidden = !on; $("anyway").hidden = on;
  if (!all) return;
  $("lh").textContent = late || anyway ? "Ask the city to look." : "No letter needed here.";
  if (!on) return;
  const d = details(), sam = example && draft({ ...d, widthFt: s.widthFt, walkSec: s.walkSec, flashSec: s.handSec, timedFps: s.person.fps, madeUp: ["widthFt", "walkSec", "flashSec", "person"] });
  const text = sam ? `Subject: ${sam.subject}\n\n${sam.body}` : letterText(s, d); $("copy").textContent = example ? "Copy the example letter" : "Copy the letter";
  if (full !== text) { full = text; $("copynote").textContent = SENDS; }
  page();
}
$("anyway").onclick = () => { anyway = true; render(); };
for (const i of blanks) i.addEventListener("input", render);
$("copy").onclick = async () => {
  if (!answered()) return;
  let done = false;
  try { await navigator.clipboard.writeText(full); done = true; } catch { /* no permission or no https: try the old way */ }
  if (!done) { unfold(true); getSelection().selectAllChildren($("paper")); try { done = document.execCommand("copy"); } catch { /* stays selected */ } }
  $("copynote").textContent = done ? "Copied. Nothing was sent." : "Clipboard is closed. The letter is selected: press Ctrl+C or Cmd+C.";
};

const unfold = (on) => { $("paper").classList.toggle("is-whole", on); $("whole").setAttribute("aria-expanded", String(on)); $("whole").textContent = on ? "Show less" : "Read the whole letter"; page(); };
$("whole").onclick = () => { const on = !$("paper").classList.contains("is-whole"); unfold(on); if (!on) $("sheet").scrollIntoView({ behavior: smooth(), block: "nearest" }); };
$("save").onclick = () => { // a plain text file: it opens anywhere and can be edited before sending
  if (!answered()) return;
  const a = el("a", ""), url = URL.createObjectURL(new Blob([full.replace(/\n/g, "\r\n")], { type: "text/plain;charset=utf-8" }));
  a.href = url; a.download = sample() ? "ambler-example-letter.txt" : "ambler-letter.txt"; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  $("copynote").textContent = "Downloaded. Nothing was sent.";
};
$("print").onclick = () => {
  if (!answered()) return;
  document.getElementById("ck-printed")?.remove();
  const sheet = el("pre", "", full), page = document.documentElement; sheet.id = "ck-printed"; document.body.append(sheet); page.classList.add("print-letter");
  addEventListener("afterprint", () => { page.classList.remove("print-letter"); sheet.remove(); }, { once: true });
  print();
};
$("change").onclick = () => { open("signal", true); $("steps").scrollIntoView({ behavior: smooth(), block: "nearest" }); };

/* ---------- start ---------- */
/* A shared link opens on its answer. The address also holds example numbers nobody has replaced yet (the model marks them):
   alone they are not the visitor's. */
{
  const q = new URLSearchParams(location.search), link = stateFromQuery(location.search), KEY = { widthFt: "w", walkSec: "walk", handSec: "hand" }, STREET = Object.keys(KEY);
  dropped = { ...link.dropped };
  for (const k of STREET) if (q.has(KEY[k]) && !link.madeUp.includes(k)) given.add(k);
  const half = link.madeUp.includes("person") || (q.has("eg") && q.get("p") === RUTH.id); // an example, or a half-filled page reloaded: the person is only the default
  if ((q.has("p") || q.has("fps")) && !dropped.person && !half) given.add("person");
}
started = true;
subscribe(() => { at = null; $("linknote").textContent = ""; render(); });
new ResizeObserver(() => { const s = seen(), r = result(s); if (answered()) picture(s, r); else roadSoFar(s, r); }).observe(road);
open(given.size || Object.keys(dropped).length ? STEPS.find((n) => !isDone(n)) ?? null : "signal");
document.fonts?.ready.then(() => render());
