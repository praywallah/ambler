/* Text, tables and pictures made from the data, as HTML strings. Pure: no page needed.
   scripts/build.mjs puts them into the pages, so they are there without JavaScript.
   The pages use the same functions when something has to be drawn again.
   data = { rules, speeds, sources, widths }, the same objects as in data.js. */
import { EXAMPLE, ADULT_ID, result } from "./model.js";
import { inHundred } from "./copy.js";
import { crowd, shareLateAt, defaults, groups, FT_TO_M } from "../../core/core.js";

const f = (x, d = 1) => String(Math.round(x * 10 ** d) / 10 ** d);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const byId = (id) => groups.find((g) => g.id === id), named = (g) => g.label.replace(", ", " ");
const link = (s) => (s.doi ? `https://doi.org/${s.doi}` : s.url), a = (name, url) => `<a href="${esc(url)}">${esc(name)}</a>`;
const E = EXAMPLE, RUTH = E.person.id, signal = { widthFt: E.widthFt, walkSec: E.walkSec, flashSec: E.handSec, bufferSec: E.bufferSec };
const late = (id, sig = signal, opts) => shareLateAt(id, sig, "walkEnd", opts).share;
const must = E.widthFt / (E.handSec + E.bufferSec); // ft/s needed from the last instant of WALK
const aidedGroups = groups.filter((g) => /^(cane|walker)_/.test(g.id));

/* What goes into <span data-m="name"> on the method page and <span data-n="name"> on the main page. */
export function words({ rules, speeds }) {
  const R = result(E), design = rules.rules.clearanceSpeedFps.value, women = byId(RUTH), sd = speeds.groups.find((g) => g.id === RUTH).sdMps, c = sd.inputs;
  const other = groups.find((g) => g.main && g.sex === "women" && g.id !== RUTH);
  return {
    design, raw: f(E.widthFt / design), mps: women.meanMps, fps: f(R.fps, 2), need: f(R.crossingSec), must: f(must, 2),
    tight: inHundred(late(RUTH, { ...signal, flashSec: R.minHandSec })), minBuffer: rules.rules.minBufferSec.value,
    otherName: other ? `${other.sex} of ${other.ages.replace("+", " and over").replace("-", " to ")} in the ${other.label.split(", ").at(-1)} group` : "", otherLate: other ? inHundred(late(other.id)) : "",
    lo: f(defaults.minMps / FT_TO_M), hi: f(defaults.maxMps / FT_TO_M),
    sd: sd.value.toFixed(2), sdLo: sd.range[0].toFixed(2), sdHi: sd.range[1].toFixed(2),
    wide: ((c.p95 - c.p5) / 3.29).toFixed(2), narrow: ((c.p75 - c.p25) / 1.349).toFixed(2),
    p5: c.p5.toFixed(1), p25: c.p25.toFixed(1), p75: c.p75.toFixed(1), p95: c.p95.toFixed(1)
  };
}

/* ---------- the method page ---------- */
/* 100 modelled women, sorted into columns by speed; the needed speed is a border between two columns. W: css pixels. */
export function crowdSvg(W) {
  const people = crowd(RUTH, 100, 1, { sampling: "even" }).people.map((p) => p.speedFps), STEP = 0.25, cols = new Map();
  for (const v of people) { const k = Math.floor((v - must) / STEP + 1e-9); cols.set(k, (cols.get(k) ?? 0) + 1); }
  const lo = Math.min(...cols.keys()), hi = Math.max(...cols.keys()), n = hi - lo + 1, tall = Math.max(...cols.values());
  const s = Math.max(4, Math.min(34, Math.floor(W / n))), gap = s > 24 ? 4 : 3, top = 40, H = top + tall * s, x = (k) => (k - lo) * s;
  const tag = (name, at, text = "") => `<${name} ${Object.entries(at).map(([k, v]) => `${k}="${v}"`).join(" ")}>${text}</${name}>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H + 34}">` + [...cols].sort((p, q) => p[0] - q[0]).flatMap(([k, c]) => Array.from({ length: c }, (_, i) =>
    tag("rect", { x: x(k) + gap / 2, y: H - (i + 1) * s + gap / 2, width: s - gap, height: s - gap, fill: k < 0 ? "var(--hot)" : "var(--ink)" }))).join("")
    + tag("line", { x1: x(0), x2: x(0), y1: 26, y2: H + 8, stroke: "var(--ink)", "stroke-width": 1.5, "stroke-dasharray": "1.5 4", "stroke-linecap": "round" })
    + tag("text", { x: x(0), y: 14, "text-anchor": "middle", style: "fill:var(--ink)" }, `${f(must, 2)} ft/s needed`)
    + tag("line", { x1: 0, x2: n * s, y1: H + 0.75, y2: H + 0.75, stroke: "var(--line)", "stroke-width": 1.5 })
    + tag("text", { x: 0, y: H + 26 }, `${f(must + lo * STEP)} ft/s`)
    + tag("text", { x: n * s, y: H + 26, "text-anchor": "end" }, `${f(must + (hi + 1) * STEP)} ft/s`) + "</svg>";
}
/* The range the spread can lie in. */
export function spreadTable({ speeds }) {
  const sd = speeds.groups.find((g) => g.id === RUTH).sdMps, two = [RUTH, "men65"].map(byId);
  return `<table><thead><tr><th scope="col">Spread</th>${two.map((g) => `<th scope="col">${esc(named(g))}</th>`).join("")}</tr></thead><tbody>${[sd.range[0], sd.value, sd.range[1]].map((sdMps) =>
    `<tr><th scope="row">${sdMps.toFixed(2)} m/s${sdMps === sd.value ? ", used" : ""}</th>${two.map((g) => `<td>${inHundred(late(g.id, signal, { sdMps }))} in 100</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
/* Sources, word for word: a list of <li>. */
const ABOUT = {
  "10.1093/ageing/afs076": ["Women and men, 65 and over", "The average pace of Ruth’s group. 3,145 people in England, timed over 8 ft at home in 2005."],
  "10.1016/j.exger.2021.111646": ["Adults who walk without an aid", "Rotterdam Study, indoor walkway. Each row gives the number of people, the average and the spread in m/s."],
  "10.1519/JPT.0000000000000416": ["People of 90 and over with a cane or a walker", "Members of one US health system. Average and spread in m/s. Not everybody who uses a cane or a walker."]
};
export function sourceList({ rules, speeds, sources }) {
  const item = (title, what, quotes) => `<li><div><h3>${esc(title)}</h3><p>${esc(what)}</p></div><div>${quotes.map(({ quote, links = [] }) =>
    `<blockquote>${/^Table \d/.test(quote) ? esc(quote) : `“${esc(quote)}”`}</blockquote>${links.length ? `<p>${links.map(([name, url]) => a(name, url)).join(" · ")}</p>` : ""}`).join("")}</div></li>`;
  const manual = (key) => { const s = rules.rules[key].source; return { quote: s.quote, links: s.copies.map((c) => [`${c.name.split(",")[0]}, page ${c.printedPage}`, c.url]) }; };
  const quoted = (id, name) => (sources ?? []).filter((s) => s.id === id && s.status !== "not-opened").map((s) => ({ quote: s.quote, links: name ? [[name, s.url]] : [] }));
  const key = (g) => g.source.doi ?? g.source.url, ruth = byId(RUTH), used = groups.filter((g) => g.main || aidedGroups.includes(g)), sd = speeds.groups.find((g) => g.id === RUTH).sdMps;
  const papers = [...new Set([key(ruth), ...used.map(key)])].map((k) => {
    const mine = used.filter((g) => key(g) === k), p = mine[0].source, quotes = [...new Set(mine.map((g) => g.source.quote))];
    return item(...(ABOUT[k] ?? [mine.map((g) => g.label).join("; "), "The average pace of the group."]), quotes.map((quote, i) => ({ quote, links: i === quotes.length - 1 ? [[p.name, link(p)]] : [] })));
  });
  return [...papers,
    item("Where the England spread comes from", "One row of the table in the authors’ manuscript, in m/s.", [{ quote: sd.source.quote, links: [["Asher et al., 2012, manuscript, page 5", sd.source.url]] }]),
    item("The countdown speed", `Where ${rules.rules.clearanceSpeedFps.value} ft/s comes from. The same words stand in both state manuals.`, [manual("clearanceSpeedFps")]),
    item("The steady hand", "How long it has to be, and why it may be counted into the crossing time.", [...quoted("buffer-min"), ...quoted("buffer-counts", "Indiana MUTCD, pages 723 and 724")]),
    item("Slower walkers", "The same manuals already leave room for a longer countdown.", [manual("slowerSpeed")])
  ].join("\n");
}

/* ---------- the width chart: what stands around it ---------- */
const rowsOf = (widths) => widths.rows.filter((r) => r.id === "usual").sort((p, q) => p.widthFt - q.widthFt);
const inFile = (rows) => ({ main: groups.filter((g) => rows[0].late[g.id]).sort((p, q) => p.meanMps - q.meanMps), aided: aidedGroups.filter((g) => rows[0].lateOtherGroups[g.id]) });
export function widthTable({ widths }) {
  const rows = rowsOf(widths), { main, aided } = inFile(rows), cols = [...main.map((g) => [g, "late"]), ...aided.map((g) => [g, "lateOtherGroups"])];
  const cell = (x) => inHundred(x).replace("fewer than ", "&lt;\u2009").replace("more than ", "&gt;\u2009");
  return `<table><caption>People out of 100 still on the road when time is up. First number: they step off as WALK lights. Second: in its last instant.</caption><thead><tr><th scope="col">Width</th>${cols.map(([g]) => `<th scope="col">${esc(named(g))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) =>
    `<tr><th scope="row">${r.widthFt} ft</th>${cols.map(([g, key]) => `<td>${cell(r[key][g.id].walkStart)} <i>then</i> ${cell(r[key][g.id].walkEnd)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
export function widthNote({ widths, rules }) {
  const rows = rowsOf(widths), { aided } = inFile(rows);
  return `Example timing for every width: WALK ${rows[0].walkSec} s, flashing hand = width ÷ ${rules.rules.clearanceSpeedFps.value} ft/s rounded up, then ${rows[0].bufferSec} s of steady hand. Small dips come from the rounding. See <a href="method.html#spread">where the spread comes from</a>.${aided.length ? ` People of 90 and over who use a cane or a walker are in the last columns: when they step off as WALK ends, at least ${Math.floor(100 * Math.min(...rows.flatMap((r) => aided.map((g) => r.lateOtherGroups[g.id].walkEnd))))} in 100 are late at every width.` : ""}`;
}
export function widthFrom() {
  const papers = new Map([RUTH, ADULT_ID].map(byId).map((g) => [g.source.name, g.source]));
  return `Estimate from published walking speeds: ${[...papers.values()].map((p) => a(p.name.match(/^.*?\d{4}/)?.[0] ?? p.name, link(p))).join(" and ")}.`;
}
