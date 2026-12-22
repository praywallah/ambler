# Claims and evidence

Every number on the site and in the texts, where it comes from, and how to check it. Run the commands from the root of the repo. You need Node.js 22 or newer, and Python 3.8 or newer for command D. Nothing has to be installed.

| Kind | What it means |
|---|---|
| **CALCULATED** | Run the command and get the same number. It is a model, not a measurement. |
| **QUOTED** | Read in the source named in the row. |
| **ASSUMED** | Our own choice. No source sets it. |
| **NOT CLAIMED** | We don't say this. |

## Commands

**A.** All tests:

```bash
npm test
```

**B.** The Ruth example, all numbers at once:

```bash
node -e 'import("./site/js/model.js").then(m => console.log(m.facts(), m.result(m.EXAMPLE)))'
```

**C.** Sam, who walks 20 ft in 8 seconds, with a 14 second and a 17 second hand:

```bash
node -e 'import("./site/js/model.js").then(m => { for (const handSec of [14, 17]) console.log(m.result({ ...m.EXAMPLE, handSec, person: { kind: "timed", fps: 20 / 8 } })) })'
```

**D.** The late shares behind the chart, recalculated in Python without our code. It should print `792 compared, 0 differ`:

```bash
python3 - <<'PY'
import json
from statistics import NormalDist
w = json.load(open("core/results/widths.json"))
def late(g, feet, sec):
    d, lo, hi = NormalDist(g["meanMps"], g["sdMps"]), 0.05, 2.2
    v = min(hi, max(lo, feet * 0.3048 / sec))
    return (d.cdf(v) - d.cdf(lo)) / (d.cdf(hi) - d.cdf(lo))
n = bad = 0
for r in w["rows"]:
    after = r["flashSec"] + r["bufferSec"]
    for name, x in {**r["late"], **r["lateOtherGroups"]}.items():
        for when, sec in (("walkStart", r["walkSec"] + after), ("walkEnd", after)):
            n += 1
            bad += abs(late(w["groups"][name], r["widthFt"], sec) - x[when]) > 6e-5
print(f"{n} compared, {bad} differ")
PY
```

**E.** Late shares for every group at 48 ft, first with a 14 second hand, then with 11:

```bash
node -e 'import("./core/core.js").then(c => { for (const flashSec of [14, 11]) for (const g of c.groups) console.log(flashSec, g.label, ["walkStart", "walkEnd"].map(w => (100 * c.shareLateAt(g.id, { widthFt: 48, walkSec: 7, flashSec, bufferSec: 3 }, w).share).toFixed(1)).join("  ")) })'
```

**F.** What a different spread would change for women 65 and over:

```bash
node -e 'import("./core/core.js").then(c => { for (const sdMps of [0.2, 0.27, 0.3, 0.33]) console.log(sdMps, (100 * c.shareLateAt("women65", { widthFt: 48, walkSec: 7, flashSec: 14, bufferSec: 3 }, "walkEnd", { sdMps }).share).toFixed(1)) })'
```

## The example

| # | Claim | Kind | Evidence |
|---|---|---|---|
| 1 | The street is 48 ft, WALK is 7 s, the steady hand is 3 s. | ASSUMED | An example, not a real crossing. `example` in [`rules.json`](core/data/rules.json) |
| 2 | 48 ft at 3.5 ft/s takes 13.7 s, so the hand flashes for 14 s. | CALCULATED | B, `designHandSec`. By hand: 48 / 3.5 = 13.71 |
| 3 | Counting the steady hand in, 11 s of flashing hand would be enough. | CALCULATED | B, `minHandSec` |
| 4 | Ruth walks 2.6 ft/s, needs 18.3 s, has 17 s, and ends 3.4 ft and 1.3 s short. | CALCULATED | B: `ruthFps`, `crossingSec`, `leftSec`, `ruthShortFt`, `ruthLateSec`. Worked by hand in [`core.test.js`](core/test/core.test.js) |
| 5 | The latest start that still fits Ruth is 5.7 s into WALK. | CALCULATED | B, `ruthLastSafeStepSec` |
| 6 | The average man of 50 to 59 makes it with 5.8 s to spare, while Ruth is still 19 ft from the curb. | CALCULATED | 1.31 m/s is 4.30 ft/s. 48 / 4.30 = 11.2 s, and 17 - 11.2 = 5.8. Ruth covers 29.3 ft in 11.2 s |
| 7 | Sam needs 19.2 s and ends 5.5 ft short. A 17 s hand is enough, with 0.8 s to spare. | CALCULATED | C |

## People out of 100

| # | Claim | Kind | Evidence |
|---|---|---|---|
| 8 | Women 65 and over: about 58 in 100 late if they step off as WALK ends, about 26 if they step off as it lights. | CALCULATED | B, E |
| 9 | Stepping off as WALK ends: men 65 and over about 45 in 100, women 80 to 89 without an aid about 28, men 50 to 59 fewer than 1. | CALCULATED | E |
| 10 | With an 11 s hand, the 58 in 100 becomes 79. | CALCULATED | E |
| 11 | If the spread is 0.27 or 0.33 m/s instead of 0.30, the 58 becomes 59 or 57. With the 0.20 we started from it was 62. | CALCULATED | F |
| 12 | For women 65 and over the share goes from 41 in 100 on a 24 ft street to 70 in 100 on a 120 ft street. It dips by less than 1 at two of the widths, because the flashing hand is rounded up to whole seconds. | CALCULATED | [`widths.json`](core/results/widths.json), rows with `"id": "usual"`. `npm run widths` rebuilds the file |
| 13 | From 48 to 96 ft the flashing hand grows from 14 to 28 s, yet the late share for women 65 and over grows from 58 to 68 in 100. | CALCULATED | `widths.json`, the same rows, `flashSec` and `women65.walkEnd` |
| 14 | The shares in the chart match a separate calculation. | CALCULATED | D |
| 15 | The formula agrees with 200,000 simulated walkers to within half a person in 100. | CALCULATED | A, "exact share agrees with 200000 simulated people to 0.5 points" |
| 16 | For the same width, more seconds never leave more people on the road. For the same seconds, a wider street never leaves fewer. | CALCULATED | A, "more seconds never makes more people late, wider never fewer", every group, 6 to 300 ft |
| 17 | 48 tests pass. | CALCULATED | A |

## Numbers from outside

| # | Claim | Kind | Evidence |
|---|---|---|---|
| 18 | Average pace in England: women 65 and over 0.8 m/s, men 0.9. A sample of 3,145 people, timed over 8 ft at home. | QUOTED | Asher et al., 2012, [manuscript](https://discovery.ucl.ac.uk/id/eprint/1360042/1/Most_older_pedestrians_AandA_postprint_VERSION_A.pdf), abstract and Table 1 |
| 19 | The spread for both England groups is 0.30 m/s. | CALCULATED | Worked out from the percentiles in that table, which prints no spread. Formula in [`speeds.json`](core/data/speeds.json), checked in A |
| 20 | Rotterdam: men 50 to 59 1.31 m/s, women 80 to 89 0.98 m/s, people who need a walking aid left out. | QUOTED | Dommershuijsen et al., 2022, Table 3. Quotes in [`sources.json`](core/data/sources.json) |
| 21 | People 90 and over: 0.43 and 0.44 m/s with a cane, 0.36 and 0.41 with a walker (women, men). | QUOTED | Colcord et al., 2024, Table 2. Quotes in `sources.json` |
| 22 | The common design speed is 3.5 ft/s, WALK should last at least 7 s, the steady hand must last at least 2 s and may count toward the crossing time. | QUOTED | Section 4I.06 in the Indiana and Wisconsin manuals. The note about counting was read only in the Indiana copy. The federal file did not open |
| 23 | In the US in 2024, 67% of the pedestrians 65 and over who were killed were not at an intersection. | QUOTED | NHTSA, DOT HS 813 839, page 9: "the proportion of pedestrian traffic fatalities in 2024 that occurred at non-intersection locations (67%)". [US DOT library copy](https://rosap.ntl.bts.gov/view/dot/93867) |

## Our own choices

| # | Claim | Kind | Evidence |
|---|---|---|---|
| 24 | The clock starts with a foot already on the road. | ASSUMED | Kinder to the signal: a late first step only makes the result worse |
| 25 | Nobody in the model is slower than 0.05 m/s or faster than 2.2 m/s. | ASSUMED | `model` in [`speeds.json`](core/data/speeds.json) |
| 26 | A lane is about 10 to 12 ft, and the lane buttons use 11. | ASSUMED | A rough guess for people without a tape. We have no source for it, and the page calls it a guess |
| 27 | Ambler prevents crashes, or shows that a signal is wrong. | NOT CLAIMED | "Ambler has never seen your street." on the site |
| 28 | Ambler was tested on a real street. | NOT CLAIMED | It was not |
