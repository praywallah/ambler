/* The crossing from straight above, to scale: 1 cell = 3 inches, 4 cells = 1 ft. Draws into any canvas of any size.
   World axes: u = along the walk, v = across it. Horizontal: u goes right. vertical:true: u goes up (phones).

   SMALL STILL PICTURE, one call, for the check section:
     import { still } from "./street.js";
     still(canvas, { widthFt: 48, walkSec: 7, handSec: 14, bufferSec: 3, fps: 2.62 });
   It reads the canvas size from CSS (give the canvas a width and a height, e.g. height:160px), fits the street,
   draws one footprint per half second for someone who steps off as WALK ends, and marks in orange the road that is
   left when time is up. Call it again after every change and on resize. Options: late:false = stepped off as WALK lit;
   vertical:true = walk goes up. Returns { px(ft) -> css pixels along the walk } for placing your own labels.
   The canvas has no text: give it role="img" and an aria-label.

   MOVING PICTURE, as in hero.js:
     const s = Street(canvas);
     s.layout({ w, h, widthFt, vertical, cell, u0, vc });   // cell, u0, vc are optional: it fits the street itself
     s.draw({ you: 12.5, step: 0, prints: [{ ft, side, c: "bone", a: 1, lane: 0 }], lines, gap, flood: 0, dim: 0 });

   timing(state, fps, late) is the one place that turns seconds into feet: a foot is on the road at the moment of stepping off. */

export function timing({ widthFt, walkSec, handSec, bufferSec }, fps, late = true) {
  const start = late ? walkSec : 0, hand = walkSec + handSec, end = hand + bufferSec;
  const feetBy = (T) => Math.max(0, Math.min(widthFt, (T - start) * fps));
  const clock = (ft) => start + ft / fps; // seconds since WALK lit, when the walker is ft feet out
  const phase = (T) => (T < walkSec ? "walk" : T < hand ? "count" : T < end ? "hand" : "over");
  const arrive = clock(widthFt), short = Math.max(0, widthFt - feetBy(end));
  return { start, hand, end, arrive, short, late: arrive > end + 1e-9, handFt: feetBy(hand), endFt: feetBy(end), feetBy, clock, phase };
}

const CPF = 4; // cells per foot
const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const C = Object.fromEntries(Object.entries({
  night: "#1f130e", tar: "#2a1b14", tar2: "#33221a", beam1: "#48301f", beam2: "#6a482c", beam3: "#8f653c",
  walk: "#2c1e17", joint: "#1c110c", kerb: "#6d5444", paint: "#7b6250", paintLit: "#b3926f", flood: "#ecca9b", wear: "#4a372b", yellow: "#7d5a26",
  bone: "#fff0da", ghost: "#d9c1a4", out: "#ff6a2b", outDim: "#c0522a", /* orange = time is up, nothing else */ wait: "#cdb0a4", /* the countdown is over, time is not */ dark: "#140b07", coat: "#a98d72",
}).map(([k, v]) => [k, hex(v)]));

export function Street(canvas) {
  const g = canvas.getContext("2d");
  let S = null, buf = null, waiting = null, flooded = null; // the same street before and after the cars are released
  /* o: w, h, cell in css pixels; u0 = cells before the first curb; vc = middle of the crossing across the walk, css pixels */
  function layout(o) {
    if (!(o.w > 0 && o.h > 0)) return; // hidden, e.g. while the letter is printed: keep the last picture
    const along = o.vertical ? o.h : o.w, across = o.vertical ? o.w : o.h, need = o.widthFt * CPF;
    const cell = o.cell ?? Math.max(0.5, Math.floor(Math.min(along / (need + 20), across / 48) * 2) / 2);
    o = { ...o, cell, u0: o.u0 ?? Math.round((along / cell - need) / 2), vc: o.vc ?? across / 2 };
    const cols = Math.ceil(o.w / o.cell), rows = Math.ceil(o.h / o.cell);
    S = { ...o, cols, rows, U: o.vertical ? rows : cols, V: o.vertical ? cols : rows, road: Math.round(o.widthFt * CPF) };
    S.v0 = Math.round(o.vc / o.cell) - 20; // the crossing is 10 ft deep
    const dpr = Math.min(3, devicePixelRatio || 1);
    canvas.width = Math.round(o.w * dpr); canvas.height = Math.round(o.h * dpr); S.dpr = dpr;
    buf = document.createElement("canvas"); buf.width = cols; buf.height = rows;
    S.img = buf.getContext("2d").createImageData(cols, rows);
    waiting = ground(0); flooded = null;
  }
  const at = (u, v) => (S.vertical ? (S.rows - 1 - u) * S.cols + v : v * S.cols + u);
  const put = (arr, u, v, c, a = 1) => {
    u = Math.round(u); v = Math.round(v);
    if (u < 0 || v < 0 || u >= S.U || v >= S.V) return;
    const i = at(u, v) * 4;
    for (let k = 0; k < 3; k++) arr[i + k] = arr[i + k] * (1 - a) + c[k] * a;
    arr[i + 3] = 255;
  };
  /* light of waiting cars: they stand just outside the picture, one per lane, facing the crossing */
  function light(u, v, green) {
    const ft = (u - S.u0) / CPF, half = S.widthFt / 2, lanes = Math.max(1, Math.round(half / 12));
    if (ft < 0 || ft > S.widthFt) return 0;
    const first = ft < half; // near half: cars come from v = 0; far half: from the other edge
    const lw = half / lanes, k = Math.floor((first ? ft : ft - half) / lw);
    const mid = (first ? 0 : half) + (k + 0.5) * lw, d = (first ? v : S.V - 1 - v) / CPF + 3;
    if (hash(k + (first ? 3 : 9), 5) < 0.12) return 0;
    let L = 0;
    for (const s of [-2.2, 2.2]) { const x = ft - mid - s, spread = 0.75 + d * 0.13; L += Math.exp(-(x * x) / (2 * spread * spread)) * Math.exp(-d / (green ? 26 : 8.5)); }
    return L * (green ? 1.5 : 1.05);
  }
  function ground(green) {
    const base = new Uint8ClampedArray(S.cols * S.rows * 4);
    for (let u = 0; u < S.U; u++) for (let v = 0; v < S.V; v++) {
      const r = u - S.u0, h = hash(u, v), b = B[(u & 3) + (v & 3) * 4];
      let c;
      if (r < 0 || r >= S.road) {
        const e = r < 0 ? -1 - r : r - S.road;
        c = e < 2 ? C.kerb : (e - 2) % 20 === 19 || ((v - S.v0) % 20 + 20) % 20 === 0 ? C.joint : h > 0.93 ? C.tar2 : C.walk;
        if (e >= 2 && e < 10 && v >= S.v0 + 4 && v < S.v0 + 36 && e % 2 === 0 && v % 2 === 0) c = C.kerb; // tactile paving
      } else {
        const L = light(u, v, green);
        c = h > 0.9 ? C.tar2 : h < 0.08 ? C.night : C.tar;
        if (L > b * 0.55) c = C.beam1; if (L > 0.22 + b * 0.5) c = C.beam2; if (L > 0.55 + b * 0.55) c = C.beam3;
        const inX = v >= S.v0 && v < S.v0 + 40, bar = ((r - 4) % 16 + 16) % 16 < 8 && r >= 4 && r < S.road - 3;
        if (inX && bar) {
          const worn = hash(u >> 1, v >> 1) * 0.45 + h * 0.55;
          if (worn > 0.24) c = green && L > 0.2 + b * 0.5 ? C.flood : L > 0.12 + b * 0.34 ? C.paintLit : worn > 0.36 || b > 0.4 ? C.paint : C.wear;
        }
        const mid = S.road / 2;
        if ((v < S.v0 - 8 || v >= S.v0 + 48) && (Math.abs(r - mid + 0.5) === 1.5) && h > 0.15) c = C.yellow;
        for (const [from, dir] of [[S.v0 - 18, 0], [S.v0 + 56, 1]]) if (v >= from && v < from + 3 && (dir ? r > mid + 3 : r < mid - 4) && h > 0.2) c = C.paint; // stop lines
      }
      const y = S.vertical ? S.U - 1 - u : v, edge = Math.min(y, S.rows - 1 - y); // the plan dissolves into the page
      if (edge < 9 && b * 9 > edge) c = C.night;
      const i = at(u, v) * 4; base[i] = c[0]; base[i + 1] = c[1]; base[i + 2] = c[2]; base[i + 3] = 255;
    }
    return base;
  }
  const SHOE = ["##.", "##.", "...", "###", "###", "##."]; // heel to toe, inner side first
  function shoe(a, u, side, c, alpha, lane = 0) { SHOE.forEach((r, x) => [...r].forEach((q, y) => q === "#" && put(a, u + x - 3, S.v0 + 20 + lane + (side ? 2 + y : -3 - y), c, alpha))); }
  function person(a, ft, step, c, lane = 0) {
    const u = Math.round(S.u0 + ft * CPF), m = S.v0 + 20 + lane;
    shoe(a, u + (step ? 4 : 0), 1, c, 1, lane); shoe(a, u + (step ? 0 : 4), 0, c, 1, lane);
    const fill = (rx, ry, k) => { for (let x = -8; x < 8; x++) for (let y = -9; y < 9; y++) if (((x + 0.5) / rx) ** 2 + ((y + 0.5) / ry) ** 2 <= 1) put(a, u + x, m + y, k); };
    fill(4.4, 7.4, C.dark); fill(3.2, 6.4, C.coat); fill(3.9, 3.9, C.dark); fill(2.7, 2.7, c); // shoulders, then head
  }
  /* f.prints [{ft, side, c, a, lane}]; f.lines [{ft, c, a}]; f.gap {from, to, a, hot} = road not covered when time ended;
     f.you ft|null, f.step 0|1, f.c colour, f.lane; f.ghost {ft, step, lane, c} = a second walker;
     f.dim 0..1 = how much of the paint has gone dark; f.flood 0..1 = how far the released light has reached in from both sides */
  function draw(f) {
    if (!S) return;
    const a = S.img.data, flood = f.flood || 0, dim = f.dim || 0;
    if (flood >= 1) a.set((flooded ??= ground(1)));
    else a.set(waiting);
    if (flood > 0 && flood < 1) {
      flooded ??= ground(1);
      for (let u = 0; u < S.U; u++) for (let v = 0; v < S.V; v++) {
        const d = ((u - S.u0) * 2 < S.road ? v : S.V - 1 - v) / S.V;
        if (d < flood * 1.15 - B[(u & 3) + (v & 3) * 4] * 0.15) { const i = at(u, v) * 4; a[i] = flooded[i]; a[i + 1] = flooded[i + 1]; a[i + 2] = flooded[i + 2]; }
      }
    }
    if (dim > 0 && flood < 1) for (let u = S.u0 + 4; u < S.u0 + S.road - 3; u++) for (let v = S.v0; v < S.v0 + 40; v++) {
      if (((u - S.u0 - 4) % 16) < 8 && hash(u + 31, v + 77) < dim) { const d = ((u - S.u0) * 2 < S.road ? v : S.V - 1 - v) / S.V; if (d >= flood * 1.15) put(a, u, v, C.wear, 0.85); }
    }
    const U = (ft) => S.u0 + ft * CPF;
    if (f.gap && f.gap.to > f.gap.from) { // road not covered when time ended
      const p = Math.round(U(f.gap.from)), q = Math.round(U(f.gap.to));
      for (let u = p; u < q; u++) for (let v = S.v0; v < S.v0 + 40; v++) {
        const rim = v < S.v0 + 1 || v > S.v0 + 38 || u === p || u === q - 1;
        if (rim ? (u + v) % 4 < 2 : u % 4 === 1 && v % 4 === 1) put(a, u, v, C.out, f.gap.a ?? 1); else { put(a, u, v, C.night, (f.gap.hot ? 0.86 : 0.62) * (f.gap.a ?? 1)); if (f.gap.hot && (u + v) % 2 === 0) put(a, u, v, C.out, 0.3); }
      }
    }
    for (const l of f.lines || []) for (let v = S.v0 - 5; v < S.v0 + 45; v++) if (v % 3 !== 2) put(a, U(l.ft), v, C[l.c], l.a ?? 1);
    for (const p of f.prints || []) {
      const lane = p.lane || 0;
      for (let x = -4; x < 4; x++) for (let y = -1; y < 4; y++) put(a, U(p.ft) + x, S.v0 + 20 + lane + (p.side ? 2 + y : -3 - y), C.dark, 0.5 * p.a);
      shoe(a, U(p.ft), p.side, C[p.c], p.a, lane);
    }
    if (f.ghost) person(a, f.ghost.ft, f.ghost.step, C[f.ghost.c || "ghost"], f.ghost.lane);
    if (f.you != null) person(a, f.you, f.step, C[f.c || "bone"], f.lane);
    buf.getContext("2d").putImageData(S.img, 0, 0);
    const k = S.cell * S.dpr; g.imageSmoothingEnabled = false;
    g.drawImage(buf, 0, 0, S.cols * k, S.rows * k);
    if (S.cell >= 4) { // hairline between cells, so a cell can be counted
      g.fillStyle = "rgba(20,11,7,.42)"; const t = Math.max(1, Math.round(S.dpr));
      for (let x = 0; x <= S.cols; x++) g.fillRect(Math.round(x * k), 0, t, canvas.height);
      for (let y = 0; y <= S.rows; y++) g.fillRect(0, Math.round(y * k), canvas.width, t);
      for (const [y0, y1] of [[0, 9 * k], [canvas.height, canvas.height - 9 * k]]) { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, "#1f130e"); q.addColorStop(1, "rgba(31,19,14,0)"); g.fillStyle = q; g.fillRect(0, Math.min(y0, y1), canvas.width, 9 * k); }
    }
  }
  return { layout, draw, get S() { return S; }, px: (ft) => (S.vertical ? S.h - 0 - (S.u0 + ft * CPF) * S.cell - (S.h - S.rows * S.cell) : (S.u0 + ft * CPF) * S.cell),
    ft: (x, y) => ((S.vertical ? S.rows - y / S.cell : x / S.cell) - S.u0) / CPF };
}

/* The signal is a real LED matrix. h = steady or flashing hand, w = walking person. */
const ICON = {
  h: ["....#.#.....", "..#.#.#.#...", "..#.#.#.#...", "..#.#.#.#...", "..#.#.#.#...", "..#######.#.", "..#######.##", "..#########.", "..########..", "..#######...", "...#####....", "...#####...."],
  w: [".....##.....", ".....##.....", "....###.....", "...#####....", "..#.###.#...", "..#.###..#..", "..#.##......", "....###.....", "...##.##....", "...#...#....", "..#....#....", ".##....##..."],
};
const DIG = ["111101101101111", "010110010010111", "111001111100111", "111001011001111", "101101111001001", "111100111001111", "111100111101111", "111001001010010", "111101111101111", "111101111001111"];
export function Signal(canvas, led) {
  const g = canvas.getContext("2d"), W = 27, H = 14, dpr = Math.min(3, devicePixelRatio || 1);
  canvas.width = W * led * dpr; canvas.height = H * led * dpr; canvas.style.width = W * led + "px"; canvas.style.height = H * led + "px";
  let was = "";
  return (icon, n, on = true) => {
    const key = icon + n + on; if (key === was) return; was = key;
    g.setTransform(dpr * led, 0, 0, dpr * led, 0, 0); g.clearRect(0, 0, W, H);
    const dot = (x, y, c) => { g.fillStyle = c; g.beginPath(); g.arc(x + 0.5, y + 0.5, 0.36, 0, 7); g.fill(); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) dot(x, y, "#3a271d");
    if (on) ICON[icon].forEach((r, y) => [...r].forEach((q, x) => q === "#" && dot(x + 1, y + 1, icon === "h" ? "#ff6a2b" : "#fff0da")));
    if (n != null && n > 0) String(n).padStart(2, " ").split("").forEach((d, i) => { if (d === " ") return; [...DIG[+d]].forEach((q, k) => { if (q === "1") for (const yy of [0, 1]) dot(16 + i * 5 + (k % 3), 2 + Math.floor(k / 3) * 2 + yy, "#ff6a2b"); }); });
  };
}

/* One footprint per half second, coloured by what the signal says at that moment. */
export function footprints(t, fps, widthFt, { from = 0, to = widthFt, lane = 0, trod = Infinity, over = 1 } = {}) {
  const out = [];
  for (let k = 1, ft; (ft = k * 0.5 * fps) < widthFt; k++) {
    if (ft < from || ft > to) continue;
    const p = t.phase(t.clock(ft));
    out.push({ ft, side: k % 2, lane, c: p === "over" ? "outDim" : p === "hand" ? "wait" : "bone", a: ft <= trod ? (p === "over" ? over : 1) : 0.2 });
  }
  return out;
}

export function still(canvas, { widthFt, walkSec, handSec, bufferSec, fps, late = true, vertical = false }) {
  const t = timing({ widthFt, walkSec, handSec, bufferSec }, fps, late), s = Street(canvas);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return { px: () => 0 };
  s.layout({ w, h, widthFt, vertical });
  s.draw({
    prints: footprints(t, fps, widthFt), you: t.endFt, c: t.late ? "out" : "bone",
    lines: t.late ? [{ ft: t.endFt, c: "out" }] : [], gap: t.late ? { from: t.endFt, to: widthFt } : null,
  });
  return { px: s.px };
}
