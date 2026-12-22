# Devpost text

**Name:** Ambler

**Tagline:** See who is still on the road when the signal runs out.

**Track:** Healthcare & Environmental

**Links:** Site: https://praywallah.github.io/ambler/ · Code: https://github.com/praywallah/ambler · Video: https://youtu.be/BIYoFG6gEpw

---

**Try it:** https://praywallah.github.io/ambler/ (no sign-in) · **Review it in 5 minutes:** https://github.com/praywallah/ambler/blob/main/JUDGES.md

## Inspiration

WALK is lit, so you step off the curb. A moment later the hand starts to flash and count down. You keep walking, you don't stop, and the time runs out while you are still on the road.

That can happen when everyone did what they were supposed to. The countdown is commonly made for one walking speed, 3.5 feet per second. In a study of 3,145 people 65 and over in England, women averaged about 2.6. The sign says WALK. It never says how fast.

An engineer sees this as a line of arithmetic. The person on the road just feels slow. I wanted that line to be something you can walk through yourself.

## What it does

Ambler shows who is still on the road when a crosswalk signal runs out of time.

1. **Cross the street.** You walk at the pace of Ruth, who is fictional. Her speed is the average from that study. The street is 48 ft, the time is real, and it runs out 3.4 ft from the curb.
2. **Cross again as a man of 50 to 59.** The light is the same, and you have 5.8 seconds to spare.
3. **Check your own crosswalk.** From the sidewalk, tap when WALK lights, when the hand starts flashing and when it stops. Add the street width.
4. **Time your own person.** Ask your mother or a neighbor to walk 20 ft in a hallway. Their pace replaces the average.
5. **Take the letter.** Ambler drafts a request for the city to check the signal, with your numbers in it. Copy, download or print it, and send it yourself.

In the example, about 58 in 100 women 65 and over would still be on the road if they stepped off as WALK ended. For men of 50 to 59 it is fewer than 1 in 100. These are estimates from published walking speeds, not measurements of a real crossing.

## Why Healthcare & Environmental

Crossing the street is how many people reach a pharmacy, a park or a friend. The authors of the England study write that crossings people can't finish in time affect older adults by "limiting independence and opportunities for physical activity and social interaction." Ambler helps a resident or a caregiver notice that and ask for a check.

## How we built it

The site is plain HTML, CSS and JavaScript, with no server and no runtime dependencies. The street is drawn on canvas to scale: one square is 3 inches, one footprint is half a second.

One small model does all the math. It divides the street width by a pace, spreads a group around its published average on a bell curve, and counts who needs more seconds than the signal gives. The picture, the answer, the letter and the shareable link all use that model, so they can't disagree.

48 tests cover it. One compares the formula with 200,000 simulated walkers, and they agree to within half a person in 100. The Method page shows the math line by line, with quotes from the studies and the signal manuals.

The work started on December 22, 2026, during the hackathon. Eight different opening screens came before the site. One was picked, and the rest was built from it.

## Challenges we ran into

**The spread was a guess.** The early version used a spread of walking speeds that no source gave. The study's table prints standard errors, which are something else, so now the spread is worked out from the percentiles in the same table. For people who step off as WALK ends, the late share went down from 62 to 58 in 100. For those who step off as it lights, it went up from 17 to 26.

**The rule had changed.** I took 3 seconds as the minimum for the steady hand. The current edition of the manual says 2. Three is still our example, and now the page says it is kinder than the minimum.

**The wrong ending.** An early text said drivers get a green light when the time runs out. The manual only says that cross traffic can be released from that moment. Now the page says "Time is up."

## Accomplishments that we're proud of

The 18 seconds. You wait through the crossing instead of reading about it.

And the letter. It gives the numbers, says which one is assumed, and asks for a check. It does not accuse anyone.

## What we learned

The group matters more than the formula. Women of 80 to 89 in a Rotterdam study do better than women of 65 and over in the English one, because the Rotterdam study left out people who need a walking aid. A share without the name of its group would mislead people, so Ambler always names it.

## Limits

- Nobody has compared Ambler with people crossing a real street yet.
- It does not tell you when to cross.
- You can't see the length of the steady hand from the sidewalk, so Ambler assumes 3 seconds.
- There are no figures for children or wheelchair users.
- Safari, Firefox and a real phone were not tried yet.
- Signal timing is one part of the problem. NHTSA reports that 67% of the pedestrians 65 and over killed in US crashes in 2024 were not at an intersection.

Similar tools exist. WalkPhase logs crossings automatically on a phone, and PedPal from Carnegie Mellon can ask a signal for more time. Ambler is a web page that lets you walk the gap yourself and write to the city about it.

## What's next

Stand at a few real crosswalks, time the signals and the people who agree to be timed, and see how far off the estimate is. Then show the letter to someone who works with signals and ask what is missing. After that, crossings with an island in the middle.

## Tools and AI

**AI tools:** Claude Code (Anthropic) and OpenAI Codex helped with the code, the research, the design, the video and the texts, including this page. A large share of the work was done with them. The voice in the video is synthetic: Gemini text-to-speech (Google). No AI model runs inside Ambler.

**Everything else:** JavaScript, HTML, CSS, Canvas, Node.js, Playwright for browser checks and screen recording, and ffmpeg for the video. Typefaces: Zodiak, Figtree, Geist Mono.

**Data:** Asher et al., 2012 (*Age and Ageing*); Dommershuijsen et al., 2022 (*Experimental Gerontology*); Colcord et al., 2024 (*Journal of Geriatric Physical Therapy*); the Indiana and Wisconsin signal manuals; NHTSA, *Older Population: 2024 Data* (DOT HS 813 839).

---

**Built with (tags):** javascript, html, css, canvas, node.js, playwright, ffmpeg, claude-code, openai-codex, gemini
