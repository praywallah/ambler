/* The story below the first screen: three moments of one crossing (#how), the width chart (#numbers), a corner at night (#final).
   Everything is drawn in the same pixels as the first screen. Every number comes from model.js or widths.json. */
import { EXAMPLE, ADULT_ID, result, getState, subscribe, inHundred } from "./model.js";
import { widthFrom, widthTable } from "./prepared.js";
import { widths, rules } from "./data.js";
import { Signal, Street } from "./street.js";
import { groups, FT_TO_M } from "../../core/core.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const DESIGN = rules.rules.clearanceSpeedFps.value, ex = result(EXAMPLE);
const $ = (id) => document.getElementById(id);
const hundred = inHundred, n1 = (x) => String(Math.round(x * 10) / 10);
for (const el of document.querySelectorAll('[data-n="design"]')) el.textContent = DESIGN;

/* ---------- pixels ---------- */
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const C = Object.fromEntries(Object.entries({
  night: "#1f130e", tar: "#2a1b14", tar2: "#33221a", beam1: "#48301f", walk: "#2c1e17", kerb: "#6d5444",
  paint: "#7b6250", lit: "#b3926f", wear: "#4a372b", bone: "#fff0da", dim: "#d2bda6", wait: "#cdb0a4", out: "#ff6a2b", dark: "#140b07", coat: "#a98d72", rule: "#3d2a20"
}).map(([k, v]) => [k, rgb(v)]));

/* A grid of cols x rows squares. The square is a whole number of screen pixels, so nothing blurs. */
function grid(canvas, cols, rows, room) {
  const dpr = Math.min(3, devicePixelRatio || 1), k = Math.max(1, Math.floor((room * dpr) / cols)), cell = k / dpr;
  const buf = document.createElement("canvas"); buf.width = cols; buf.height = rows;
  const img = buf.getContext("2d").createImageData(cols, rows), a = img.data;
  canvas.width = cols * k; canvas.height = rows * k; canvas.style.width = cols * cell + "px"; canvas.style.height = rows * cell + "px";
  const g = canvas.getContext("2d");
  return {
    cell, cols, rows,
    clear() { a.fill(0); },
    put(x, y, c, alpha = 1) {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= cols || y >= rows) return;
      const i = (y * cols + x) * 4, from = a[i + 3] ? [a[i], a[i + 1], a[i + 2]] : C.night;
      for (let j = 0; j < 3; j++) a[i + j] = from[j] * (1 - alpha) + c[j] * alpha;
      a[i + 3] = 255;
    },
    flush() {
      buf.getContext("2d").putImageData(img, 0, 0); g.imageSmoothingEnabled = false; g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(buf, 0, 0, canvas.width, canvas.height);
      if (k >= 4) { g.fillStyle = "rgba(20,11,7,.42)"; for (let x = 0; x <= cols; x++) g.fillRect(x * k, 0, 1, canvas.height); for (let y = 0; y <= rows; y++) g.fillRect(0, y * k, canvas.width, 1); }
    }
  };
}

/* ---------- three moments of one crossing, from straight above: 1 square = 3 inches, real seconds ---------- */
const CPF = 4, CURB = 11, DEEP = 36, SHOE = ["##.", "##.", "...", "###", "###", "##."];
function road(G, feet, PAD = CURB) {
  const R = Math.round(feet * CPF);
  for (let x = 0; x < G.cols; x++) for (let y = 0; y < G.rows; y++) {
    const r = x - PAD, h = hash(x, y);
    let c;
    if (r < 0 || r >= R) { const e = r < 0 ? -1 - r : r - R; c = e < 2 ? C.kerb : e >= 3 && e < 9 && e % 2 && y % 2 ? C.kerb : h > 0.93 ? C.tar2 : C.walk; }
    else {
      const lane = (r / R) * 4 % 1, L = Math.exp(-((lane - 0.3) ** 2) / 0.018) + Math.exp(-((lane - 0.72) ** 2) / 0.018); // headlights of the waiting cars
      c = h > 0.9 ? C.tar2 : h < 0.08 ? C.night : C.tar;
      if (L > 0.3 + h * 0.9) c = C.beam1;
      if (r >= 4 && r < R - 3 && (r - 4) % 16 < 8 && y > 0 && y < G.rows - 1) { const worn = hash(x >> 1, y >> 1) * 0.45 + h * 0.55; if (worn > 0.24) c = L > 0.35 + h * 0.6 ? C.lit : worn > 0.34 ? C.paint : C.wear; }
    }
    G.put(x, y, c);
  }
}
function shoe(G, u, mid, side, c, a) { SHOE.forEach((row, x) => [...row].forEach((q, y) => q === "#" && G.put(u + x - 3, mid + (side ? 2 + y : -3 - y), c, a))); }
function walker(G, feet, mid, fps, c, { trail = true, calmFt = Infinity, PAD = CURB } = {}) { // calmFt: prints past it are orange, the countdown was over
  if (trail) for (let k = 0, f; (f = k * 0.5 * fps) < feet - 2.2; k++) {
    const u = PAD + f * CPF;
    for (let x = -4; x < 4; x++) for (let y = -1; y < 4; y++) G.put(u + x, mid + (k % 2 ? 2 + y : -3 - y), C.dark, 0.5);
    shoe(G, u, mid, k % 2, f > calmFt ? C.wait : C.bone, 0.92);
  }
  const u = Math.round(PAD + feet * CPF);
  shoe(G, u + 4, mid, 1, c, 1); shoe(G, u, mid, 0, c, 1);
  const oval = (rx, ry, col) => { for (let x = -8; x < 8; x++) for (let y = -9; y < 9; y++) if (((x + 0.5) / rx) ** 2 + ((y + 0.5) / ry) ** 2 <= 1) G.put(u + x, mid + y, col); };
  oval(4.4, 7.4, C.dark); oval(3.2, 6.4, C.coat); oval(3.9, 3.9, C.dark); oval(2.7, 2.7, c);
}
const roads = [...document.querySelectorAll(".st-road")].map((box) => {
  const li = box.closest("li"), at = box.dataset.at, led = li.querySelector(".st-led"), tag = (below) => { const p = document.createElement("p"); p.className = "tag" + (below ? " below" : ""); p.hidden = true; box.append(p); return p; };
  /* from, to: seconds since both stepped off in the last instant of WALK. hold: how long the finished picture stays before it plays again. */
  const time = { walk: [0, 0, 0], hand: [0, EXAMPLE.handSec, 3], end: [EXAMPLE.handSec, EXAMPLE.handSec + EXAMPLE.bufferSec, 3] }[at];
  return { box, li, at, from: time[0], to: time[1], hold: time[2], canvas: box.querySelector("canvas"), sign: Signal(led, innerWidth > 1000 ? 8 : 4), top: tag(false), low: tag(true), since: 0 };
});
function label(o, p, html, x) {
  p.hidden = !html; if (!html) return;
  if (p.innerHTML !== html) p.innerHTML = html;
  p.style.left = Math.max(-8, Math.min(o.box.clientWidth - p.offsetWidth, x - p.offsetWidth / 2)) + "px";
}
function drawRoad(o, sec) {
  const W = EXAMPLE.widthFt, R = W * CPF, room = o.box.clientWidth, all = R + CURB * 2; if (!room) return;
  const done = sec >= o.to, end = o.at === "end" && done, fast = Math.min(W + 1.3, sec * DESIGN), ruth = Math.min(W, sec * ex.fps);
  /* On a phone the whole street would be too small to see a footprint: the picture shows half of it and follows the two. */
  const dots = room * Math.min(3, devicePixelRatio || 1), cols = room < 500 ? Math.floor(dots / Math.max(1, Math.floor(dots / 107))) : all;
  const from = Math.round(Math.max(0, Math.min(all - cols, CURB + ((fast + ruth) / 2) * CPF - cols / 2))), PAD = CURB - from;
  const G = o.G?.cols === cols && o.room === room ? o.G : (o.room = room, o.G = grid(o.canvas, cols, DEEP, room)), px = (ft) => (PAD + ft * CPF) * G.cell;
  road(G, W, PAD);
  if (end) for (let u = Math.round(ruth * CPF); u < R; u++) for (let v = 18; v < DEEP; v++) { // the road her time did not cover
    const rim = v === 18 || v === DEEP - 1 || u >= R - 1;
    if (rim ? (u + v) % 4 < 2 : u % 4 === 1 && v % 4 === 1) G.put(PAD + u, v, C.out); else G.put(PAD + u, v, C.night, 0.62);
  }
  walker(G, fast, 9, DESIGN, C.bone, { PAD }); walker(G, ruth, 27, ex.fps, end ? C.out : C.bone, { calmFt: EXAMPLE.handSec * ex.fps, PAD });
  for (let y = 0; y < DEEP; y++) for (let e = 0; e < 7; e++) if (hash(e + 31, y) * 7 > e + 0.4) { if (from > 0) G.put(e, y, C.night); if (from < all - cols) G.put(cols - 1 - e, y, C.night); } // a cut side dissolves: the street goes on
  G.flush();
  if (o.at === "walk") { label(o, o.top, `The pace signals are timed for <b>${DESIGN} ft/s</b>`, 0); label(o, o.low, `Ruth <b>${n1(ex.fps)} ft/s</b>`, 0); }
  if (o.at === "hand") { label(o, o.top, fast >= W ? "Across" : "", px(W)); label(o, o.low, `Ruth <b>${Math.round(ruth)} of ${W} ft</b>`, px(ruth)); }
  if (o.at === "walk") o.sign("w", null); else if (o.at === "end") o.sign("h", null);
  else if (calm.matches) o.sign("h", EXAMPLE.handSec); else if (done) o.sign("h", null); else o.sign("h", Math.ceil(o.to - sec), Math.floor(sec * 2) % 2 === 0);
}

/* ---------- the last picture: somebody waits at the corner, cars pass, other people cross. No verdict, so no orange ---------- */
const corner = $("corner"), night = corner && Street(corner), ROUND = 23, GO = 6; // seconds: one round, and the moment people may cross
const PASSERS = [[ADULT_ID, -11], ["women80", 11]].map(([id, lane]) => ({ fps: groups.find((g) => g.id === id).meanMps / FT_TO_M, lane }));
function layCorner() {
  const w = corner.parentElement.clientWidth, up = w <= 760, need = EXAMPLE.widthFt * CPF, cell = up ? 2.5 : Math.max(3, Math.floor(w / (need + 42)));
  const h = Math.round(up ? (need + 34) * cell : 86 * cell); corner.style.height = h + "px";
  night.layout({ w, h, cell, vertical: up, widthFt: EXAMPLE.widthFt });
}
function drawCorner(t) {
  const round = Math.floor(t / ROUND), x = t % ROUND, W = EXAMPLE.widthFt, ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }, prints = [];
  let ghost = null;
  for (const n of [round - 1, round]) { // the footprints of the round before are still fading
    const who = PASSERS[((n % 2) + 2) % 2], walked = t - n * ROUND - GO;
    for (let k = 1, ft; (ft = k * 0.5 * who.fps) < W; k++) { const age = walked - k * 0.5; if (age > 0 && age < 16) prints.push({ ft, side: k % 2, lane: who.lane, c: "bone", a: 0.9 * (1 - age / 16) }); }
    const ft = walked * who.fps; if (n === round && ft > 0 && ft < W + 5) ghost = { ft, step: Math.floor(walked * 2) % 2, lane: who.lane };
  }
  night.draw({ you: -2, step: 0, c: "bone", ghost, prints, flood: calm.matches ? 0 : ease(x / 1.6) - ease((x - 3.4) / 1.6) });
}

/* One clock for both. It runs only while something of it is on the screen. */
const STILL = GO + 7, live = new Set(); let clock = 0;
function tick() {
  const now = performance.now() / 1000;
  for (const o of live) if (o === night) drawCorner(now - night.since + STILL); else { const x = (now - o.since) % (o.to - o.from + o.hold); drawRoad(o, x < o.hold ? o.to : o.from + x - o.hold); }
}
function watch(el, o) {
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting && !calm.matches) { if (!live.has(o)) { o.since = performance.now() / 1000; live.add(o); } } else live.delete(o);
    clearInterval(clock); if (live.size) clock = setInterval(tick, 80);
  }, { threshold: 0.15 }).observe(el);
}
for (const o of roads) if (o.at !== "walk") watch(o.box, o);
if (night) watch(corner, night);

/* ---------- the chart: x is the street itself, y is people out of 100, 1 square up = 1 person ---------- */
const chart = $("numChart") && widths ? makeChart() : null;
function makeChart() {
  const rows = widths.rows.filter((r) => r.id === "usual").sort((a, b) => a.widthFt - b.widthFt);
  /* One line per main group in the data. Ruth's group is orange, the fastest one is the quiet line at the bottom. */
  const RUTH = EXAMPLE.person.id, main = groups.filter((g) => rows[0].late[g.id]).sort((a, b) => a.meanMps - b.meanMps), named = (g) => g.label.replace(", ", " ");
  const LINES = main.map((g) => { const fat = g.id === RUTH, dash = !fat && g.id !== ADULT_ID && g.sex !== "men"; return { id: g.id, name: named(g), fat, dash, c: fat ? C.out : dash || g.id === ADULT_ID ? C.dim : C.bone }; }).reverse(); // Ruth's group last, on top
  const box = $("numPlot"), hit = $("numHit"), MAX = rows.at(-1).widthFt, TOP = 3, H = 100, AXIS = TOP + H, STREET = 10;
  let when = document.querySelector('[name="numWhen"]:checked').value;
  let pick = rows.findIndex((r) => r.widthFt === EXAMPLE.widthFt * 2); // opens on the wide street the text compares
  let G, per, shown = null, raf = 0;
  const extra = (cls) => { const p = document.createElement("p"); p.className = cls; box.append(p); return p; };
  const names = new Map(), vals = new Map();
  for (const l of LINES) { names.set(l.id, extra("st-end" + (l.fat ? " main" : ""))); vals.set(l.id, extra("st-val" + (l.fat ? " main" : ""))); }
  const read = document.createElement("div"), cards = new Map(); read.className = "st-read"; box.after(read); // phone: names and numbers under the picture, nothing on the lines
  for (const l of [...LINES].reverse()) { const p = document.createElement("p"); p.className = l.fat ? "main" : ""; p.style.setProperty("--c", `rgb(${l.c})`); p.dataset.line = l.dash ? "dash" : "solid"; read.append(p); cards.set(l.id, p); }
  const grids = [0, 25, 50, 75, 100].map((v) => { const p = extra("st-y"); p.textContent = v; p.dataset.v = v; return p; });
  const xs = rows.filter((r) => r.widthFt % 24 === 0).map((r) => { const p = extra("st-x"); p.textContent = r.widthFt; p.dataset.ft = r.widthFt; return p; });
  const here = extra("tag st-here"), mine = extra("tag st-mine");
  const target = () => Object.fromEntries(LINES.map((l) => [l.id, rows.map((r) => r.late[l.id][when] * 100)]));
  const yOf = (v) => AXIS - 1 - Math.round(v);

  function layout() {
    const phone = box.clientWidth < 620;
    /* Phone: the largest squares that give a foot at least one, then as many of them as the text is wide. */
    const dots = box.clientWidth * Math.min(3, devicePixelRatio || 1), most = Math.floor(dots / Math.max(1, Math.floor(dots / (MAX + 1))));
    per = phone ? Math.max(1, (most - 1) / MAX) : 2;
    G = grid($("numCanvas"), Math.round(MAX * per) + 1, AXIS + STREET, phone ? box.clientWidth : Math.min(980, box.clientWidth - 200));
    hit.style.width = G.cols * G.cell + "px"; hit.style.height = G.rows * G.cell + "px";
    for (const p of grids) { p.style.top = yOf(+p.dataset.v) * G.cell + "px"; }
    for (const p of xs) { const x = p.dataset.ft * per * G.cell; p.style.left = (phone ? Math.min(x, G.cols * G.cell - p.offsetWidth / 2) : x) + "px"; p.style.top = G.rows * G.cell + 8 + "px"; }
    box.classList.toggle("phone", phone);
  }
  function paint() {
    const r = rows[pick], X = (ft) => Math.round(ft * per), from = X(rows[0].widthFt), wx = X(r.widthFt);
    G.clear();
    for (const v of [0, 25, 50, 75, 100]) for (let x = 0; x < G.cols; x++) G.put(x, yOf(v), C.rule, v ? 0.75 : 1);
    for (const l of LINES) {
      const vals = shown[l.id];
      let i = 0, last = null;
      for (let x = from; x <= X(MAX); x++) {
        while (i < rows.length - 2 && x > X(rows[i + 1].widthFt)) i++;
        const a = X(rows[i].widthFt), b = X(rows[i + 1].widthFt), y = yOf(vals[i] + ((vals[i + 1] - vals[i]) * (x - a)) / (b - a));
        if (l.fat) for (let v = y + 3; v < AXIS - 1; v++) if (x % 4 === 1 && v % 4 === 1) G.put(x, v, C.out, 0.42);
        if (!l.dash || x % 4 < 2) for (let v = Math.min(y, last ?? y); v <= Math.max(y, last ?? y); v++) { G.put(x, v, l.c); if (l.fat) G.put(x, v + 1, l.c); }
        last = y;
      }
    }
    for (let y = TOP; y < AXIS; y++) if (y % 3 !== 2) G.put(wx, y, C.bone, 0.55);
    for (const l of LINES) { const y = yOf(shown[l.id][pick]); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) G.put(wx + a, y + b, Math.max(Math.abs(a), Math.abs(b)) === 2 ? C.night : l.c); }
    /* the street under the chart, lit as far as the chosen width */
    for (let x = 0; x < G.cols; x++) for (let y = AXIS; y < G.rows; y++) {
      const h = hash(x, y), v = y - AXIS, inside = x < wx, bar = Math.floor(x / Math.round(per * 2)) % 2 === 0;
      if (v === 0) { G.put(x, y, C.night); continue; }
      if (Math.abs(x - wx) < 1) { G.put(x, y, C.lit); continue; }
      if (inside) G.put(x, y, bar && h > 0.1 ? C.lit : h > 0.9 ? C.tar2 : C.tar);
      else G.put(x, y, bar && h > 0.2 ? C.rule : C.tar);
    }
    const s = getState(), own = ownPoint(s);
    if (own) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.max(Math.abs(a), Math.abs(b)) === 2) G.put(X(s.widthFt) + a, yOf(own.y) + b, C.bone); else G.put(X(s.widthFt) + a, yOf(own.y) + b, C.night);
    G.flush();
    here.textContent = `${r.widthFt} ft`; here.style.top = G.rows * G.cell + 6 + "px";
    here.style.left = Math.min(wx * G.cell - here.offsetWidth / 2, G.cols * G.cell - (box.classList.contains("phone") ? here.offsetWidth - 10 : 0)) + "px";
    const pill = parseFloat(here.style.left) + here.offsetWidth / 2; // the pill covers the numbers it would touch
    for (const p of xs) { p.hidden = false; p.hidden = Math.abs(parseFloat(p.style.left) - pill) < (here.offsetWidth + p.offsetWidth) / 2 + 3; }
    mine.hidden = !own;
    if (own) { // wide: beside the point. Phone: under the axis, right below the point
      mine.textContent = `Your street, ${s.widthFt} ft`;
      const phone = box.classList.contains("phone"), mx = X(s.widthFt) * G.cell;
      mine.style.left = Math.max(0, Math.min(phone ? mx - mine.offsetWidth / 2 : mx + 10, G.cols * G.cell - mine.offsetWidth)) + "px";
      mine.style.top = (phone ? G.rows * G.cell + 34 : Math.max(-10, yOf(own.y) * G.cell - 34)) + "px";
    }
    box.style.height = G.rows * G.cell + (own && box.classList.contains("phone") ? 62 : 34) + "px";
    place();
  }
  /* The visitor's own crosswalk, once it is no longer the example: their seconds, women 65 and over. */
  function ownPoint(s) {
    const same = ["widthFt", "walkSec", "handSec", "bufferSec"].every((k) => s[k] === EXAMPLE[k]);
    if (same || s.widthFt < rows[0].widthFt || s.widthFt > MAX) return null;
    const share = result({ ...s, person: EXAMPLE.person }).shares.find((x) => x.id === RUTH);
    return { y: 100 * (when === "walkEnd" ? share.atEnd : share.atStart) };
  }
  /* Pushes labels apart so that none covers another; list is [{ p, y }] from top to bottom, y is the middle in pixels. */
  function spread(list, max) {
    const gap = (a, b) => (a.p.offsetHeight + b.p.offsetHeight) / 2 + 2;
    list.sort((a, b) => a.y - b.y);
    for (let i = 1; i < list.length; i++) list[i].y = Math.max(list[i].y, list[i - 1].y + gap(list[i - 1], list[i]));
    list.at(-1).y = Math.min(list.at(-1).y, max);
    for (let i = list.length - 2; i >= 0; i--) list[i].y = Math.min(list[i].y, list[i + 1].y - gap(list[i], list[i + 1]));
    for (const { p, y } of list) p.style.top = y + "px";
  }
  function place() { // wide: names at the ends of the lines, numbers to the left of the chosen width: lines climb to the right, so there is more room
    const phone = box.classList.contains("phone"), W = G.cols * G.cell, floor = (AXIS - 1) * G.cell, wx = rows[pick].widthFt * per * G.cell, line = (l, i) => yOf(shown[l.id][i]) * G.cell, down = [...LINES].reverse();
    for (const l of LINES) { names.get(l.id).hidden = vals.get(l.id).hidden = phone; if (phone) continue; names.get(l.id).style.left = W + 14 + "px"; const v = vals.get(l.id); v.style.left = wx - v.offsetWidth - 10 + "px"; }
    if (phone) return;
    spread(down.map((l) => ({ p: names.get(l.id), y: line(l, rows.length - 1) })), floor);
    spread(down.map((l) => ({ p: vals.get(l.id), y: line(l, pick) - 20 })), floor - 16);
  }
  function words() {
    const r = rows[pick];
    for (const l of LINES) {
      const v = `${hundred(r.late[l.id][when]).replace("fewer than", "under")} in 100`, b = document.createElement("b");
      b.textContent = v; names.get(l.id).textContent = l.name; vals.get(l.id).textContent = v; cards.get(l.id).replaceChildren(l.name, b);
    }
    const near = rows.find((x) => x.widthFt === EXAMPLE.widthFt), wide = rows.find((x) => x.widthFt === EXAMPLE.widthFt * 2), of = (x) => hundred(x.late[RUTH][when]);
    $("numSay").textContent = `At ${wide.widthFt}\u00a0ft the countdown is ${wide.flashSec === 2 * near.flashSec ? "twice as long as" : "longer than"} at ${near.widthFt}, and still about ${of(wide)} in 100 women 65\u00a0and over are late, not ${of(near)}.`;
    hit.setAttribute("aria-valuenow", r.widthFt);
    hit.setAttribute("aria-valuetext", `${r.widthFt} feet. Late, out of 100: ${[...LINES].reverse().map((l) => `${l.name} ${hundred(r.late[l.id][when])}`).join("; ")}`);
  }
  function show(animate) {
    cancelAnimationFrame(raf); words();
    const to = target(), was = shown;
    if (!animate || calm.matches || !was) { shown = to; paint(); return; }
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 600)), e = 1 - (1 - k) ** 4;
      shown = Object.fromEntries(LINES.map((l) => [l.id, to[l.id].map((v, i) => was[l.id][i] + (v - was[l.id][i]) * e)])); paint();
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  const choose = (i) => { i = Math.max(0, Math.min(rows.length - 1, i)); if (i !== pick) { pick = i; show(); } };
  const point = (e) => { const ft = (e.clientX - hit.getBoundingClientRect().left) / G.cell / per; choose(rows.reduce((b, r, i) => (Math.abs(r.widthFt - ft) < Math.abs(rows[b].widthFt - ft) ? i : b), 0)); };
  hit.onpointermove = point; hit.onpointerdown = point;
  hit.onkeydown = (e) => {
    const to = { ArrowRight: pick + 1, ArrowUp: pick + 1, ArrowLeft: pick - 1, ArrowDown: pick - 1, Home: 0, End: rows.length - 1 }[e.key];
    if (to === undefined) return; e.preventDefault(); choose(to);
  };
  document.querySelectorAll('[name="numWhen"]').forEach((i) => (i.onchange = () => { when = i.value; show(true); }));
  subscribe(() => shown && paint());

  for (const [id, make] of [["numFrom", widthFrom], ["numTable", widthTable]]) if (!$(id).firstElementChild) $(id).innerHTML = make({ widths, rules }); // the build has put them in already
  return { draw() { layout(); show(); } };
}

/* ---------- draw, and draw again when the size changes ---------- */
function drawAll() { for (const o of roads) if (!live.has(o)) drawRoad(o, o.to); if (night) { layCorner(); drawCorner(STILL); } chart?.draw(); }
drawAll();
document.fonts.ready.then(drawAll);
let wait = 0, wide = innerWidth;
addEventListener("resize", () => { if (innerWidth === wide) return; wide = innerWidth; clearTimeout(wait); wait = setTimeout(drawAll, 100); });
