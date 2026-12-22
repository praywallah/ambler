import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../core.js";

const ok = (r) => { assert.equal(r.ok, true, r.message); return r; };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} ${a} vs ${b}`);
const share = (...a) => ok(C.shareLate(...a)).share;
const at = (...a) => ok(C.shareLateAt(...a)).share;
const SIG = { widthFt: 48, walkSec: 7, flashSec: 14, bufferSec: 3 };
const IDS = C.groups.map((g) => g.id);

test("rule: 48 ft worked by hand", () => {
  const r = ok(C.rule(48));
  // 48 / 3.5 = 13.71 -> 14. (48 + 6) / 3 = 18. WALK max(7, 18 - 14 = 4) = 7. 14 - 3 = 11.
  assert.deepEqual([r.clearanceSec, r.totalSec, r.walkSec, r.flashSec, r.flashMinSec, r.walkRaised], [14, 18, 7, 14, 11, false]);
  assert.match(r.steps[0].text, /48 ft \/ 3\.5 ft\/s = 13\.71 s, rounded up to 14 s/);
});
test("rule: a very wide street needs more WALK, exact divisions are not rounded up", () => {
  const r = ok(C.rule(210)); // 210 / 3.5 = 60. 216 / 3 = 72. WALK 72 - 60 = 12.
  assert.deepEqual([r.clearanceSec, r.totalSec, r.walkSec, r.walkRaised], [60, 72, 12, true]);
  assert.equal(ok(C.rule(49)).clearanceSec, 14);
  // The buffer counted in: 13.71 - 2.5 = 11.21 -> 12. A long buffer never makes the hand negative.
  assert.deepEqual([0, 2, 2.5, 3, 30].map((b) => ok(C.rule(48, { bufferSec: b })).flashMinSec), [14, 12, 12, 11, 0]);
});

test("shareLate: worked by hand with the normal table", () => {
  const g = { meanMps: 1, sdMps: 0.2 }, w = 50; // 15.24 m
  near(share(g, w, 15.24), 0.5, 1e-4);               // needs 1.0 m/s, the average
  near(share(g, w, 15.24 / 0.8), 0.158655, 1e-4);    // one SD slower
  near(share(g, w, 15.24 / 1.2), 0.841345, 1e-4);    // one SD faster
  near(share(g, w, 15.24 / 0.6), 0.02275, 1e-4);     // two SD slower
  assert.equal(share(g, w, 0), 1);                   // no time left to walk
  assert.equal(share(g, w, 15.24 / 0.05 + 0.001), 0); // the slowest modelled person makes it
});
test("48 ft by hand: a foot on the road in the last instant of WALK, 17 s left", () => {
  // 48 ft = 14.6304 m. 14.6304 / 17 = 0.8606 m/s is needed. z = (0.8606 - 0.8) / 0.3 = 0.202, table 0.5800.
  // Cut at 0.05 m/s, z = -2.5, 0.0062: (0.5800 - 0.0062) / (1 - 0.0062) = 0.5774, about 58 in 100.
  near(share({ meanMps: 0.8, sdMps: 0.3 }, 48, 17), 0.5774, 5e-4);
  // As WALK lights: 24 s, 0.6096 m/s, z = -0.635, table 0.2628, after the cut 0.2582, about 26 in 100.
  near(share({ meanMps: 0.8, sdMps: 0.3 }, 48, 24), 0.2582, 5e-4);
  // Ruth: 0.8 / 0.3048 = 2.6247 ft/s. 17 s * 2.6247 = 44.62 ft, 3.38 ft short. 48 / 2.6247 = 18.288 s, 1.288 s late.
  const o = ok(C.outcome({ speedFps: 0.8 / 0.3048 }, 48, 7, 14, 3, "walkEnd"));
  near(o.feetLeft, 3.38, 0.005); near(o.secondsShort, 1.288, 0.0005);
});
test("the three moments: figures at 48 ft and their order", () => {
  near(at("women65", SIG, "walkStart"), 0.26, 0.005);
  near(at("women65", SIG, "walkEnd"), 0.58, 0.005);
  assert.ok(at("men50", SIG, "walkEnd") < 0.01);
  for (const id of IDS) {
    const [a, b, c] = ["walkStart", "uniform", "walkEnd"].map((w) => at(id, SIG, w));
    assert.ok(a <= b && b <= c, id);
  }
  near(at("women65", SIG, "walkStart"), share("women65", 48, 24), 1e-12);
  near(at("women65", SIG, "walkEnd"), share("women65", 48, 17), 1e-12);
  assert.equal(at("women65", { ...SIG, walkSec: 0 }, "uniform"), at("women65", { ...SIG, walkSec: 0 }, "walkEnd"));
});
test("uniform agrees with a much finer average", () => {
  for (const sig of [SIG, { widthFt: 120, walkSec: 60, flashSec: 5, bufferSec: 0 }]) {
    let sum = 0; const N = 40000, end = sig.walkSec + sig.flashSec + sig.bufferSec;
    for (let i = 0; i < N; i++) sum += share("women65", sig.widthFt, end - sig.walkSec * (i + 0.5) / N);
    near(at("women65", sig, "uniform"), sum / N, 1e-4);
  }
});

test("more seconds never makes more people late, wider never fewer", () => {
  for (const id of IDS) {
    for (let w = 6; w <= 300; w += 14) { let p = 1; for (let s = 0; s <= 200; s++) { const x = share(id, w, s); assert.ok(x <= p + 1e-12 && x >= 0 && x <= 1); p = x; } }
    for (let s = 5; s <= 120; s += 5) { let p = 0; for (let w = 6; w <= 300; w += 2) { const x = share(id, w, s); assert.ok(x >= p - 1e-12); p = x; } }
  }
  for (const when of C.WHEN) {
    for (const key of ["flashSec", "bufferSec"]) { let p = 1; for (let s = 0; s <= 60; s++) { const x = at("women65", { ...SIG, [key]: s }, when); assert.ok(x <= p + 1e-12); p = x; } }
    let p = 0; for (let w = 6; w <= 200; w += 2) { const x = at("women65", { ...SIG, widthFt: w }, when); assert.ok(x >= p - 1e-12); p = x; }
  }
});

test("exact share agrees with 200000 simulated people to 0.5 points", () => {
  for (const [mix, seed, opts] of [["women65", 7], ["men65", 8], ["women76", 9], [[{ group: "men50", weight: 1 }, { group: "women80", weight: 3 }], 10], ["women65", 11, { sdMps: 0.3 }]]) {
    const { people } = ok(C.crowd(mix, 200000, seed, opts));
    for (const when of C.WHEN) {
      let late = 0;
      for (const p of people) if (!C.outcome(p, 48, 7, 14, 3, when).across) late++;
      near(late / people.length, at(mix, SIG, when, opts), 0.005, `${JSON.stringify(mix)} ${when}`);
    }
  }
});

test("neededSeconds and neededFlash are the smallest, by trying every second", () => {
  const mixes = ["women65", "men50", "women76", [{ group: "women65", weight: 1 }, { group: "men50", weight: 1 }]];
  for (const mix of mixes) for (const w of [20, 48, 96]) for (const t of [0, 0.01, 0.05, 0.2, 0.5]) {
    const list = typeof mix === "string" ? [{ group: mix, weight: 1 }] : mix;
    const lateAt = (s) => list.reduce((a, p) => a + share(p.group, w, s) / list.length, 0);
    let s = 0; while (lateAt(s) > t) s++;
    assert.equal(ok(C.neededSeconds(mix, w, t)).seconds, s);
    for (const when of C.WHEN) {
      let f = 0; while (at(mix, { ...SIG, widthFt: w, flashSec: f }, when) > t) f++;
      assert.equal(ok(C.neededFlash(mix, { ...SIG, widthFt: w }, when, t)).flashSec, f);
    }
  }
  // By hand, with the curve cut at 0.05 m/s (z = -2.5, 0.0062 below it): 0.0062 + 0.05 * 0.9938 = 0.0559,
  // z = -1.590, speed 0.8 - 1.590 * 0.3 = 0.323 m/s, 14.630 / 0.323 = 45.3 -> 46.
  assert.equal(ok(C.neededSeconds([{ group: { meanMps: 0.8, sdMps: 0.3 } }], 48, 0.05)).seconds, 46);
});

test("crowd: same seed same people, sizes follow the mix, even sampling matches the share", () => {
  const mix = [{ group: "men50", weight: 1 }, { group: "women65", weight: 2 }];
  assert.deepEqual(C.crowd(mix, 100, 5), C.crowd(mix, 100, 5));
  assert.notDeepEqual(C.crowd(mix, 100, 5), C.crowd(mix, 100, 6));
  const { people } = ok(C.crowd(mix, 100, 5));
  assert.equal(people.length, 100);
  assert.equal(people.filter((p) => p.group === "women65").length, 67);
  for (const n of [20, 100]) for (const when of ["walkStart", "walkEnd"]) {
    const even = ok(C.crowd("women65", n, 5, { sampling: "even" })).people;
    const late = even.filter((p) => !C.outcome(p, 48, 7, 14, 3, when).across).length;
    near(late, n * at("women65", SIG, when), 1);
  }
});

test("one person: 48 ft at 3 ft/s, by hand", () => {
  const p = { group: "x", speedFps: 3 }; // needs 16 s
  assert.deepEqual([-1, 0, 4, 16, 99].map((t) => ok(C.positionAt(p, t, 48)).feet), [0, 0, 12, 48, 48]);
  let o = ok(C.outcome(p, 48, 7, 13, 3, "walkEnd")); // 16 s left, just in time
  assert.deepEqual([o.across, o.startedOn, o.feetLeft, o.secondsShort], [true, "walk", 0, 0]);
  o = ok(C.outcome(p, 48, 7, 11, 3, "walkEnd")); // 14 s left, 42 ft done
  assert.deepEqual([o.across, o.startedOn, o.feetLeft, o.secondsShort], [false, "walk", 6, 2]);
  o = ok(C.outcome(p, 48, 7, 13, 3, 9)); // two seconds into the flashing hand
  assert.deepEqual([o.across, o.startedOn, o.feetLeft], [false, "flashing hand", 6]);
  assert.equal(ok(C.outcome(p, 48, 7, 14, 3, 22)).startedOn, "buffer");
  assert.deepEqual([ok(C.outcome(p, 48, 7, 14, 3, 30)).startedOn, ok(C.outcome(p, 48, 7, 14, 3, 30)).feetLeft], ["after", 48]);
  assert.equal(ok(C.outcome({ ...p, walkFraction: 0.5 }, 48, 7, 14, 3, "uniform")).startAtSec, 3.5);
});

test("feet and metres", () => {
  assert.equal(ok(C.feetToMetres(48)).metres, 48 * 0.3048);
  near(ok(C.metresToFeet(14.6304)).feet, 48, 1e-12);
  assert.equal(ok(C.parseWidth(" 48 ")).widthFt, 48);
  near(ok(C.parseWidth("14.6304", "m")).widthFt, 48, 1e-12);
  near(share("women65", ok(C.parseWidth(14.6304, "m")).widthFt, 17), share("women65", 48, 17), 1e-12);
  for (const x of ["", " ", "abc", "14,6", "1e3", "Infinity", "0", "-5", "9999", null, NaN]) for (const u of ["ft", "m"]) assert.equal(C.parseWidth(x, u).ok, false, `${x} ${u}`);
  assert.equal(C.parseWidth(48, "yd").ok, false);
});

test("bad input gives a plain message, never NaN and never an exception", () => {
  const junk = [undefined, null, "", "48", "abc", NaN, Infinity, -Infinity, -1, 1e12, {}, [], true, () => 1];
  const p = { speedFps: 3 };
  const calls = {
    ruleWidth: (x) => C.rule(x), shareWidth: (x) => C.shareLate("women65", x, 17), shareGroup: (x) => C.shareLate(x, 48, 17), shareSec: (x) => C.shareLate("women65", 48, x),
    walk: (x) => C.shareLateAt("women65", { ...SIG, walkSec: x }, "walkEnd"), flash: (x) => C.shareLateAt("women65", { ...SIG, flashSec: x }, "walkEnd"),
    signal: (x) => C.shareLateAt("women65", x, "walkEnd"), when: (x) => C.shareLateAt("women65", SIG, x), mix: (x) => C.shareLateAt(x, SIG, "walkEnd"),
    needWidth: (x) => C.neededSeconds("women65", x, 0.05), needMix: (x) => C.neededSeconds(x, 48, 0.05), crowdN: (x) => C.crowd("women65", x, 1), crowdMix: (x) => C.crowd(x, 5, 1),
    person: (x) => C.positionAt(x, 1, 48), time: (x) => C.positionAt(p, x, 48), outWidth: (x) => C.outcome(p, x, 7, 14, 3), outWalk: (x) => C.outcome(p, 48, x, 14, 3),
    speed: (x) => C.outcome({ speedFps: x }, 48, 7, 14, 3)
  };
  for (const [name, call] of Object.entries(calls)) for (const x of junk) {
    if (name === "time" && x === -1) continue; // a moment before setting off is allowed
    const r = call(x);
    assert.equal(r.ok, false, `${name} accepted ${String(x)}`);
    assert.ok(r.field && /^[A-Z].*\.$/.test(r.message) && !/NaN|undefined|null|\[object/.test(r.message), `${name}: ${r.message}`);
  }
  for (const x of ["1", NaN, -1, 1e12, {}, true]) {
    assert.equal(C.neededSeconds("women65", 48, x).ok, false);
    assert.equal(C.rule(48, { bufferSec: x }).ok, false);
    for (const k of ["sdMps", "minMps", "maxMps"]) assert.equal(C.shareLate("women65", 48, 17, { [k]: x }).ok, false, k);
  }
  assert.equal(C.shareLate("women65", 0, 17).message, "The crosswalk width must be between 6 and 300 feet.");
  assert.equal(C.shareLate("women65", 0 / 0, 17).message, "The crosswalk width must be a number.");
  assert.equal(C.crowd("women65", 2.5, 1).ok, false);
  assert.equal(C.neededSeconds("women65", 48, 1).ok, false);
});

test("data: every outside number names a source or is marked as an assumption", () => {
  const seen = [];
  const walk = (o, path) => {
    if (o === null || typeof o !== "object") return;
    if ("verified" in o) {
      seen.push(path);
      if (o.derived) assert.ok(o.formula && o.inputs && o.note && o.source?.quote && o.source.url, path);
      else if (o.verified) assert.ok(o.source?.name && o.source.quote && (o.source.url || o.source.copies.every((c) => c.url)), path);
      else assert.ok(o.assumption === true && o.note && "source" in o, path);
    }
    for (const k of Object.keys(o)) walk(o[k], `${path}.${k}`);
  };
  for (const f of ["speeds", "rules"]) walk(JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))), f);
  assert.ok(seen.length > 25);
});
test("data: no spread is assumed, and the derived ones follow from the printed centiles", () => {
  const { groups } = JSON.parse(readFileSync(new URL("../data/speeds.json", import.meta.url)));
  // Exact normal deviates: 1.644854 for the 95th, 0.674490 for the 75th.
  for (const g of groups) {
    const sd = g.sdMps;
    assert.ok(sd && (sd.verified || sd.derived), g.id);
    if (!sd.derived) continue;
    const { p5, p25, p50, p75, p95 } = sd.inputs, wide = (p95 - p5) / (2 * 1.644854), mid = (p75 - p25) / (2 * 0.67449);
    near(wide, 0.304, 5e-4); near(mid, 0.2965, 5e-4);
    near(sd.value, (wide + mid) / 2, 0.005, g.id);
    near((p95 - p5 - 0.1) / 3.29, sd.range[0], 0.005); near((p95 - p5 + 0.1) / 3.29, sd.range[1], 0.005);
    // The curve the model uses, cut included, gives the printed centiles back to their rounding.
    for (const [p, v] of [[0.05, p5], [0.25, p25], [0.5, p50], [0.75, p75], [0.95, p95]]) {
      const below = (x) => share(g.id, 100, 30.48 / x);
      assert.ok(below(v - 0.0501) <= p && p <= below(v + 0.0501), `${g.id} centile ${p}: ${below(v)}`);
    }
  }
});
test("cutting the curve at 0.05 m/s hardly moves the shares", () => {
  for (const g of C.groups) for (const sec of [17, 24]) near(share(g.id, 48, sec), share(g.id, 48, sec, { minMps: 0.01, maxMps: 5 }), 0.005, g.id);
});
