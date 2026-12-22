/* How numbers and counts are shown to people: seconds and feet to one decimal, shares as whole people out of 100.
   The letter and the page use the same functions, so they never disagree. site/js/copy.js passes them on. */
const one = (x) => String(Math.round(x * 10) / 10);
const unit = (n, single, many) => `${n} ${n === "1" ? single : many}`;
/* What a number rests on: tries(3, "walk") -> "the middle of 3 timed walks". Unknown or 1 -> "one timed walk". */
export const tries = (n, what) => (n > 2 ? `the middle of ${n} timed ${what}s` : n === 2 ? `the average of 2 timed ${what}s` : `one timed ${what}`);
/* What to say about the value taken from n tries: the middle one of three, but the average of two. */
export const valueUsed = (n) => (n > 2 ? "middle value used" : n === 2 ? "average used" : "");
/* The one rule for shares, everywhere: 0.6186 -> "62". An estimate never says nobody or everybody, so 0 is
   "fewer than 1" and 1 is "more than 99". Write "in 100" after it. */
export const inHundred = (x) => (x < 0.01 ? "fewer than 1" : x > 0.99 ? "more than 99" : String(Math.round(x * 100)));
export const FORMAT = Object.freeze({
  num: one,                                                                      // 13.714 -> "13.7"
  sec: (x) => unit(one(x), "second", "seconds"),                                 // 1.288 -> "1.3 seconds"
  secShort: (x) => `${one(x)} s`,
  feet: (x) => (x > 0 && x < 0.05 ? "less than 0.1 feet" : unit(one(x), "foot", "feet")), // 3.38 -> "3.4 feet"
  feetShort: (x) => (x > 0 && x < 0.05 ? "under 0.1 ft" : `${one(x)} ft`),
  fps: (x) => `${unit(one(x), "foot", "feet")} per second`,
  /* The latest start that still fits the time: always rounded DOWN, so the printed start still fits. */
  latest: (x) => unit(one(Math.floor(x * 10 + 1e-9) / 10), "second", "seconds"),
  share: (x) => `${/^\d/.test(inHundred(x)) ? "about " : ""}${inHundred(x)} in 100` // 0.6186 -> "about 62 in 100"
});
