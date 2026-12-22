import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../site/js/model.js";
import * as C from "../core/core.js";
import { COPY, FORMAT, estimateTimed, valueUsed } from "../site/js/copy.js";

const ok = (r) => { assert.equal(r.ok, true, r.message); return r; };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} ${a} vs ${b}`);
const no = (r, field) => { assert.equal(r.ok, false); assert.match(r.message, /^[A-Z].*\.$/); assert.doesNotMatch(r.message, /NaN|undefined|null|\[object/); if (field) assert.equal(r.field, field, r.message); };
const clean = (o) => JSON.stringify(o, (k, v) => { assert.ok(typeof v !== "number" || Number.isFinite(v), `${k} is ${v}`); return v; });
const E = M.EXAMPLE, MINE = { ...E, widthFt: 50 }, // a street that is not the example
  timed = (fps, label) => ({ kind: "timed", fps, label });

test("the example, by hand", () => {
  const r = ok(M.result(E));
  near(r.fps, 2.6247, 1e-4); near(r.feetAtEnd, 44.62, 0.005); near(r.shortFt, 3.38, 0.005); near(r.lateSec, 1.288, 1e-3);
  near(r.lastSafeStepSec, 5.712, 1e-3); // 24 - 18.288
  assert.deepEqual([r.designHandSec, r.minHandSec, r.endSec, r.spareSec, r.across], [14, 11, 24, 0, false]);
  const w = r.shares.find((s) => s.chosen);
  assert.equal(w.id, "women65"); near(w.atEnd, 0.58, 0.005); near(w.atStart, 0.26, 0.005);
  const f = M.facts();
  assert.deepEqual([f.ruthShortFt, f.womenAtEnd, f.womenAtStart, f.leftSec, f.minHandSec, f.handSec], ["3.4", "58", "26", "17", "11", "14"]);
});
test("a timed person: how far and the last safe moment, no shares", () => {
  const r = ok(M.result({ ...E, person: timed(2.4, "Mom") })); // 48 / 2.4 = 20 s. 17 * 2.4 = 40.8 ft. 24 - 20 = 4 s. Hand 20 - 3 = 17.
  near(r.feetAtEnd, 40.8, 1e-9); near(r.shortFt, 7.2, 1e-9); near(r.lateSec, 3, 1e-9); near(r.lastSafeStepSec, 4, 1e-9);
  assert.deepEqual([r.shares, r.neededHandSec], [[], 17]);
  const slow = ok(M.result({ ...E, person: timed(1.9) }));
  assert.equal(slow.lastSafeStepSec, null);
  const fast = ok(M.result({ ...E, person: timed(4) })); // 12 s, 5 to spare; never "safe" after WALK
  assert.deepEqual([fast.across, fast.shortFt, fast.lateSec, fast.spareSec, fast.lastSafeStepSec, fast.neededHandSec, fast.feetAtEnd], [true, 0, 0, 5, 7, 9, 48]);
});
test("model.js and core.js give the same numbers", () => {
  for (const g of M.people) for (const [widthFt, walkSec, handSec, bufferSec] of [[48, 7, 14, 3], [6, 1, 0, 0], [300, 300, 300, 30], [100, 7, 20, 2.5]]) {
    const r = ok(M.result({ widthFt, walkSec, handSec, bufferSec, person: { kind: "group", id: g.id } })), sig = { widthFt, walkSec, flashSec: handSec, bufferSec };
    clean(r);
    const s = r.shares.find((x) => x.chosen);
    assert.equal(s.atStart, C.shareLateAt(g.id, sig, "walkStart").share); assert.equal(s.atEnd, C.shareLateAt(g.id, sig, "walkEnd").share);
    assert.equal(r.neededHandSec, C.neededFlash(g.id, sig, "walkEnd").flashSec);
    const u = C.rule(widthFt, { bufferSec });
    assert.deepEqual([r.designHandSec, r.minHandSec], [u.clearanceSec, u.flashMinSec]);
    near(r.feetAtEnd + r.shortFt, widthFt, 1e-9);
  }
});
test("the needed hand and the last safe moment really are enough, one less is not", () => {
  for (const fps of [0.3, 1.777, 2.4, 3, 3.5, 8]) for (const widthFt of [6, 48, 103.3, 300]) for (const bufferSec of [0, 3, 2.5]) {
    const s = { widthFt, walkSec: 7, handSec: 14, bufferSec, person: timed(fps) }, r = ok(M.result(s)), hand = r.neededHandSec;
    clean(r);
    if (hand <= 300) assert.equal(M.result({ ...s, handSec: hand }).across, true);
    if (hand > 0 && hand <= 300) assert.equal(M.result({ ...s, handSec: hand - 1 }).across, false);
    if (r.lastSafeStepSec !== null) assert.equal(C.outcome({ speedFps: fps }, widthFt, 7, 14, bufferSec, Math.max(0, r.lastSafeStepSec - 1e-6)).across, true);
    if (!r.across && r.lastSafeStepSec !== null) assert.equal(C.outcome({ speedFps: fps }, widthFt, 7, 14, bufferSec, r.lastSafeStepSec + 1e-6).across, false);
  }
});

test("setState: good patches, bad patches change nothing, subscribers", () => {
  const seen = [], stop = M.subscribe((s) => seen.push(s.widthFt));
  ok(M.setState({ widthFt: 60 })); ok(M.setState({ widthFt: " 72.5 " }));
  const before = M.getState();
  for (const [k, vals] of Object.entries({ widthFt: ["", "abc", "4,8", "1e3", NaN, Infinity, 5.9, 300.1, null, undefined, {}, [], true, -48], walkSec: [0, "x", 301, NaN], handSec: [-1, "", 301], bufferSec: [31, -1, "?"], person: [null, 5, {}, { kind: "group", id: "nobody" }, { kind: "group", id: "__proto__" }, timed(NaN), timed(0.29), timed(8.1), timed("fast")] }))
    for (const v of vals) no(M.setState({ [k]: v }));
  assert.equal(M.getState(), before); assert.deepEqual(seen, [60, 72.5]);
  stop(); ok(M.setState(E)); assert.equal(seen.length, 2);
  assert.throws(() => { "use strict"; M.getState().widthFt = 1; });
  for (const x of [null, 5, {}, { ...E, person: undefined }]) no(M.result(x));
});

test("the address: there and back, no name in it", () => {
  for (const s of [E, { ...E, widthFt: 61.25, walkSec: 6.4, handSec: 0, bufferSec: 2, person: timed(2.413, "Grandma Ann") }, { ...E, person: { kind: "group", id: "men50" } }]) {
    const q = M.queryFromState(ok(M.checkState(s)).state), back = M.stateFromQuery(q);
    assert.doesNotMatch(q, /Ann|Grandma|label/); assert.deepEqual(back.ignored, []);
    assert.equal(M.queryFromState(back.state), q);
    assert.equal(M.result(back.state).feetAtEnd, M.result(s).feetAtEnd);
  }
  const s = M.stateFromQuery("?w=48&walk=7&hand=14&fps=2.4").state;
  assert.deepEqual([s.widthFt, s.person.kind, s.person.fps], [48, "timed", 2.4]);
});
test("the address: rubbish becomes the example", () => {
  const junk = ["", "abc", "NaN", "-5", "1e9", "99999999999", "0x30", "48;drop", "<script>", "Infinity", "%00", " ", "4,8", "１２"];
  for (const v of junk) {
    const { state, ignored } = M.stateFromQuery(`?w=${v}&walk=${v}&hand=${v}&buf=${v}&p=${v}&fps=${v}`);
    assert.deepEqual(state, { ...E }, v); assert.equal(ignored.length, 6, v);
  }
  for (const q of [undefined, null, 5, "", "?", "?&&&=", "?w", "?w=%E0%A4%A", "?__proto__=1&p=constructor", `?${"w=9&".repeat(5000)}`]) { const { state } = M.stateFromQuery(q); clean(ok(M.result(state))); }
  assert.equal(M.stateFromQuery("?w=60&walk=junk").state.widthFt, 60); // one bad piece does not spoil the good one
  assert.equal(M.stateFromQuery("?p=men50&fps=junk").state.person.id, "men50");
});
test("in a browser: starts from the address, writes back, keeps other keys and the hash", async () => {
  const calls = [];
  globalThis.window = { location: { href: "https://x.test/index.html?w=60&fps=2.4&ref=a#check", search: "?w=60&fps=2.4&ref=a", origin: "https://x.test", pathname: "/index.html" }, history: { state: null, replaceState: (_, __, u) => calls.push(String(u)) } };
  try {
    const B = await import("../site/js/model.js?browser");
    assert.equal(B.getState().widthFt, 60);
    for (let w = 61; w <= 90; w++) ok(B.setState({ widthFt: w, person: timed(2.5, "Ann") }));
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(calls.length, 1); // thirty quick changes, one write
    const u = new URL(calls[0]);
    assert.deepEqual([u.searchParams.get("w"), u.searchParams.get("fps"), u.searchParams.get("ref"), u.hash], ["90", "2.5", "a", "#check"]);
    assert.doesNotMatch(calls[0] + B.shareLink(), /Ann/);
  } finally { delete globalThis.window; }
});

test("signalFromTaps", () => {
  assert.deepEqual(M.signalFromTaps([1000, 8020, 22060]), { ok: true, walkSec: 7, handSec: 14 });
  const t = Date.now(); assert.deepEqual(M.signalFromTaps([t, t + 4500, t + 20000]), { ok: true, walkSec: 4.5, handSec: 15.5 });
  no(M.signalFromTaps([8000, 1000, 22000]), "taps"); no(M.signalFromTaps([1000, 8000, 7000]), "taps"); no(M.signalFromTaps([1000, 1000, 1000]), "taps");
  no(M.signalFromTaps([0, 1500, 20000]), "walkSec"); no(M.signalFromTaps([0, 7000, 7500]), "handSec");
  no(M.signalFromTaps([0, 7, 21]), "walkSec"); // seconds given instead of milliseconds
  no(M.signalFromTaps([0, 400000, 420000]), "walkSec"); no(M.signalFromTaps([0, 7000, 900000]), "handSec");
  for (const x of [undefined, null, [], [1, 2], [0, NaN, 9e3], ["0", "7000", "21000"], [0, 7000, Infinity], {}]) no(M.signalFromTaps(x), "taps");
  ok(M.setState({ walkSec: 4.5, handSec: 15.5 })); M.setState(E);
});
test("paceFromWalk", () => {
  assert.deepEqual(M.paceFromWalk(20, 8), { ok: true, fps: 2.5 });
  assert.deepEqual(M.paceFromWalk("20", "8"), { ok: true, fps: 2.5 });
  no(M.paceFromWalk(20, 2), "seconds"); no(M.paceFromWalk(20, 120), "seconds");
  for (const x of [undefined, null, "", "abc", NaN, Infinity, -1, 0, {}]) { no(M.paceFromWalk(x, 8), "feet"); no(M.paceFromWalk(20, x), "seconds"); }
  ok(M.setState({ person: timed(M.paceFromWalk(6, 20).fps) })); ok(M.setState({ person: timed(M.paceFromWalk(20, 2.5).fps) })); M.setState(E); // both ends fit the state
});

let copies = 0; // a fresh copy of the page's model, opened at this address
async function open(search) {
  const calls = [];
  globalThis.window = { location: { href: `https://x.test/${search}`, search, origin: "https://x.test", pathname: "/" }, history: { state: null, replaceState: (_, __, u) => calls.push(new URL(u).search) } };
  try { return { B: await import(`../site/js/model.js?copy=${++copies}`), calls }; } finally { delete globalThis.window; }
}
const wait = () => new Promise((r) => setTimeout(r, 200)), WARNING = /^Subject: EXAMPLE, do not send: .*\n\nEXAMPLE LETTER\. The numbers below are made up\./;

test("the example is never a measurement: untouched, tried, shared, reloaded", async () => {
  const { B, calls } = await open(""), all = ["widthFt", "walkSec", "handSec"];
  assert.deepEqual([B.result().madeUp, B.result().example], [all, true]); assert.match(B.letterText(), WARNING);
  ok(B.setState({ ...B.EXAMPLE, person: timed(2.5, "Sam") })); // what "Try the 48 ft example" does
  assert.deepEqual(B.result().madeUp, [...all, "person"]);
  const p = B.letterParts(B.getState(), {}), t = B.letterText();
  assert.deepEqual([p.example, p.madeUp, p.notice.slice(0, 14)], [true, [...all, "person"], "EXAMPLE LETTER"]);
  assert.match(t, WARNING); assert.doesNotMatch(t, /I timed|I noted|By my numbers|timed walk/);
  ok(B.setState({ person: { kind: "group", id: "men65" } })); ok(B.setState({ person: timed(2.5, "Mom") })); // the example's pace comes back under another name
  assert.ok(B.result().madeUp.includes("person"));
  await wait(); assert.match(calls.at(-1), /eg=w%2Cwalk%2Chand%2Cfps/); assert.match(B.shareLink(), /eg=/);
  const again = (await open(calls.at(-1))).B; assert.deepEqual(again.result().madeUp, [...all, "person"]); assert.match(again.letterText(), WARNING);
  assert.equal(M.result({ ...E, person: timed(2) }).example, true); // a loose state with the example's street
});
test("real numbers lose the warning one by one, even when they equal the example's", async () => {
  const { B, calls } = await open(""); ok(B.setState({ ...B.EXAMPLE, person: timed(2.5, "Sam") }));
  ok(B.setState({ widthFt: "48" })); assert.deepEqual([B.result().madeUp, B.result().example], [["walkSec", "handSec", "person"], false]);
  assert.match(B.letterText(), /\n\nNOT READY TO SEND\. Made up for the example, not measured: the WALK time, the flashing hand time, the walker’s pace\./);
  ok(B.setState({ walkSec: 7, handSec: 14 })); assert.deepEqual(B.result().madeUp, ["person"]);
  const bad = B.setState({ walkSec: "abc" }); no(bad); assert.deepEqual(B.result().madeUp, ["person"]);
  B.confirmNumbers("person"); ok(B.setState({ person: timed(2.5, "Mom") })); assert.deepEqual(B.result().madeUp, []);
  assert.equal(B.letterParts().notice, ""); assert.match(B.letterText(), /What I noted:[\s\S]*I timed one person/); assert.doesNotMatch(B.letterText(), /made up|EXAMPLE|example number/);
  await wait(); assert.doesNotMatch(calls.at(-1), /eg=/);
  const C2 = (await open("")).B; C2.confirmNumbers(); assert.deepEqual(C2.result().madeUp, []);
});
test("a spoiled link says so, and stops saying it once the number is entered", async () => {
  const { B } = await open("?w=500&walk=5&hand=10&p=men65");
  assert.equal(B.linkNotice(), "Part of this link could not be used. The street width must be between 6 and 300 ft. Shown instead: 48 ft.");
  assert.deepEqual(B.result().madeUp, ["widthFt"]); assert.match(B.letterText(), /NOT READY TO SEND/);
  ok(B.setState({ walkSec: 6 })); assert.notEqual(B.linkNotice(), ""); no(B.setState({ widthFt: 900 })); assert.notEqual(B.linkNotice(), "");
  ok(B.setState({ widthFt: 50 })); assert.equal(B.linkNotice(), "");
  const all = (await open("?w=<b>&walk=x&hand=-1&buf=99&p=nobody")).B.linkNotice();
  for (const re of [/48 ft\./, /7 s of WALK/, /14 s of flashing hand/, /3 s of steady hand/, /not on our list\. Shown instead: the group “Women, 65 and over, England”/]) assert.match(all, re);
  assert.doesNotMatch(all, /<b>|nobody|NaN|undefined/);
  assert.match((await open("?p=men65&fps=99")).B.linkNotice(), /The pace must be between .* Shown instead: the group “Men, 65 and over, England”/);
  for (const q of ["", "?w=60&walk=5&hand=10&p=men65", "?utm=1", "?eg=junk,,w"]) assert.equal((await open(q)).B.linkNotice(), "", q);
});
test("feet short always say from which start", () => {
  const r = M.result({ widthFt: 60, walkSec: 5, handSec: 12, bufferSec: 2, person: { kind: "group", id: "men65" } });
  near(r.shortFt, 18.7, 0.05); near(r.asWalkLights.shortFt, 3.9, 0.05); assert.equal(r.lastSafeStepSec, null);
  assert.equal(M.shortfallText(r), "18.7 ft short when stepping off as WALK ends, and 3.9 ft short even as WALK lights");
  assert.equal(M.shortfallText(M.result(E)), "3.4 ft short when stepping off as WALK ends");
  assert.equal(M.shortfallText(M.result({ ...E, person: timed(4) })), "across with 5 s to spare when stepping off as WALK ends");
});
test("one rule for shares, one word for tries", () => {
  assert.deepEqual([0, 0.0099, 0.01, 0.5774, 0.99, 0.99002, 0.997, 1].map(M.inHundred), ["fewer than 1", "fewer than 1", "1", "58", "99", "more than 99", "more than 99", "more than 99"]);
  for (let i = 0; i <= 1000; i++) assert.ok(FORMAT.share(i / 1000).endsWith(`${M.inHundred(i / 1000)} in 100`));
  const r = M.result({ widthFt: 300, walkSec: 1, handSec: 0, bufferSec: 0, person: E.person });
  for (const s of r.shares) assert.deepEqual([M.inHundred(s.atStart), M.inHundred(s.atEnd)], ["more than 99", "more than 99"]);
  assert.deepEqual([1, 2, 3].map(valueUsed), ["", "average used", "middle value used"]);
});
test("median of one to three tries", () => {
  assert.deepEqual(M.median([7.1]), { ok: true, value: 7.1, min: 7.1, max: 7.1, n: 1 });
  assert.deepEqual(M.median([7.2, 7.1]), { ok: true, value: 7.15, min: 7.1, max: 7.2, n: 2 });
  assert.deepEqual(M.median([10, 9, 100]), { ok: true, value: 10, min: 9, max: 100, n: 3 }); // sorted as numbers, one slip does not move it
  assert.equal(M.median([14, 0.2, 14.4]).value, 14);
  assert.equal(M.median(["8", 7, 9]).value, 8);
  const given = [3, 1, 2]; M.median(given); assert.deepEqual(given, [3, 1, 2]);
  for (const x of [undefined, null, [], {}, "7", 7, [1, 2, 3, 4], [NaN], [7, null], [7, undefined], [7, ""], [7, "abc"], [0], [-7], [Infinity], [7, , 8], [[7]]]) no(M.median(x), "attempts");
});
test("numbers for people: one decimal, whole people, late start rounded down", () => {
  const r = M.result(E);
  assert.deepEqual([FORMAT.sec(r.lateSec), FORMAT.sec(1), FORMAT.sec(0.96), FORMAT.feet(r.shortFt), FORMAT.feetShort(r.shortFt), FORMAT.feet(1), FORMAT.feet(0), FORMAT.feet(0.01), FORMAT.fps(1), FORMAT.secShort(14)], ["1.3 seconds", "1 second", "1 second", "3.4 feet", "3.4 ft", "1 foot", "0 feet", "less than 0.1 feet", "1 foot per second", "14 s"]);
  assert.deepEqual([5.712, 5.79, 5.7, 0.09, 7].map(FORMAT.latest), ["5.7 seconds", "5.7 seconds", "5.7 seconds", "0 seconds", "7 seconds"]);
  assert.deepEqual([0.6186, 0.0021, 0, 1, 0.9951, 0.01].map(FORMAT.share), ["about 62 in 100", "fewer than 1 in 100", "fewer than 1 in 100", "more than 99 in 100", "more than 99 in 100", "about 1 in 100"]);
  assert.deepEqual([0, 1, 2, 3].map(estimateTimed), ["one timed walk", "one timed walk", "the average of 2 timed walks", "the middle of 3 timed walks"].map((t) => `Estimate from ${t}, not a measurement of this crosswalk.`));
  assert.match(M.letterText({ ...MINE, person: timed(2) }, { walks: 3, signalTries: 2 }), /average of 2 timed cycles[\s\S]*middle of 3 timed walks/);
  assert.equal(COPY.steadyHand, "not visible from the sidewalk, assumed 3 s");
  assert.doesNotMatch(JSON.stringify(COPY), /safe|green|drivers/i);
  assert.equal(M.people.find((p) => p.id === M.ADULT_ID).main, true);
});

test("letterText is always a string, never carries the name, never talks shares about one person", () => {
  const one = M.letterText({ ...MINE, person: timed(2.4, "Grandma Ann") }, { street: "Clark St", cross: "Example Ave", city: "Chicago", direction: "north", observedAt: "2026-12-22", cycles: 3, widthMethod: "lane count" });
  assert.match(one, /^Subject: .*Clark St and Example Ave\n\n/); for (const re of [/Direction: north\./, /December 22, 2026/, /timed: 3/, /lane count/]) assert.match(one, re); assert.match(one, /the person I timed/); assert.doesNotMatch(one, /Ann|Grandma|in 100/);
  assert.match(M.letterText(E), /Women, 65 and over, England[\s\S]*about 58 in 100/);
  for (const x of [null, {}, { ...E, widthFt: NaN }]) { const t = M.letterText(x); assert.equal(typeof t, "string"); assert.doesNotMatch(t, /NaN|undefined/); }
  assert.equal(typeof M.letterText(E, null), "string");
});
