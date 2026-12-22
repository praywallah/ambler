import test from "node:test";
import assert from "node:assert/strict";
import { letter, EXAMPLE } from "../letter.js";
import { groups, shareLateAt } from "../core.js";

const NEVER = /safe|\[|\]|\(\)|  | \.|,\s*(\n\n|$)|violat|illegal|unlawful|breaks|negligen|MUTCD|4I\.06|undefined|NaN|null|Infinity|—|\bdrivers\b/i;
const base = { widthFt: 48, walkSec: 7, flashSec: 14 };

test("example letter: facts, request, caveat, fictional mark", () => {
  const r = letter(EXAMPLE);
  assert.equal(r.ok, true, r.message);
  for (const re of [/^EXAMPLE LETTER\. The numbers below are made up, and so are the people and the address\./, /48 feet/, /WALK: 7 seconds/, /Flashing hand: 14 seconds/, /on site/, /an estimate, not a measurement of the crosswalk\. It uses published walking speeds/, /Alder Street/, /3\.4 feet to go/]) assert.match(r.body, re);
  assert.match(r.body, new RegExp(`- in the last instant of WALK: about ${Math.round(shareLateAt("women65", EXAMPLE, "walkEnd").share * 100)} in 100`));
  assert.doesNotMatch(r.body + r.subject, NEVER);
});
test("every group and extreme timings read cleanly", () => {
  for (const g of groups) for (const flashSec of [0, 14, 200]) for (const widthFt of [6, 48, 300]) {
    const r = letter({ widthFt, walkSec: 7, flashSec, group: g.id });
    assert.equal(r.ok, true, r.message);
    assert.ok(r.body.includes(g.label), "the group is always named"); assert.doesNotMatch(r.body, /of flashing hand would|assumption/);
    assert.doesNotMatch(r.body, NEVER); assert.doesNotMatch(r.body, /about 0 in|about 100 in|fictional|\b0 feet|person I timed/);
  }
});
test("a timed person: no shares, no group, no published speeds", () => {
  for (const timedFps of [0.3, 1, 2.1, 2.823, 2.8236, 3.5, 8]) for (const flashSec of [0, 14, 200]) {
    const r = letter({ ...base, flashSec, timedFps, group: "women65" });
    assert.equal(r.ok, true, r.message);
    assert.match(r.body, /I timed one person/); assert.match(r.body, /one timed walk/);
    assert.doesNotMatch(r.body, /in 100|published|England|spread/); assert.doesNotMatch(r.body, NEVER);
  }
  // 48 / 2 = 24 s, 17 s left: 34 ft done, 14 to go.
  const r = letter({ ...base, timedFps: 2 });
  assert.match(r.body, /14 feet to go/); assert.match(r.body, /latest start that still fits the time is 0 seconds after/); assert.doesNotMatch(r.body, /too late as well/);
  assert.match(letter({ ...base, timedFps: 1.9 }).body, /last instant of WALK, they still have 15\.7 feet to go[^\n]*Stepping off as WALK lights is too late as well: 2\.4 feet to go/);
  assert.match(letter({ ...base, timedFps: 1 }).body, /1 foot per second/);
});
test("enough time: the letter asks only to check", () => {
  const r = letter({ ...base, flashSec: 60 });
  assert.match(r.body, /checked on site/); assert.match(r.body, /\n2\. /); assert.doesNotMatch(r.body, /to go|timed it wrong|\n3\. |For the check|latest start/);
  const odd = letter({ ...base, flashSec: 4, timedFps: 8 }); // a fast walker makes it, the usual one does not
  assert.match(odd.body, /check this first/);
});
test("the steady hand is called assumed when nobody gave it", () => {
  assert.match(letter(base).body, /Steady hand: not visible from the sidewalk, assumed 3 s\./);
  assert.match(letter({ ...base, bufferSec: 2 }).body, /Steady hand: 2 seconds, the figure I used/);
});
test("details: every combination leaves no gaps", () => {
  const all = { street: "N Clark St", cross: "W Example Ave", city: "Chicago", direction: "walking west", observedAt: "2026-12-22T14:05", cycles: 3, widthMethod: "tape measure", sender: "A neighbor" }, keys = Object.keys(all);
  for (let bits = 0; bits < 2 ** keys.length; bits++) for (const empty of [undefined, null, "", "  "]) {
    const d = Object.fromEntries(keys.map((k, i) => [k, bits & (1 << i) ? all[k] : empty])), r = letter({ ...base, ...d });
    assert.equal(r.ok, true, r.message); assert.doesNotMatch(r.subject + "\n" + r.body, NEVER);
    keys.forEach((k, i) => { if (k !== "observedAt" && k !== "cycles") assert.equal(r.body.includes(all[k]), Boolean(bits & (1 << i)), k); });
    assert.deepEqual(r.missing, [...(d.street?.trim() || d.cross?.trim() ? [] : ["street"]), ...(d.city?.trim() ? [] : ["city"])]);
  }
  const r = letter({ ...base, ...all });
  assert.match(r.subject, /at N Clark St and W Example Ave$/); assert.match(r.body, /Observed: December 22, 2026, 2:05 PM\./); assert.match(r.body, /cycles timed: 3\./); assert.match(r.body, /48 feet \(tape measure\)/);
  const seen = (observedAt) => /Observed: (.*)/.exec(letter({ ...base, observedAt }).body)[1];
  assert.deepEqual(["2026-01-05", "2026-01-05T00:30", "2026-01-05T12:00", "2026-13-40", "Tuesday, 2 p.m."].map(seen), ["January 5, 2026.", "January 5, 2026, 12:30 AM.", "January 5, 2026, 12:00 PM.", "2026-13-40.", "Tuesday, 2 p.m."]);
  assert.match(letter({ ...base, cycles: "4" }).body, /timed: 4\./);
  for (const cycles of [0, -1, 1.5, 101, NaN, "many", {}]) assert.equal(letter({ ...base, cycles }).field, "cycles");
});
test("one try or the middle of several, only where it is true", () => {
  const says = (d) => letter({ ...base, timedFps: 2, ...d }).body;
  for (const walks of [undefined, "", 1, "1"]) assert.match(says({ walks }), /rests on one timed walk,/);
  assert.match(says({ walks: 2 }), /rests on the average of 2 timed walks,/); assert.match(says({ walks: "3" }), /rests on the middle of 3 timed walks,/);
  assert.doesNotMatch(says({ walks: 3 }), /one timed walk|cycle/);
  assert.match(says({ cycles: 3, signalTries: 3 }), /cycles timed: 3\.\n- The times are the middle of 3 timed cycles\./);
  for (const signalTries of [undefined, 1]) assert.doesNotMatch(says({ cycles: 3, signalTries }), /middle of/);
  assert.doesNotMatch(letter({ ...base, walks: 3 }).body, /timed walk/); // a published group has no walk of ours
  for (const key of ["walks", "signalTries"]) for (const v of [0, -1, 1.5, "many", NaN]) assert.equal(letter({ ...base, [key]: v }).field, key);
});
test("made-up numbers are never passed off as measured", () => {
  const all = ["widthFt", "walkSec", "flashSec", "person"], d = { street: "Clark St", widthMethod: "tape measure" };
  const r = letter({ ...base, ...d, timedFps: 2.5, madeUp: all }), first = "EXAMPLE LETTER. The numbers below are made up. Replace them with your own before sending.";
  assert.equal(r.notice, first); assert.ok(r.body.startsWith(first + "\n\n")); assert.match(r.subject, /^EXAMPLE, do not send: /);
  assert.match(r.body, /a made-up walker with a pace of 2\.5 feet per second/); assert.match(r.body, /an estimate, not a measurement[^\n]*rests on a made-up pace/);
  const claims = /I timed|I noted|my numbers|timed walk|timed it|tape measure|yours differ/;
  assert.doesNotMatch(r.body, claims); assert.doesNotMatch(r.body, NEVER);
  assert.doesNotMatch(letter({ ...base, ...d, madeUp: all }).body, claims);
  assert.match(r.body, /The example street:\n/); assert.match(r.body, /If this walker steps off/); assert.match(r.body, /would let this walker finish/); assert.match(r.body, /By these numbers/);
  assert.doesNotMatch(letter({ ...base, ...d, timedFps: 2.5, flashSec: 4, madeUp: all }).body, claims); // too short even at 3.5 ft/s
  const walked = letter({ ...base, ...d, timedFps: 2, madeUp: all.slice(0, 3) }).body; // a real walk on the example street
  assert.match(walked, /The example street:\n/); assert.match(walked, /I timed one person/); assert.doesNotMatch(walked, /I noted|my numbers|yours differ|tape measure/);
  // Part of it real: say which part is not.
  const part = letter({ ...base, ...d, timedFps: 2, madeUp: ["walkSec", "flashSec"] });
  assert.match(part.body, /^NOT READY TO SEND\. Made up for the example, not measured: the WALK time, the flashing hand time\. Replace them with your own before sending\./);
  assert.match(part.body, /width: 48 feet \(tape measure\)\./); assert.match(part.body, /WALK: 7 seconds \(example number, not measured\)\./); assert.match(part.body, /I timed one person/); assert.doesNotMatch(part.body, /my numbers|yours differ/);
  assert.match(letter({ ...base, timedFps: 2, madeUp: ["person"] }).body, /not measured: the walker’s pace\. Replace it with your own/);
  const real = letter({ ...base, ...d, timedFps: 2, madeUp: [] });
  assert.equal(real.notice, ""); assert.match(real.body, /^To the street/); assert.match(real.body, /I timed one person/); assert.match(real.body, /if yours differ/); assert.match(real.subject, /^Request/);
});
test("a number of feet always comes with the moment of the start", () => {
  const r = letter({ widthFt: 60, walkSec: 5, flashSec: 12, bufferSec: 2, group: "men65" });
  assert.match(r.body, /in the last instant of WALK, they still have 18\.7 feet to go/); assert.match(r.body, /Stepping off as WALK lights is too late as well: 3\.9 feet to go/);
});
test("the full letter: every paragraph with its number", () => {
  const all = ["widthFt", "walkSec", "flashSec", "person"];
  for (const madeUp of [[], all]) {
    const { body, numbers } = letter({ ...base, timedFps: 2.5, madeUp });
    for (const re of [
      /I am asking for an engineering check of the crossing time at a crosswalk in your city\./,
      /2\.5 feet per second\. At that pace 48 feet takes 19\.2 seconds\./, /5\.5 feet to go when the steady hand ends\. The latest start that still fits the time is 4\.8 seconds after WALK lights\./,
      /common design speed of 3\.5 feet per second needs 13\.7 seconds for this width\. By (my|these) numbers the flashing hand and the steady hand together last 17 seconds, which is enough/,
      /What I am asking for:\n1\. .+\n2\. .+\n3\. .+\n\nFor the check: at 3 feet per second, the crossing time comes to 16 seconds\. By this estimate, 17 seconds of flashing hand would let/,
      /Please read this as an estimate, not a measurement[^\n]* I am asking you to look\.\n\nThank you\.$/
    ]) assert.match(body, re);
    assert.equal(numbers.neededFlashSec, 17); assert.doesNotMatch(body, NEVER); assert.doesNotMatch(body, /traffic/);
  }
  const group = letter(base).body;
  assert.match(group, /What the estimate shows for one published group: Women, 65 and over, England,/); assert.match(group, /\n- stepping off as WALK lights: [^\n]+;\n- at any moment of WALK: [^\n]+;\n- in the last instant of WALK: [^\n]+\.\n\n/);
});
test("bad input", () => {
  for (const x of [undefined, null, "x", [], {}, { ...EXAMPLE, widthFt: "48" }, { ...EXAMPLE, walkSec: NaN }, { ...EXAMPLE, flashSec: -1 }, { ...EXAMPLE, group: "nobody" }, { ...EXAMPLE, street: 5 }, { ...EXAMPLE, story: "x".repeat(201) }, ...[null, NaN, 0, -1, "2", Infinity].map((timedFps) => ({ ...EXAMPLE, timedFps }))]) {
    const r = letter(x);
    assert.equal(r.ok, false, JSON.stringify(x)); assert.ok(r.message.endsWith("."));
  }
  assert.match(letter({ ...EXAMPLE, street: "A\r\nBcc: x" }).subject, /at A Bcc: x$/);
});
