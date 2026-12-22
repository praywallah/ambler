/* Words that several parts of the page share. Change a phrase here and it changes everywhere.
   FORMAT shows numbers without false precision: sec, feet, fps, share, latest (rounded down).
   In HTML parts write {{timeUp}}: scripts/build.mjs puts the text in. */
import { FORMAT, tries, inHundred, valueUsed } from "../../core/format.js";
import { defaults } from "../../core/core.js";
export { FORMAT, inHundred, valueUsed };
/* The same line when the pace was timed more than once: estimateTimed(3). */
export const estimateTimed = (walks) => `Estimate from ${tries(walks, "walk")}, not a measurement of this crosswalk.`;
export const COPY = Object.freeze({
  timeUp: "Time is up", // the end of the steady hand. Cross traffic may start then or later, so never say that it does
  timeUpFull: "cross traffic can be released", // as in "when cross traffic can be released"
  bufferRule: "at least 2 seconds", // the current rule for the steady hand; the 3 s of the example are our assumption
  timeUpLower: "time is up",
  estimate: "Estimate from published walking speeds, not a measurement of this crosswalk.",
  estimateTimed: estimateTimed(1),
  fictional: "Ruth is fictional. Her pace is the published average for women 65 and over in England.",
  onRoad: "The clock starts with a foot already on the road.",
  generous: "This example is more generous than the minimum: the steady hand may be counted toward the crossing time.",
  latestStart: "latest start that still fits the time", // never "safe": this is arithmetic after the fact, not advice
  steadyHand: `not visible from the sidewalk, assumed ${FORMAT.secShort(defaults.bufferSec)}`,
  timedLabel: "the person I timed"
});
