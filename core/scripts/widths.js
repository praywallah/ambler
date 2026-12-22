/* Writes results/widths.json. Run: node scripts/widths.js
   No dates and no randomness, so the same data files give the same output. */
import { mkdirSync, writeFileSync } from "node:fs";
import { rule, shareLateAt, neededFlash, groups, defaults, DISCLAIMER, WHEN } from "../core.js";

const must = (r) => { if (!r.ok) throw new Error(`${r.field}: ${r.message}`); return r; };
const r4 = (x) => Math.round(x * 1e4) / 1e4, r6 = (x) => Math.round(x * 1e6) / 1e6; // shares keep 6 digits: 0.99002 is "more than 99", 0.99 is not
const FPS = 3.5, main = groups.filter((g) => g.main), others = groups.filter((g) => !g.main);
const WIDTHS = [24, 30, 36, 40, 48, 60, 72, 84, 96, 108, 120];

/* Three ways to time the same street. */
const signals = (w) => {
  const usual = must(rule(w)), slow = must(rule(w, { clearanceSpeedFps: 3 }));
  const s = (id, about, r, flashSec) => ({ id, about, widthFt: w, walkSec: r.walkSec, flashSec, bufferSec: r.bufferSec });
  return [
    s("usual", "Flashing hand = width / 3.5 ft/s, buffer on top", usual, usual.flashSec),
    s("tight", "Flashing hand + buffer = width / 3.5 ft/s", usual, usual.flashMinSec),
    s("slower", "Flashing hand = width / 3 ft/s, buffer on top", slow, slow.flashSec)
  ];
};
const shares = (id, sig, opts) => Object.fromEntries(WHEN.map((when) => [when, r6(must(shareLateAt(id, sig, when, opts)).share)]));

const rows = WIDTHS.flatMap((w) => signals(w).map((sig) => {
  const end = sig.walkSec + sig.flashSec + sig.bufferSec, needs = w / FPS;
  return {
    ...sig,
    onePersonAt3_5fps: {
      crossingSec: r4(needs), spareSecIfWalkStart: r4(end - needs), spareSecIfWalkEnd: r4(end - sig.walkSec - needs),
      makesItIfWalkEnd: end - sig.walkSec >= needs - 1e-9
    },
    late: Object.fromEntries(main.map((g) => [g.id, shares(g.id, sig)])),
    lateOtherGroups: Object.fromEntries(others.map((g) => [g.id, shares(g.id, sig)])),
    neededFlashSec: Object.fromEntries(main.map((g) => [g.id, must(neededFlash(g.id, sig, "walkEnd")).flashSec]))
  };
}));

/* The main point, as a test that can fail: with the signal at the usual timing, a walker at 3.5 ft/s who
   leaves in the last instant of WALK makes it, at least 1 in 4 women of 65+ do not, at most 1 in 20 men of 50 to 59 do not.
   The spread of every group is made up to 20% narrower or wider: for England that is 0.24 to 0.36 m/s,
   more than the 0.27 to 0.33 that the rounded centiles allow. */
const OLDER_MIN = 0.25, ADULT_MAX = 0.05;
const SCALES = [0.8, 0.9, 1, 1.1, 1.2], sdOf = (id) => groups.find((g) => g.id === id).sdMps;
const sensitivity = [];
for (const w of WIDTHS) for (const sig of signals(w)) for (const sdScale of SCALES) {
  const [women, men] = ["women65", "men50"].map((id) => shares(id, sig, { sdMps: sdOf(id) * sdScale }));
  sensitivity.push({ widthFt: w, signal: sig.id, sdScale, women65: women, men50: men, olderLate: women.walkEnd >= OLDER_MIN, adultFine: men.walkEnd <= ADULT_MAX });
}
const count = (list) => ({ cases: list.length, olderLate: list.filter((x) => x.olderLate).length, adultFine: list.filter((x) => x.adultFine).length, both: list.filter((x) => x.olderLate && x.adultFine).length });
const range = (list, g, when) => { const v = list.map((x) => x[g][when]); return [Math.min(...v), Math.max(...v)]; };
const summary = Object.fromEntries(["usual", "tight", "slower"].map((id) => {
  const s = sensitivity.filter((x) => x.signal === id), at48 = s.filter((x) => x.widthFt === 48);
  return [id, {
    allWidths: count(s), at48ft: count(at48),
    women65WalkEndAt48ft: range(at48, "women65", "walkEnd"), women65WalkStartAt48ft: range(at48, "women65", "walkStart"), men50WalkEndAt48ft: range(at48, "men50", "walkEnd"),
    women65WalkEndAllWidths: range(s, "women65", "walkEnd"), men50WalkEndAllWidths: range(s, "men50", "walkEnd")
  }];
}));

const pc = (x) => `${Math.round(x * 100)}%`, span = ([a, b]) => `${pc(a)} to ${pc(b)}`;
const row48 = rows.find((r) => r.widthFt === 48 && r.id === "usual");
const verdict = [
  `At 48 ft with the usual timing the main point holds in ${summary.usual.at48ft.both} of ${summary.usual.at48ft.cases} settings: women65 leaving in the last instant of WALK are late in ${span(summary.usual.women65WalkEndAt48ft)} of cases, men50 in ${span(summary.usual.men50WalkEndAt48ft)}.`,
  `Over all widths with the usual timing it holds in ${summary.usual.allWidths.both} of ${summary.usual.allWidths.cases}.`,
  `The part about adults of 50 to 59 weakens when the buffer is counted into the clearance time: it holds in ${summary.tight.allWidths.adultFine} of ${summary.tight.allWidths.cases}, and at 48 ft men50 are late in ${span(summary.tight.men50WalkEndAt48ft)}.`,
  `Other older groups, last instant at 48 ft: women80 (no walking aid) ${pc(row48.late.women80.walkEnd)}, women76 ${pc(row48.lateOtherGroups.women76.walkEnd)}, jp_women85 ${pc(row48.lateOtherGroups.jp_women85.walkEnd)}. Volunteers walk faster than the whole population, so always name the group.`,
  `The clock starts with a foot already on the road: no time is added for the first step.`
];

const out = {
  note: DISCLAIMER,
  settings: { clockStarts: "a foot already on the road", minMps: defaults.minMps, maxMps: defaults.maxMps, moments: WHEN, targetShare: defaults.targetShare },
  groups: Object.fromEntries([...main, ...others].map((g) => [g.id, { label: g.label, meanMps: g.meanMps, sdMps: g.sdMps, sdDerived: g.sdDerived, source: g.source.name }])),
  rows,
  mainPoint: { olderLateMeans: `women65 late share at walkEnd >= ${OLDER_MIN}`, adultFineMeans: `men50 late share at walkEnd <= ${ADULT_MAX}`, countedOver: `each spread times ${SCALES.join(", ")}`, verdict, summary },
  sensitivity
};
const dir = new URL("../results/", import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL("widths.json", dir), JSON.stringify(out, null, 1) + "\n");
console.log(verdict.join("\n"));
console.log(`${rows.length} rows, ${sensitivity.length} sensitivity cases`);
