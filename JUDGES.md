# Review Ambler in five minutes

Crosswalk countdowns are commonly made for one walking speed. Ambler lets you cross at a slower one, shows how far you get, and drafts a letter to the city.

Site: https://praywallah.github.io/ambler/ (no sign-in, nothing to install, fits a phone)

## Five steps

**1. Cross the street (1 min).** Press **Cross the street**. It runs in real time and takes about 18 seconds. You should see "Time ran out 3.4 ft from the curb." Then press **Now as a man, 50 to 59**. You should see "Same light, 5.8 s to spare."

**2. Check a street of your own (1 min).** Scroll to "Check your crosswalk." On a real corner you would tap along with the signal. Here press **Type the seconds**: WALK 7, flashing hand 14. Street: 48 ft. Person: **Type the seconds** again, 20 ft in 8 seconds. You should see "5.5 ft short".

**3. Change it, then break it (1 min).** Press **Change** and set the flashing hand to 17. The person now makes it with 0.8 s to spare, and the page says "No letter needed here." Then type `abc` and leave the field: you get a plain message, and the old answer goes away.

**4. Read the letter (1 min).** Set the hand back to 14 and press **Read the whole letter**. It lists what was timed, calls the steady hand assumed, and asks for a check on site. It does not say the signal is wrong. You can copy, download or print it. The page never sends it.

**5. Check the numbers (1 min).** Open **Method**. Ruth's crossing is worked out line by line, with quotes from the studies and manuals below it. With Node.js, run `npm test` in the repo: 48 tests, no install.

## The four criteria

| Criterion | What we say | Where to see it |
|---|---|---|
| Impact | Many older people walk slower than the countdown assumes. In the example, about 58 in 100 women 65 and over are still on the road if they step off as WALK ends. | Step 1, then "Then the same math for 100 women." on the Method page |
| Impact | Someone who is not an engineer leaves with a letter an engineer can check. | Step 4. Code: [`core/letter.js`](core/letter.js) |
| Technical execution | All results come from one tested model. Changing a number changes the picture, the answer, the letter and the link together. | Step 3. Code: [`core/core.js`](core/core.js), [`site/js/model.js`](site/js/model.js). Tests: [`core/test`](core/test), [`tests`](tests) |
| Technical execution | The formula agrees with 200,000 simulated walkers to within half a person in 100. | `npm test`, "exact share agrees with 200000 simulated people to 0.5 points" |
| Creativity | You wait through the crossing yourself, at someone else's pace, before you see a chart. | Step 1 |
| Creativity | The average can be replaced by one real person, timed away from the road. | Step 2 |
| Presentation | The road is drawn to scale: 1 square is 3 inches, 1 footprint is half a second. | First screen and the check section |
| Presentation | The assumptions and gaps are on the page. | "Ambler has never seen your street." and the Method page |

## What it can't do

- Nobody has compared Ambler with people crossing a real street yet.
- The signal in the example is made up. It is kinder than the minimum: with an 11 second hand, which the manuals would allow for 48 ft, the 58 in 100 becomes 79.
- The spread of speeds in the England group is worked out from rounded percentiles.
- With healthier groups the result is much milder: about 28 in 100 for the Rotterdam women of 80 to 89 who walk without an aid.
- A letter may change nothing, and Ambler makes no claim about preventing crashes.
- Safari, Firefox, a real phone and a live screen reader were not tried.

[CLAIMS.md](CLAIMS.md) lists every number with a command to check it. The AI tools that were used are named in the [README](README.md#ai-and-other-tools).
