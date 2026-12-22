/* Ambler core: who is still on the road when the signal time ends.
   Pure ES module: no dependencies, no DOM, no clock, no Math.random.

   It is an estimate from published walking speeds, not a measurement of a crosswalk.

   Every public function returns a plain object:
     { ok: true, ... }                    the answer
     { ok: false, field, message }        what is wrong with the input, in plain English
   It never throws on bad input and never returns NaN.

   THE MODEL
   - Speeds inside a group follow a normal curve cut off at minMps and maxMps
     (see speeds.json, assumptions) and rescaled so the shares add up to 1.
   - The clock for a person starts with a foot ALREADY ON THE ROAD, then a steady speed. No time is added
     for the first step: the real result can only be worse, and that is one assumption less.
   - Time ends when cross traffic is released: WALK + flashing hand + buffer.
   - A person is late if they need more time than that.

   THREE MOMENTS, never mix them up. `when` is one of:
     "walkStart"  a foot is on the road the moment WALK lights up
     "walkEnd"    a foot is on the road in the last instant WALK is lit
     "uniform"    at any moment of WALK, all equally likely
   Going after WALK, on the flashing hand, is possible only in outcome(), by a number. */
import speeds from "./data/speeds.json" with { type: "json" };
import rules from "./data/rules.json" with { type: "json" };

export const FT_TO_M = 0.3048; // exact by definition
export const WHEN = Object.freeze(["walkStart", "walkEnd", "uniform"]);
export const DISCLAIMER = "Estimate from published walking speeds, not a measurement of this crosswalk.";

const R = rules.rules, LIM = rules.limits, MODEL = speeds.model;
export const groups = speeds.groups.map((g) => ({
  id: g.id, label: g.label, sex: g.sex, ages: g.ages, main: g.main, meanMps: g.meanMps.value,
  sdMps: g.sdMps.value, sdDerived: g.sdMps.derived === true, sdNote: g.sdMps.note ?? null, n: g.n ?? null, verified: g.meanMps.verified, source: g.meanMps.source, note: g.note ?? null
}));
export const defaults = Object.freeze({
  minMps: MODEL.minMps.value, maxMps: MODEL.maxMps.value,
  bufferSec: rules.example.bufferSec.value,
  walkSec: rules.example.walkSec.value, widthFt: rules.example.widthFt.value,
  targetShare: rules.target.lateShare.value
});

/* ---------- input checks ---------- */
class BadInput extends Error { constructor(field, message) { super(message); this.field = field; } }
const bad = (field, message) => { throw new BadInput(field, message); };
const guard = (fn) => (...args) => {
  try { return { ok: true, ...fn(...args) }; }
  catch (e) { if (e instanceof BadInput) return { ok: false, field: e.field, message: e.message }; throw e; }
};
function num(v, field, name, min, max, unit = "") {
  if (v === undefined || v === null || v === "") bad(field, `Enter ${name}.`);
  if (typeof v !== "number" || !Number.isFinite(v)) bad(field, `${cap(name)} must be a number.`);
  if (v < min || v > max) bad(field, `${cap(name)} must be between ${min} and ${max}${unit}.`);
  return v;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const MAXS = LIM.maxSeconds.value;
const width = (v) => num(v, "widthFt", "the crosswalk width", LIM.minWidthFt.value, LIM.maxWidthFt.value, " feet");
const secs = (v, field, name) => num(v, field, name, 0, MAXS, " seconds");
const object = (v, field, what) => (v !== null && typeof v === "object" && !Array.isArray(v) ? v : bad(field, `${what} is missing.`));
const options = (o) => (o === undefined ? {} : object(o, "options", "The options object"));
const whenOf = (w) => (WHEN.includes(w) ? w : bad("when", `Choose when the person sets off: ${WHEN.join(", ")}.`));

/* A group is an id from speeds.json or { meanMps, sdMps }: no spread is ever assumed. opts.sdMps, minMps and maxMps override. */
function speedsOf(group, opts) {
  let g = group;
  if (typeof group === "string") g = groups.find((x) => x.id === group) ?? bad("group", `There is no group called "${group.slice(0, 40)}".`);
  object(g, "group", "The group of walkers");
  const lo = num(opts.minMps ?? defaults.minMps, "minMps", "the slowest speed", 0.01, 5, " m/s");
  const hi = num(opts.maxMps ?? defaults.maxMps, "maxMps", "the fastest speed", 0.01, 5, " m/s");
  if (hi <= lo) bad("maxMps", "The fastest speed must be higher than the slowest speed.");
  const mean = num(g.meanMps, "meanMps", "the average speed", lo, hi, " m/s");
  const sd = num(opts.sdMps ?? g.sdMps, "sdMps", "the spread of speeds", 0.01, 1, " m/s");
  return { id: g.id ?? "custom", mean, sd, lo, hi };
}
function mixOf(mix, opts) {
  const list = typeof mix === "string" ? [{ group: mix, weight: 1 }] : mix;
  if (!Array.isArray(list) || !list.length) bad("mix", "Choose at least one group of walkers.");
  const parts = list.map((p) => {
    object(p, "mix", "A group in the mix");
    return { s: speedsOf(p.group, opts), w: num(p.weight ?? 1, "weight", "the share of a group", 0, 1e9) };
  });
  const total = parts.reduce((a, p) => a + p.w, 0);
  if (!(total > 0)) bad("mix", "At least one group must have a share above zero.");
  return parts.map((p) => ({ s: p.s, w: p.w / total }));
}
function signalOf(sig) {
  object(sig, "signal", "The signal timing");
  return {
    widthFt: width(sig.widthFt),
    walk: secs(sig.walkSec, "walkSec", "the WALK time"),
    flash: secs(sig.flashSec, "flashSec", "the flashing hand time"),
    buffer: secs(sig.bufferSec ?? defaults.bufferSec, "bufferSec", "the buffer time")
  };
}

/* ---------- the speed curve ---------- */
/* Upper tail of the standard normal curve: a series near 0, a continued fraction further out. */
function upperTail(z) {
  if (z < 0) return 1 - upperTail(-z);
  const pdf = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
  if (z < 3) {
    let term = z, sum = z;
    for (let k = 3; k < 200 && term > 1e-17; k += 2) { term *= z * z / k; sum += term; }
    return 0.5 - pdf * sum;
  }
  let f = z;
  for (let k = 60; k > 0; k--) f = z + k / f;
  return pdf / f;
}
const below = (s, v) => upperTail((s.mean - v) / s.sd);
/* Share of the group slower than v, with the curve cut at lo and hi. */
function shareSlower(s, v) {
  if (v <= s.lo) return 0;
  if (v >= s.hi) return 1;
  const a = below(s, s.lo), b = below(s, s.hi);
  return Math.min(1, Math.max(0, (below(s, v) - a) / (b - a)));
}
/* availableSec counts from the first foot on the road. */
const late = (s, widthFt, availableSec) => (availableSec <= 0 ? 1 : shareSlower(s, widthFt * FT_TO_M / availableSec));
const lateMix = (parts, w, sec) => parts.reduce((sum, p) => sum + p.w * late(p.s, w, sec), 0);
const PANELS = 400; // Simpson's rule, checked against finer steps in the tests
function lateSignal(parts, sig, when) {
  const end = sig.walk + sig.flash + sig.buffer;
  if (when === "walkStart") return lateMix(parts, sig.widthFt, end);
  if (when === "walkEnd" || sig.walk === 0) return lateMix(parts, sig.widthFt, end - sig.walk);
  let sum = 0;
  for (let i = 0; i <= PANELS; i++) sum += (i === 0 || i === PANELS ? 1 : i % 2 ? 4 : 2) * lateMix(parts, sig.widthFt, end - sig.walk * i / PANELS);
  return Math.min(1, sum / (3 * PANELS));
}

/* ---------- units ---------- */
export const feetToMetres = guard((ft) => ({ metres: num(ft, "feet", "the length in feet", 0, 1e6) * FT_TO_M }));
export const metresToFeet = guard((m) => ({ feet: num(m, "metres", "the length in metres", 0, 1e6) / FT_TO_M }));
/* For a form field: takes a number or typed text such as "48" or "14.6". unit is "ft" or "m". */
export const parseWidth = guard((value, unit = "ft") => {
  if (unit !== "ft" && unit !== "m") bad("unit", "Choose feet or metres.");
  let v = value;
  if (typeof v === "string") {
    const t = v.trim();
    if (!t) bad("widthFt", "Enter the crosswalk width.");
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) bad("widthFt", "Type the width as a plain number, for example 48.");
    v = Number(t);
  }
  if (unit === "ft") return { widthFt: width(v) };
  const lo = Math.ceil(LIM.minWidthFt.value * FT_TO_M * 100) / 100, hi = Math.floor(LIM.maxWidthFt.value * FT_TO_M * 100) / 100;
  return { widthFt: num(v, "widthFt", "the crosswalk width", lo, hi, " metres") / FT_TO_M };
});

/* ---------- the usual calculation, one pedestrian at one speed ---------- */
/* rule(48) -> the usual minimum times, with every step of the arithmetic.
   opts: walkSec, bufferSec, clearanceSpeedFps, totalSpeedFps, setbackFt.
   The buffer may count toward the clearance time, so there are two flashing hand times:
   flashSec (clearance shown in full, the buffer is extra) and flashMinSec (buffer counted in).
   bufferSec may be what was seen on site, so it is not checked against the usual 2 s minimum. */
export const rule = guard((widthFt, opts) => {
  const o = options(opts), w = width(widthFt);
  const v1 = num(o.clearanceSpeedFps ?? R.clearanceSpeedFps.value, "clearanceSpeedFps", "the clearance speed", 0.5, 10, " ft/s");
  const v2 = num(o.totalSpeedFps ?? R.totalSpeedFps.value, "totalSpeedFps", "the total time speed", 0.5, 10, " ft/s");
  const setback = num(o.setbackFt ?? R.setbackFt.value, "setbackFt", "the distance behind the curb", 0, 100, " feet");
  const walkIn = secs(o.walkSec ?? R.minWalkSec.value, "walkSec", "the WALK time");
  const buffer = num(o.bufferSec ?? defaults.bufferSec, "bufferSec", "the buffer time", 0, MAXS, " seconds");
  const up = (x) => Math.ceil(x - 1e-9), r2 = (x) => String(Math.round(x * 100) / 100);
  const clearanceExact = w / v1, clearanceSec = up(clearanceExact);
  const totalExact = (w + setback) / v2, totalSec = up(totalExact);
  const walkSec = Math.max(walkIn, totalSec - clearanceSec), flashMinSec = Math.max(0, up(clearanceExact - buffer));
  return {
    widthFt: w, clearanceExact, clearanceSec, totalExact, totalSec, walkSec, bufferSec: buffer, flashSec: clearanceSec, flashMinSec,
    walkRaised: walkSec > walkIn,
    steps: [
      { name: "Clearance time", text: `${r2(w)} ft / ${r2(v1)} ft/s = ${r2(clearanceExact)} s, rounded up to ${clearanceSec} s` },
      { name: "WALK and clearance together", text: `(${r2(w)} ft + ${r2(setback)} ft) / ${r2(v2)} ft/s = ${r2(totalExact)} s, rounded up to ${totalSec} s` },
      { name: "WALK", text: `the larger of ${r2(walkIn)} s and ${totalSec} - ${clearanceSec} = ${totalSec - clearanceSec} s, so ${r2(walkSec)} s` },
      { name: "Flashing hand, if the buffer counts toward clearance", text: `${r2(clearanceExact)} s - ${r2(buffer)} s, rounded up to ${flashMinSec} s` }
    ]
  };
});

/* ---------- shares ---------- */
/* Share (0 to 1) of one group that needs more than availableSec.
   availableSec runs from the first foot on the road until cross traffic is released. */
export const shareLate = guard((group, widthFt, availableSec, opts) =>
  ({ share: late(speedsOf(group, options(opts)), width(widthFt), secs(availableSec, "availableSec", "the available time")) }));

/* Share late for a real signal: { widthFt, walkSec, flashSec, bufferSec } and one of the three moments.
   mix is a group id or [{ group, weight }]. opts: sdMps, minMps, maxMps. */
export const shareLateAt = guard((mix, signal, when, opts) => {
  const o = options(opts);
  return { when: whenOf(when), share: lateSignal(mixOf(mix, o), signalOf(signal), when) };
});

/* ---------- seconds needed ---------- */
const targetOf = (t) => {
  const v = num(t ?? defaults.targetShare, "targetShare", "the accepted late share", 0, 1);
  return v < 1 ? v : bad("targetShare", "The accepted late share must be below 1.");
};
/* Smallest whole number for which test(n) is true. test must stay true once it is. */
function smallest(test) {
  let hi = 1;
  if (test(0)) return 0;
  while (!test(hi)) { hi *= 2; if (hi > 1e6) return null; }
  let lo = hi >> 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (test(mid)) hi = mid; else lo = mid; }
  return hi;
}
const NEVER = "No time up to a million seconds is enough for these settings.";
/* Smallest whole number of seconds, from the first foot on the road until cross traffic is released,
   that leaves at most targetShare of the mix on the road. */
export const neededSeconds = guard((mix, widthFt, targetShare, opts) => {
  const o = options(opts), parts = mixOf(mix, o), w = width(widthFt), t = targetOf(targetShare);
  const seconds = smallest((s) => lateMix(parts, w, s) <= t) ?? bad("targetShare", NEVER);
  return { seconds, share: lateMix(parts, w, seconds) };
});
/* Same question for the flashing hand alone; WALK and buffer stay as they are. signal.flashSec is not used. */
export const neededFlash = guard((mix, signal, when, targetShare, opts) => {
  const o = options(opts), parts = mixOf(mix, o), t = targetOf(targetShare);
  const sig = signalOf({ ...object(signal, "signal", "The signal timing"), flashSec: 0 });
  whenOf(when);
  const flashSec = smallest((s) => lateSignal(parts, { ...sig, flash: s }, when) <= t) ?? bad("targetShare", NEVER);
  return { flashSec, share: lateSignal(parts, { ...sig, flash: flashSec }, when) };
});

/* ---------- people ---------- */
function random(seed) { // mulberry32: same seed, same crowd
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function speedAtShare(s, p) { // the speed that a share p of the group is slower than
  let lo = s.lo, hi = s.hi;
  for (let i = 0; i < 45; i++) { const mid = (lo + hi) / 2; if (shareSlower(s, mid) < p) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
/* n people. Group sizes follow the weights exactly (largest remainder), the order is shuffled.
   opts.sampling: "random" (default) draws each speed; "even" spreads speeds evenly over the curve,
   so the dots on the page agree with the computed share to within about one dot per group.
   walkFraction says at which part of WALK the person goes when `when` is "uniform". */
export const crowd = guard((mix, n, seed = 1, opts) => {
  const o = options(opts), parts = mixOf(mix, o);
  num(n, "n", "the number of people", 1, LIM.maxPeople.value);
  if (!Number.isInteger(n)) bad("n", "The number of people must be a whole number.");
  num(seed, "seed", "the seed", 0, 4294967295);
  if (!Number.isInteger(seed)) bad("seed", "The seed must be a whole number.");
  const sampling = o.sampling ?? "random";
  if (sampling !== "random" && sampling !== "even") bad("sampling", 'Sampling must be "random" or "even".');
  const next = random(seed), counts = parts.map((p) => Math.floor(p.w * n + 1e-9));
  let left = n - counts.reduce((a, b) => a + b, 0);
  parts.map((p, i) => [p.w * n - counts[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { counts[i]++; left--; } });
  const people = [];
  parts.forEach(({ s }, i) => {
    for (let k = 0; k < counts[i]; k++) {
      let v;
      if (sampling === "even") v = speedAtShare(s, (k + 0.5) / counts[i]);
      else do v = s.mean + s.sd * Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()); while (v < s.lo || v > s.hi);
      people.push({ group: s.id, speedMps: v, speedFps: v / FT_TO_M, walkFraction: next() });
    }
  });
  for (let i = people.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [people[i], people[j]] = [people[j], people[i]]; }
  return { people };
});
function personOf(p) {
  object(p, "person", "The person");
  return {
    fps: num(p.speedFps, "speedFps", "the walking speed", 0.01, 30, " ft/s"),
    fraction: num(p.walkFraction ?? 0, "walkFraction", "the part of WALK", 0, 1)
  };
}
/* Feet from the near curb, t seconds after the first foot is on the road. */
export const positionAt = guard((person, t, widthFt) => {
  const p = personOf(person), w = width(widthFt);
  num(t, "t", "the time", -MAXS * 4, MAXS * 4, " seconds");
  return { feet: Math.min(w, Math.max(0, t * p.fps)) };
});
/* What happens to one person. `when` is one of the three moments, or a number:
   seconds after WALK lit, which may fall on the flashing hand or later.
   startedOn: "walk", "flashing hand", "buffer" or "after". The last instant of WALK counts as "walk". */
export const outcome = guard((person, widthFt, walkSec, flashSec, bufferSec, when = "walkStart") => {
  const p = personOf(person), sig = signalOf({ widthFt, walkSec, flashSec, bufferSec }), end = sig.walk + sig.flash + sig.buffer;
  const startAtSec = typeof when === "number" ? secs(when, "when", "the moment of setting off")
    : { walkStart: 0, walkEnd: sig.walk, uniform: p.fraction * sig.walk }[whenOf(when)];
  const startedOn = startAtSec <= sig.walk ? "walk" : startAtSec <= sig.walk + sig.flash ? "flashing hand" : startAtSec <= end ? "buffer" : "after";
  const need = sig.widthFt / p.fps, arrivesAtSec = startAtSec + need, across = need <= end - startAtSec;
  return {
    across, startedOn, startAtSec, arrivesAtSec, endSec: end,
    feetLeft: across ? 0 : Math.min(sig.widthFt, sig.widthFt - Math.max(0, end - startAtSec) * p.fps),
    secondsShort: across ? 0 : arrivesAtSec - end
  };
});
