/* First screen: the visitor crosses in real time. One button carries the whole story:
   Cross the street > Stop > Now as a man, 50 to 59 > Check your crosswalk.
   All arithmetic comes from model.js and timing() in street.js. The visitor always steps off as WALK ends.
   Rule for time: the clock is performance.now() from the moment of the click. If the page was hidden or asleep during
   the walk, the walk is cancelled with a sentence about it, never resumed with a wrong number. The only stop is the 1.5 s
   when time is up: the clock of the walk stops too, and the page says so. */
import { ADULT_ID, getState, subscribe, result, people, inHundred } from "./model.js";
import { COPY } from "./copy.js";
import { Street, Signal, timing, footprints } from "./street.js";

const $ = (id) => document.getElementById(id);
const stage = $("stage"), words = $("words"), go = $("go"), led = $("led"), street = Street($("road"));
const calm = matchMedia("(prefers-reduced-motion: reduce)"), narrow = matchMedia("(max-width: 47.5em)"), vertical = () => narrow.matches;
const FAST = people.find((p) => p.id === ADULT_ID), RUTH_ID = "women65", BEAT = 0.5, FREEZE = 1500, LAST = 5; // the last 5 s of the count are felt
const n1 = (x) => (Math.round(x * 10) / 10).toFixed(1);

let S, R, who, mode = "idle", cast = "own", ft = 0, t0 = 0, lastTick = 0, frozen = 0, held = 0, timer = 0, idler = 0, pulse = null, sig, beat = -1;
let own, fast; // timing of the person being checked, and of the average man of 50 to 59

/* "Women, 90 and over, with a cane, US" from the data becomes, by form:
   tag "Women 90 and over with a cane, US"; phone "Women 90+, cane"; people "women 90+ with a cane". The age always stays. */
function groupName(id, form) {
  const [sex, age, ...rest] = people.find((g) => g.id === id).label.split(", "), plus = age.replace(" and over", "+");
  const aid = rest.find((x) => x.startsWith("with ")), none = rest.find((x) => x.startsWith("no ")), place = rest.filter((x) => x !== aid && x !== none);
  if (form === "phone") return `${sex} ${plus}${aid ? `, ${aid.replace(/^with an? /, "")}` : ""}`;
  if (form === "people") return `${sex.toLowerCase()} ${plus}${aid ? ` ${aid}` : none ? ` with ${none}` : ""}`;
  return [`${sex} ${age}${aid ? ` ${aid}` : ""}`, ...place].join(", ");
}
function read() {
  S = getState(); R = result(S); own = timing(S, R.fps, true); fast = timing(S, FAST.fps, true);
  const p = S.person;
  who = p.kind === "timed" ? { tag: "Your timed walk", ghost: "Timed walk" } : p.id === RUTH_ID ? { tag: "Ruth, 81", ghost: "Ruth", ruth: true }
    : { tag: groupName(p.id, vertical() ? "phone" : "tag"), ghost: groupName(p.id, "phone") };
}
const compare = () => S.person.id !== FAST.id;
const T = () => (cast === "fast" ? fast : own), fps = () => (cast === "fast" ? FAST.fps : R.fps);

/* ---------- where things stand ---------- */
function layout() {
  const v = vertical(), road = S.widthFt * 4;
  stage.style.minHeight = v ? Math.max(400, Math.ceil(road / 2) + 56) + "px" : "";
  const w = stage.clientWidth, h = stage.clientHeight;
  const quarter = (x) => Math.max(0.5, Math.floor(x * 4) / 4), raw = v ? Math.min(2.5, (h - 48) / road) : Math.min((w - 72) / road, (h - 120) / 40);
  const cell = raw < 1 ? quarter(raw) : raw < 2 || v ? Math.floor(raw * 2) / 2 : Math.floor(raw);
  const span = road * cell, u0 = Math.round(((v ? h : w) - span) / 2 / cell);
  street.layout({ w, h, cell, vertical: v, widthFt: S.widthFt, u0, vc: v ? Math.round(Math.max(76, w * 0.3)) : Math.round(h / 2 + Math.min(24, (h - 40 * cell) / 6)) }); // a little lower: the sign stands above
  sig = Signal($("signal"), v ? 3 : 4);
  const z = $("scrub"), from = Math.min(street.px(0), street.px(S.widthFt)) - 24, long = road * cell + 48, across = street.S.v0 * cell - 12, wide = 40 * cell + 24;
  Object.assign(z.style, v ? { left: across + "px", top: from + "px", width: wide + "px", height: long + "px" } : { left: from + "px", top: across + "px", width: long + "px", height: wide + "px" });
  z.classList.toggle("tall", v); z.setAttribute("aria-valuemax", S.widthFt); z.setAttribute("aria-orientation", v ? "vertical" : "horizontal");
}

/* ---------- labels: each asks for its place, a later one steps aside if it is taken ---------- */
const size = new Map();
function measure(el, html) {
  if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; el.hidden = false; size.set(el, [el.offsetWidth, el.offsetHeight]); }
  el.hidden = false;
  if (!size.get(el)?.[0]) size.set(el, [el.offsetWidth, el.offsetHeight]);
  return size.get(el);
}
function labels(list) {
  const G = street.S, top = G.v0 * G.cell, bot = top + 40 * G.cell, taken = [...ledBox];
  const free = (b) => taken.every((t) => b[0] >= t[2] + 4 || b[2] + 4 <= t[0] || b[1] >= t[3] + 2 || b[3] + 2 <= t[1]);
  for (const [el, html, where, side, align] of list) {
    if (!html) { el.hidden = true; continue; }
    const [w, h] = measure(el, html), p = street.px(where), tries = [];
    if (G.vertical) {
      const x = Math.min(bot + 14, G.w - w - 6), y0 = p - h / 2, away = where >= ft ? -1 : 1;
      for (let k = 0; k < 13; k++) tries.push([x, y0 + away * k * 9], [x, y0 - away * k * 9]);
    } else {
      const x = Math.max(8, Math.min(G.w - w - 8, align === "right" ? p - 4 : align === "left" ? p - w + 4 : p - w / 2));
      const y = side === "a" ? top - h - 10 : bot + 10, out = side === "a" ? -1 : 1;
      for (let k = 0; k < 3; k++) tries.push([x, y + out * k * (h + 4)]);
      for (let k = 0; k < 5; k++) tries.push([Math.max(8, p - w - 8 - 16 * k), y]);
      tries.push([Math.min(G.w - w - 8, p + 8), y]);
    }
    const at = tries.map(([x, y]) => [x, y, x + w, y + h]).find((b) => b[1] >= 2 && b[3] <= G.h - 2 && free(b));
    if (!at) { el.hidden = true; continue; }
    taken.push(at); el.style.transform = `translate(${Math.round(at[0])}px,${Math.round(at[1])}px)`;
  }
}
let ledBox = [];
function placeLed() { // at the far curb; on a wide screen above the crossing, so the road can take the whole width
  const G = street.S, w = led.offsetWidth, h = led.offsetHeight, far = street.px(S.widthFt);
  const x = G.vertical ? G.w - 20 - w : Math.min(G.w - w - 24, Math.round(far - w / 2)), y = G.vertical ? 16 : Math.max(6, Math.round((G.v0 * G.cell - h) / 2));
  led.style.transform = `translate(${x}px,${y}px)`; ledBox = [[x, y, x + w, y + h]];
}

/* ---------- one frame ---------- */
function render(now) {
  if (!street.S) return; // never had a size yet
  const t = T(), W = S.widthFt, p = t.phase(now), over = p === "over", walking = mode === "walk", done = mode === "done";
  const moved = mode === "scrub", live = walking || done || moved, lane = cast === "fast" ? 10 : 0, pace = fps(), step = Math.floor(ft / pace / BEAT) % 2;
  const prints = footprints(t, pace, W, { trod: live ? ft : Infinity, over: done ? 1 : 0.6, lane }).filter((f) => Math.abs(f.ft - ft) >= 2.4);
  if (walking || moved) prints.forEach((f) => { if (f.ft > ft) f.a = 0.12; }); // what is ahead is only a hint
  if (pulse != null) prints.forEach((f) => { f.a *= f.ft <= pulse && f.ft > pulse - 4 ? 1 : 0.62; });
  let ghost = null, gft = 0;
  if (cast === "fast") {
    gft = own.feetBy(now); prints.push(...footprints(own, R.fps, W, { to: gft - 2.4, lane: -10 }).map((f) => ({ ...f, a: 0.7 })));
    ghost = { ft: gft, step: Math.floor(gft / R.fps / BEAT) % 2, lane: -10 };
  }
  /* The last seconds: every whole second another part of the paint goes dark. Then the waiting cars are released. */
  const left = Math.ceil(t.end - now - 1e-6), span = LAST + S.bufferSec;
  const dim = live && !over && left <= span ? (0.82 * (span - left + 1)) / span : 0;
  const flood = over && mode !== "idle" ? (walking && !calm.matches ? Math.min(1, (lastTick - frozen) / 550 + 0.05) : 1) : 0;
  const lines = [], show = t.short > 0.05;
  if (show && (!walking || over)) lines.push({ ft: t.endFt, c: "out" });
  street.draw({ prints, lines, gap: show && (!walking || over) ? { from: t.endFt, to: W, hot: live && over } : null, you: ft, step, lane, c: over ? "out" : "bone", ghost, dim, flood });

  const blink = p === "count" && !calm.matches && walking ? (now * 2) % 2 < 1.3 : true, count = p === "count" ? Math.ceil(t.hand - now) : null;
  sig(p === "walk" ? "w" : "h", count, blink);

  /* Before the walk two labels. During it none, only when two people walk are they named. */
  const idling = mode === "idle" || moved, two = !!ghost;
  labels([
    [$("tYou"), moved ? `${who.ghost}, ${Math.round(ft)} ft` : idling ? who.tag : two ? "You" : "", ft, "b", ft < W * 0.13 ? "right" : ft > W * 0.81 ? "left" : "mid"],
    [$("tGhost"), two ? who.ghost : "", gft, "a", gft < W * 0.13 ? "right" : "mid"],
    [$("tGap"), moved ? (over && show ? COPY.timeUp : "") : idling ? (show ? `${n1(t.short)} ft to go` : `${n1(t.end - t.arrive)} s to spare`) : "", show ? (t.endFt + W) / 2 : W, "b", show ? "mid" : "left"],
  ]);
  $("tGap").classList.toggle("hot", show);
  const z = $("scrub"); z.setAttribute("aria-valuenow", Math.round(ft)); z.setAttribute("aria-valuetext", `${Math.round(ft)} of ${W} feet${over ? `, ${COPY.timeUp.toLowerCase()}` : ""}`);
}

/* ---------- words ---------- */
const say = (s) => ($("live").textContent = s);
const per = (x) => { const n = inHundred(x); return /^\d/.test(n) && +n > 0 && +n < 100 ? `About ${n} in 100` : `${n[0].toUpperCase() + n.slice(1)} in 100`; };
function crowd(id) {
  const g = R.shares.find((x) => x.id === id) ?? result({ ...S, person: { kind: "group", id } }).shares.find((x) => x.id === id);
  return `${per(g.atEnd)} ${groupName(id, "people")} are late.`;
}
function now(big, small = "", hot = false) {
  words.classList.add("live"); $("nowBig").textContent = big; $("nowSmall").textContent = small; $("nowBig").classList.toggle("hot", hot);
}
function button(text, quiet) { go.textContent = text; go.className = `pill ${quiet ? "thin" : "main"}`; }
const note = (s) => ($("note").textContent = s);

/* ---------- the walk ---------- */
const stop = () => { cancelAnimationFrame(timer); clearTimeout(timer); clearInterval(idler); };
function idle() {
  stop(); mode = "idle"; cast = "own"; pulse = null; ft = 0; frozen = held = 0; read();
  button("Cross the street"); words.classList.remove("live"); $("nowBig").textContent = $("nowSmall").textContent = "";
  note(`${who.ruth ? "Ruth is fictional. " : ""}An estimate, not a measurement.`);
  const at = S.walkSec - 0.01, from = performance.now(); render(at);
  if (!calm.matches) idler = setInterval(() => {
    if (document.hidden || stage.getBoundingClientRect().bottom < 0) return;
    pulse = (((performance.now() - from) / 1000) * R.fps) % (S.widthFt + 8); render(at);
  }, 125);
}
/* When time is up the walk stands still for FREEZE ms and the clock of the walk stands with it: that is the answer, and it
   stays on the screen. Then the last feet are walked while the clock goes on. */
const ranOut = (t) => `${COPY.timeUp.replace(/ is up$/, " ran out")} ${n1(t.short)}\u00a0ft from the curb.`;
function finish() {
  const t = T(), spare = n1(t.end - t.arrive); mode = "done"; ft = S.widthFt; render(t.arrive);
  const small = cast === "fast" ? crowd(ADULT_ID) : S.person.kind === "timed" ? (result().madeUp.includes("person") ? "Sam is fictional." : "At the pace you timed.") : crowd(S.person.id);
  now(t.late ? ranOut(t) : cast === "fast" ? `Same light, ${spare}\u00a0s to spare.` : `You made it with ${spare}\u00a0s to spare.`, small, t.late);
  button(cast === "own" && compare() ? "Now as a man, 50\u00a0to\u00a059" : "Check your crosswalk"); note("An estimate.");
  say(frozen ? small : `${$("nowBig").textContent} ${small}`);
}
function cancelled() { idle(); now("The walk stopped when you left."); say($("nowBig").textContent); }
function tick() {
  if (mode !== "walk") return;
  const clock = performance.now();
  if (document.hidden || clock - lastTick > 2500) return cancelled();
  lastTick = clock;
  const t = T(); let at = t.start + (clock - t0 - held) / 1000;
  if (t.late && !held && at >= t.end) {
    if (calm.matches) return finish(); // no still moment and no last steps: the final picture at once
    if (!frozen) { frozen = clock; say(ranOut(t)); }
    if (clock - frozen >= FREEZE) held = clock - t0 - (t.end - t.start) * 1000;
    at = t.end;
  }
  ft = t.feetBy(at);
  if (at >= t.arrive) return finish();
  render(at);
  const second = Math.floor(at), p = t.phase(at), secs = `${n1(at - t.start)}\u00a0s`;
  if (second !== beat) { // the last seconds of the signal are felt
    beat = second;
    if ((p === "count" || p === "hand") && t.end - at <= LAST + S.bufferSec && !calm.matches) $("signal").animate([{ transform: "scale(1.22)", filter: "brightness(1.7)" }, { transform: "none", filter: "none" }], { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" });
  }
  if (frozen) now(ranOut(t), held ? secs : `${secs}, paused`, true); else now(secs);
  timer = calm.matches ? setTimeout(tick, 500) : requestAnimationFrame(tick);
}
function walk(as) {
  idle(); clearInterval(idler); cast = as; mode = "walk"; beat = -1; button("Stop", true); note("\u00a0");
  if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth", block: "start" });
  say(as === "fast" ? "Walking at the average pace of men 50 to 59." : `Walking at ${n1(R.fps)} feet per second.`);
  t0 = lastTick = performance.now(); tick();
}
function toCheck() {
  const to = $("check"); if (!to) return;
  to.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth", block: "start" });
  const h = to.querySelector("h2"); if (h) { h.tabIndex = -1; h.style.outline = "0"; h.focus({ preventScroll: true }); }
}
go.onclick = () => { if (mode === "walk") idle(); else if (mode !== "done") walk("own"); else if (cast === "own" && compare()) walk("fast"); else toCheck(); };
document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "walk") cancelled(); });
/* The story is over and the visitor has scrolled past the road: it is ready to start again. */
new IntersectionObserver(([e]) => { if (!e.isIntersecting && mode === "done") idle(); }).observe($("top"));

/* ---------- move the walker: mouse, finger, arrows ---------- */
const z = $("scrub"); let rest = 0;
function look(feet) {
  if (mode === "walk") return;
  if (mode !== "scrub") { idle(); clearInterval(idler); mode = "scrub"; pulse = null; }
  clearTimeout(rest); ft = Math.max(0, Math.min(S.widthFt, feet)); render(ft > 0 ? own.clock(ft) : S.walkSec - 0.01);
}
const point = (e) => { if (mode === "done" && !e.buttons) return; const r = stage.getBoundingClientRect(); look(street.ft(e.clientX - r.left, e.clientY - r.top)); };
const letGo = (ms) => { clearTimeout(rest); rest = setTimeout(() => mode === "scrub" && idle(), ms); };
z.onpointerdown = (e) => { z.setPointerCapture(e.pointerId); point(e); };
z.onpointermove = point;
z.onpointerleave = (e) => letGo(e.pointerType === "touch" ? 4000 : 400);
z.onkeydown = (e) => {
  const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6 }[e.key];
  if (e.key === "Home") look(0); else if (e.key === "End") look(S.widthFt); else if (step) look(Math.round(ft) + step); else return;
  e.preventDefault();
};
z.onblur = () => letGo(0);

/* ---------- size, state ---------- */
let stale = false; // the stage had no size (print, hidden page) when something changed: draw it when it has one
function relayout() {
  read(); stale = !stage.clientWidth || !stage.clientHeight; if (stale) return;
  size.clear(); layout(); placeLed(); if (mode === "walk") return; if (mode === "done") render(T().arrive); else idle();
}
let rz; new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => { if (!stale && street.S && stage.clientWidth === street.S.w && stage.clientHeight === street.S.h) return; relayout(); }, 60); }).observe(stage);
let queued = false; // typing in the check section changes the state often: redraw once per frame
subscribe(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; if (mode !== "idle") { mode = "idle"; stop(); } relayout(); }); });
relayout(); document.fonts.ready.then(relayout);
