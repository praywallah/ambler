/* Draft of a letter to the city's street department. Pure ES module, sends nothing.
   Every number comes from core.js. The letter accuses nobody: it asks for a check on site. */
import { rule, shareLateAt, neededFlash, outcome, groups, defaults, FT_TO_M } from "./core.js";
import { FORMAT, tries } from "./format.js";

const { sec, feet, fps: pace, latest: start, share: inHundred } = FORMAT;

export const EXAMPLE = Object.freeze({
  fictional: true, street: "Alder Street and Example Avenue", city: "Chicago", widthFt: 48, walkSec: 7, flashSec: 14, bufferSec: 3,
  group: "women65", story: "Ruth, 81, crosses here to reach the pharmacy.", sender: "A neighbor"
});

const fail = (field, message) => ({ ok: false, field, message });
const LIMIT = 200;
const end = (t) => (/[.!?]$/.test(t) ? t : `${t}.`);
function text(v, field, name, fallback) {
  if (v === undefined || v === null || v === "") return { v: fallback };
  if (typeof v !== "string") return { e: fail(field, `${name} must be text.`) };
  const t = v.replace(/[\p{Cc}\p{Cf}\u2028\u2029\s]+/gu, " ").trim();
  if (t.length > LIMIT) return { e: fail(field, `${name} is too long. Keep it under ${LIMIT} characters.`) };
  return { v: t || fallback };
}
/* "2026-12-22T14:05" from a date field -> "December 22, 2026, 2:05 PM". Any other text stays as typed. */
const MONTHS = "January February March April May June July August September October November December".split(" ");
function when(t) {
  const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?)?$/.exec(t);
  if (!m || !MONTHS[m[2] - 1] || +m[3] < 1 || +m[3] > 31 || +(m[4] ?? 0) > 23 || +(m[5] ?? 0) > 59) return t;
  return `${MONTHS[m[2] - 1]} ${+m[3]}, ${m[1]}${m[4] ? `, ${m[4] % 12 || 12}:${m[5]} ${m[4] < 12 ? "AM" : "PM"}` : ""}`;
}

/* letter({ widthFt, walkSec, flashSec, bufferSec?, group? | timedFps?,
            street?, cross?, city?, direction?, observedAt?, cycles?, signalTries?, walks?, widthMethod?, story?, sender?, fictional?, madeUp? })
   group is a group id; timedFps is the pace of one person the sender timed, in ft/s. timedFps wins.
   cycles is what the sender says. signalTries and walks are how many stopwatch tries stand behind the times
   and behind the pace: more than one and the letter says that it is the middle one.
   Leave bufferSec out when it is a guess: the letter then says it was assumed.
   madeUp lists the numbers nobody measured: "widthFt", "walkSec", "flashSec", "person" (the timed pace).
   fictional: true means all of them, and the street too. The letter then opens with a warning, the same text
   as in `notice`, and never says "I timed" or "I noted" about them.
   Every text field may be missing: its words disappear, no brackets or blanks are left. `missing` names
   what the city will need: "street", "city".
   -> { ok: true, subject, body, numbers, missing, notice } or { ok: false, field, message } */
const FIELDS = [["street", "The street"], ["cross", "The cross street"], ["city", "The city"], ["direction", "The direction"], ["observedAt", "The time of the visit"], ["widthMethod", "The way you measured the width"], ["story", "The story"], ["sender", "Your name"]];
export function letter(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return fail("input", "Fill in the crosswalk first.");
  const f = {};
  for (const [key, name] of FIELDS) {
    const r = text(input[key], key, name, "");
    if (r.e) return r.e;
    f[key] = r.v;
  }
  const count = {};
  for (const [key, name] of [["cycles", "The number of signal cycles"], ["signalTries", "The number of timed cycles"], ["walks", "The number of timed walks"]]) {
    const v = typeof input[key] === "string" ? input[key].trim() : input[key] ?? "", n = typeof v === "string" && /^\d{1,3}$/.test(v) ? Number(v) : v;
    if (n !== "" && (!Number.isInteger(n) || n < 1 || n > 100)) return fail(key, `${name} must be a whole number from 1 to 100.`);
    count[key] = n || 0;
  }
  const { cycles, signalTries, walks } = count;
  const place = [f.street, f.cross].filter(Boolean).join(" and ");
  const timed = input.timedFps !== undefined, id = input.group ?? "women65", g = timed ? null : groups.find((x) => x.id === id);
  if (!timed && !g) return fail("group", "Choose a group of walkers from the list.");
  const STREET = [["widthFt", "the street width"], ["walkSec", "the WALK time"], ["flashSec", "the flashing hand time"]];
  const fake = new Set(input.fictional ? [...STREET.map(([k]) => k), "person"] : Array.isArray(input.madeUp) ? input.madeUp : []);
  const fakePerson = timed && fake.has("person"), fakeNames = [...STREET.filter(([k]) => fake.has(k)).map(([, name]) => name), ...(fakePerson ? ["the walker’s pace"] : [])];
  const example = STREET.every(([k]) => fake.has(k)) && (!timed || fakePerson), own = !fakeNames.length;
  const notice = input.fictional ? "EXAMPLE LETTER. The numbers below are made up, and so are the people and the address. Replace them with your own before sending."
    : example ? "EXAMPLE LETTER. The numbers below are made up. Replace them with your own before sending."
    : own ? "" : `NOT READY TO SEND. Made up for the example, not measured: ${fakeNames.join(", ")}. Replace ${fakeNames.length > 1 ? "them with your own" : "it with your own"} before sending.`;
  const mark = (key) => (!example && fake.has(key) ? " (example number, not measured)" : "");
  const { widthFt, walkSec, flashSec } = input, bufferSec = input.bufferSec ?? defaults.bufferSec;
  const fps = timed ? input.timedFps : g.meanMps / FT_TO_M;
  const last = outcome({ speedFps: fps }, widthFt, walkSec, flashSec, bufferSec, "walkEnd");
  if (!last.ok) return last;
  const first = outcome({ speedFps: fps }, widthFt, walkSec, flashSec, bufferSec, "walkStart");
  const signal = { widthFt, walkSec, flashSec, bufferSec }, left = flashSec + bufferSec, crossing = widthFt / fps;
  const usual = rule(widthFt), slower = rule(widthFt, { clearanceSpeedFps: 3 }), latest = walkSec + left - crossing;
  const needed = timed ? Math.max(0, Math.ceil(crossing - bufferSec - 1e-9)) : neededFlash(id, signal, "walkEnd").flashSec;
  const numbers = { fps, feetLeft: last.feetLeft, secondsShort: last.secondsShort, usualFlashSec: usual.clearanceSec, flashAt3Fps: slower.clearanceSec, neededFlashSec: needed };
  const usualFits = usual.clearanceExact <= left + 1e-9;

  const enough = needed <= flashSec, streetFake = STREET.every(([k]) => fake.has(k)), walker = fakePerson ? "this walker" : "the person I timed";

  /* What happens to one walker at this pace, from the last instant of WALK. */
  const story = last.across
    ? `they reach the far curb ${left - crossing < 0.05 ? "just in time" : `with ${sec(left - crossing)} to spare`}.`
    : `they still have ${feet(last.feetLeft)} to go when the steady hand ends. ${latest < 0 ? `Stepping off as WALK lights is too late as well: ${feet(first.feetLeft)} to go.` : `The latest start that still fits the time is ${start(latest)} after WALK lights.`}`;
  let shows, slowerHelp = "", neededText = "";
  if (timed) {
    shows = `${fakePerson ? "Take a made-up walker with a pace of" : "I timed one person walking at their usual pace:"} ${pace(fps)}. At that pace ${feet(widthFt)} takes ${sec(crossing)}. If ${walker} steps off in the last instant of WALK, ${story}`;
    neededText = `By this estimate, ${sec(needed)} of flashing hand would let ${walker} finish even from the last instant of WALK.`;
  } else { // no neededText: for a group those seconds hang on its few slowest people, too shaky to send to an engineer
    const [early, any, late] = ["walkStart", "uniform", "walkEnd"].map((moment) => shareLateAt(id, signal, moment).share);
    Object.assign(numbers, { lateWalkStart: early, lateUniform: any, lateWalkEnd: late, targetShare: defaults.targetShare });
    shows = [
      `What the estimate shows for one published group: ${g.label}, average walking speed ${g.meanMps} m/s, or ${pace(fps)} (${g.source.name}).`,
      `If someone at that average pace steps off in the last instant of WALK, ${story}`,
      "People in the group differ. Still on the road when the steady hand ends:",
      `- stepping off as WALK lights: ${inHundred(early)};`,
      `- at any moment of WALK: ${inHundred(any)};`,
      `- in the last instant of WALK: ${inHundred(late)}.`
    ].join("\n");
    const lastSlower = shareLateAt(id, { ...signal, flashSec: Math.max(flashSec, slower.clearanceSec) }, "walkEnd").share;
    if (lastSlower < late - 0.005) slowerHelp = ` With a flashing hand that long, the share for the last instant of WALK would change from ${inHundred(late)} to ${inHundred(lastSlower)}.`;
  }
  const limits = timed
    ? `Please read this as an estimate, not a measurement of the crosswalk. It rests on ${fakePerson ? "a made-up pace, and a real" : `${tries(walks, "walk")}, and a`} pace can change with the day, the weather and the crowd.`
    : `Please read this as an estimate, not a measurement of the crosswalk. It uses published walking speeds, not the people who cross here, and a spread of ${g.sdMps} m/s around the average, ${g.sdDerived ? "worked out from the percentiles printed in the same study" : "printed in the same study"}.`;

  const paragraphs = [
    notice,
    `To the street department${f.city ? `, ${f.city}` : ""}`,
    `I am asking for an engineering check of the crossing time at ${place ? `the crosswalk at ${place}` : "a crosswalk"}${f.city ? ` in ${f.city}` : place ? "" : " in your city"}. ${f.story}`.trim(),
    [
      streetFake ? "The example street:" : "What I noted:",
      `- Crosswalk width: ${feet(widthFt)}${mark("widthFt") || (f.widthMethod && !fake.has("widthFt") ? ` (${f.widthMethod})` : "")}.`,
      `- WALK: ${sec(walkSec)}${mark("walkSec")}.`,
      `- Flashing hand: ${sec(flashSec)}${mark("flashSec")}.`,
      `- Steady hand: ${input.bufferSec === undefined ? `not visible from the sidewalk, assumed ${FORMAT.secShort(bufferSec)}` : `${sec(bufferSec)}, the figure I used`}.`,
      f.direction && `- Direction: ${end(f.direction)}`,
      f.observedAt && `- Observed: ${end(when(f.observedAt))}`,
      cycles && `- Signal cycles timed: ${cycles}.`,
      signalTries > 1 && `- The times are ${tries(signalTries, "cycle")}.`,
      own && "Please correct these numbers if yours differ."
    ].filter(Boolean).join("\n"),
    shows,
    `For reference, a walker at the common design speed of 3.5 feet per second needs ${sec(usual.clearanceExact)} for this width. By ${own ? "my" : "these"} numbers the flashing hand and the steady hand together last ${sec(left)}, ${usualFits ? "which is enough at that speed. My question is about people who walk slower." : `which is less.${own ? " I may have timed it wrong, so please check this first." : ""}`}`,
    [
      "What I am asking for:",
      "1. Please have the crosswalk checked on site: the width, the signal times, and how long the people who use it take to cross.",
      "2. Please tell me which walking speed the present timing is based on, and whether that speed suits the people who cross here.",
      !enough && "3. If your check finds that some people need longer, please tell me which options would fit this intersection, for example a longer crossing on request."
    ].filter(Boolean).join("\n"),
    enough ? "" : `For the check: at 3 feet per second, the crossing time comes to ${sec(slower.clearanceSec)}${slower.clearanceSec > flashSec ? `.${slowerHelp}` : ", which the flashing hand already covers."} ${neededText}`.trim(),
    `${limits} The clock starts with a foot already on the road, so a late first step would only make it worse. I am not saying that the signal is set wrongly, and I am not asking for a particular number of seconds. I am asking you to look.`,
    f.sender ? `Thank you,\n${f.sender}` : "Thank you."
  ];
  return {
    ok: true, subject: `${own ? "" : "EXAMPLE, do not send: "}Request for an engineering check of crossing time${place ? ` at ${place}` : ""}`, body: paragraphs.filter(Boolean).join("\n\n"), numbers, notice,
    missing: [...(place ? [] : ["street"]), ...(f.city ? [] : ["city"])]
  };
}
