/* The method page. Its numbers, table and sources are already in the HTML: scripts/build.mjs puts them there
   from prepared.js. Only the picture depends on the size of the window. */
import { crowdSvg } from "./prepared.js";

const holder = document.querySelector("#crowdFig > div");
let wait = 0, drawn = 0;
function draw() { const W = holder.clientWidth; if (W && W !== drawn) { drawn = W; holder.innerHTML = crowdSvg(W); } }
if (holder) { draw(); addEventListener("resize", () => { clearTimeout(wait); wait = setTimeout(draw, 100); }); }
