# Ambler

Ambler shows who is still on the road when a crosswalk signal runs out of time, and drafts a letter asking the city to check it.

**Site:** https://praywallah.github.io/ambler/ · **Video (1:56):** https://youtu.be/BIYoFG6gEpw · **Review it in 5 minutes:** [JUDGES.md](JUDGES.md) · **Every number:** [CLAIMS.md](CLAIMS.md)

## Try it in 30 seconds

1. Open the site and press **Cross the street**. You cross a 48 ft street in real time, at 2.6 feet per second. That is the average pace of women 65 and over in a study from England. Ruth herself is fictional.
2. You step off in the last instant of WALK. After 17 seconds the time is up, and you still have 3.4 ft to go.
3. Press **Now as a man, 50 to 59**. The light is the same, and this time you have 5.8 seconds to spare.

You can also move Ruth along the crossing with the mouse, a finger or the arrow keys. There is no sign-in and nothing to install.

## Check a real crosswalk

- **The signal.** Stand on the sidewalk and tap three times: WALK lights up, the hand starts flashing, the hand stops. You can also type the seconds.
- **The street.** Enter the width in feet. If you don't have it, count the lanes and get a rough guess.
- **The person.** Time someone you know over 20 ft, in a hallway or on a sidewalk, never on the road. Or use a published average.

You get one sentence with the result, a picture of the crossing, and a letter to copy, download or print. The page sends nothing. The person's name stays out of the link and out of the letter.

## How it works

The math is street width divided by walking pace. If that takes longer than the seconds left on the signal, the person is still on the road when time is up.

The countdown is commonly made for one speed, 3.5 feet per second. For 48 ft that gives 13.7 seconds, so the example signal flashes for 14 and holds a steady hand for 3 more. Ruth needs 18.3 seconds and has 17.

For a group, Ambler spreads people around the published average on a bell curve and counts how many are too slow. In the example, stepping off as WALK ends:

| Group | Still on the road when time is up |
|---|---|
| Women 65 and over, England | about 58 in 100 |
| Men 65 and over, England | about 45 in 100 |
| Women 80 to 89 who walk without an aid, Rotterdam | about 28 in 100 |
| Men 50 to 59, Rotterdam | fewer than 1 in 100 |

The Rotterdam study left out people who need a walking aid. That is why its women of 80 to 89 do better than the younger group from England, and why the group is always named next to the number.

The code is plain JavaScript with no runtime dependencies and no server. [`core/core.js`](core/core.js) does the arithmetic, [`core/letter.js`](core/letter.js) writes the letter, and [`site/js/model.js`](site/js/model.js) holds the state for the page. No AI model runs in the product.

## Limits

- It is an estimate from published walking speeds, not a measurement of your crosswalk. Nobody has compared it with people crossing a real street yet.
- It does not tell anyone when to cross.
- You can't see from the sidewalk how long the steady hand holds cross traffic. State manuals ask for at least 2 seconds. Ambler assumes 3 and says so.
- The England study prints no spread, so the spread is worked out from its rounded percentiles.
- Crossings with an island, a push button or a sensor may be timed another way.
- There are no figures for children or wheelchair users. The cane and walker speeds come from people of 90 and over.
- It was checked in Chromium at desktop and phone sizes. Safari, Firefox, a real phone and a live screen reader were not tried.
- "Late" means still on the road. It does not mean hit by a car. According to NHTSA, 67% of the pedestrians 65 and over killed in US traffic crashes in 2024 were not at an intersection, so signal timing is one part of a bigger problem.

## Similar tools

Other people work on this too. [WalkPhase](https://apps.apple.com/ie/app/walkphase/id6761501395) is a phone app that records your crossings automatically, checks the timing at three walking speeds and makes a PDF report for the road authority. [PedPal](https://www.cs.cmu.edu/news/2023/pedpal), from Carnegie Mellon, talks to the traffic signal and can ask it for more time. Ambler is smaller than both. It is a web page where you walk the crossing at someone else's pace, time one person you know away from traffic, and leave with a letter whose numbers you can trace. If you want automatic logging, WalkPhase does more.

## Run it and check it

You need Node.js 22 or newer (tested on 26) and nothing from npm.

```bash
npm test              # 48 tests
npm run build         # writes dist/
python3 -m http.server 4173 -d dist
```

Then open http://127.0.0.1:4173/. Opening the file directly from disk will not work, because the page uses JavaScript modules. `npm run widths` recalculates the data behind the chart.

## Sources

Walking speeds:
- Asher et al., 2012, *Age and Ageing*: [article](https://doi.org/10.1093/ageing/afs076), [author manuscript](https://discovery.ucl.ac.uk/id/eprint/1360042/1/Most_older_pedestrians_AandA_postprint_VERSION_A.pdf). Women and men 65 and over, England.
- Dommershuijsen et al., 2022, [*Experimental Gerontology*](https://doi.org/10.1016/j.exger.2021.111646). The Rotterdam groups.
- Colcord et al., 2024, [*Journal of Geriatric Physical Therapy*](https://doi.org/10.1519/JPT.0000000000000416). People 90 and over with a cane or a walker.

Signal timing: Section 4I.06, read in the [Indiana](https://www.in.gov/dA/50996effc7/IMUTCD-Part-4-11th-ed.pdf?language_id=1) and [Wisconsin](https://www.wisconsindot.gov/dtsdManuals/traffic-ops/manuals-and-standards/wmutcd/wmutcd-ch04.pdf) manuals. The federal file would not open when this was checked.

Crashes: NHTSA, *Older Population: 2024 Data*, DOT HS 813 839, page 9, read in the [US DOT library copy](https://rosap.ntl.bts.gov/view/dot/93867).

The word-for-word quotes and page numbers are in [`core/data/sources.json`](core/data/sources.json), including the sources that did not open. A few more groups in the list come from two studies named in [`core/data/speeds.json`](core/data/speeds.json).

## AI and other tools

Claude Code (Anthropic) and OpenAI Codex helped with the code, the research, the design, the video and the texts, this file included. A large share of the work was done with them. The voice in the video is synthetic: Gemini text-to-speech (Google). The project also uses Node.js, Playwright for browser checks and screen recording, ffmpeg for the video, and the typefaces Zodiak, Figtree and Geist Mono.

## License

The code is under the [MIT License](LICENSE). The fonts in `site/fonts` are not covered by it: each stays under its own license from its makers.
