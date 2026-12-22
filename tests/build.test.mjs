import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const run = (root, ...args) => spawnSync(process.execPath, [join(root, "scripts/build.mjs"), ...args], { encoding: "utf8" });

test("the real site builds, twice the same, and its model works from js/data.js", async (t) => {
  const out = mkdtempSync(join(tmpdir(), "ambler-")); t.after(() => rmSync(out, { recursive: true }));
  const r = run(ROOT, "--out", out); assert.equal(r.status, 0, r.stderr);
  const read = (f) => readFileSync(join(out, f), "utf8"), first = read("index.html") + read("js/data.js");
  assert.equal(run(ROOT, "--out", out).status, 0); assert.equal(read("index.html") + read("js/data.js"), first);
  for (const f of ["index.html", "method.html"]) { assert.doesNotMatch(read(f), /\{\{/); assert.equal(read(f).match(/<\/body>/g).length, 1); assert.equal(read(f).match(/<title>/g).length, 1); }
  assert.match(read("method.html"), /<title>Method · Ambler<\/title>/);
  // Complete without JavaScript: no placeholder dots, no empty table, list or number.
  const method = read("method.html"), home = read("index.html"), text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.doesNotMatch(method, /data-m="[^"]*"[^>]*>\s*(…|<)/); assert.doesNotMatch(text(method), /…|undefined|NaN|null/);
  assert.match(text(method), /48 ft ÷ 3\.5 ft\/s = 13\.7 s, rounded up/); assert.match(text(method), /you need 2\.82 ft\/s/);
  assert.ok(method.match(/<blockquote>/g).length >= 10); assert.match(method, /id="spreadTable"[^>]*><table>/); assert.equal(method.match(/<rect /g).length, 100);
  for (const s of ["https://doi.org/10.1093/ageing/afs076", "at least 2 seconds prior", "Table 2, usual gait speed"]) assert.ok(method.includes(s), s);
  assert.match(method, /id="numTable"[^>]*><table>/); assert.match(method, /id="numNote">Example timing/); assert.match(home, /id="numFrom">Estimate from published walking speeds: <a /);
  const cane = /<th scope="row">108 ft<\/th>(.*?)<\/tr>/.exec(method)[1]; assert.doesNotMatch(cane, /<td>99 |100/); // 0.99002 is "more than 99"
  const built = await import(pathToFileURL(join(out, "js/model.js"))), source = await import("../site/js/model.js");
  assert.deepEqual(built.result(), source.result()); assert.equal(built.letterText(), source.letterText());
  const { widths } = await import(pathToFileURL(join(out, "js/data.js")));
  const row = widths.rows.find((x) => x.widthFt === 48 && x.id === "usual");
  assert.ok(Math.abs(row.late.women65.walkEnd - source.result(source.EXAMPLE).shares.find((s) => s.chosen).atEnd) < 1e-4, "widths.json is stale: run node core/scripts/widths.js");
});

test("parts: order, missing ones, words, scripts of the right page, stale files", (t) => {
  const root = mkdtempSync(join(tmpdir(), "ambler-")); t.after(() => rmSync(root, { recursive: true }));
  for (const d of ["core", "scripts"]) cpSync(join(ROOT, d), join(root, d), { recursive: true });
  mkdirSync(join(root, "site/parts"), { recursive: true }); mkdirSync(join(root, "site/js"));
  for (const f of ["model.js", "copy.js", "prepared.js"]) cpSync(join(ROOT, "site/js", f), join(root, "site/js", f));
  const part = (n, s) => writeFileSync(join(root, "site/parts", `${n}.html`), s), page = (n) => readFileSync(join(root, "dist", n), "utf8");
  part("foot", "<i>FOOT</i>"); part("how", "<i>HOW</i>"); part("hero", "<i>HERO {{ruthShortFt}} {{timeUp}} $&</i>"); part("method", "<i>METHOD</i>");
  writeFileSync(join(root, "site/js/hero.js"), "export {};");
  let r = run(root); assert.equal(r.status, 0, r.stderr); assert.match(r.stderr, /check\.html is missing/);
  assert.match(page("index.html"), /HERO 3\.4 Time is up \$&[\s\S]*HOW[\s\S]*FOOT[\s\S]*src="js\/hero\.js"/);
  assert.doesNotMatch(page("method.html"), /hero\.js|HERO/);
  part("foot", '<script type="module" src="js/hero.js"></script>\n</body></html>');
  rmSync(join(root, "site/parts/how.html")); writeFileSync(join(root, "site/js/old.js"), "");
  r = run(root); assert.equal(page("index.html").match(/hero\.js/g).length, 1); assert.doesNotMatch(page("method.html"), /hero\.js/);
  rmSync(join(root, "site/js/old.js")); run(root); assert.equal(existsSync(join(root, "dist/js/old.js")), false);
  part("how", "{{nothing}}"); r = run(root); assert.notEqual(r.status, 0); assert.match(r.stderr, /how\.html: there is no \{\{nothing\}\}/);
  part("how", ""); mkdirSync(join(root, "site/css")); mkdirSync(join(root, "site/fonts"));
  const face = (n) => `@font-face{font-family:${n};src:url(../fonts/${n}.woff2) format("woff2")}\n`, preload = (n) => `<link rel="preload" href="fonts/${n}.woff2" as="font" crossorigin>\n`;
  writeFileSync(join(root, "site/css/base.css"), face("Zodiak") + face("Figtree") + "h1{font-family:Zodiak,Georgia}"); writeFileSync(join(root, "site/fonts/Figtree.woff2"), "x");
  part("head", `<!doctype html><head><title>Ambler</title>\n${preload("Zodiak")}${preload("Figtree")}</head><body>`);
  r = run(root); assert.equal(r.status, 0, r.stderr); assert.match(r.stderr, /Zodiak\.woff2 is missing, the page uses the fallback font.*npm run fonts/);
  assert.doesNotMatch(page("index.html"), /Zodiak/); assert.match(page("index.html"), /fonts\/Figtree/); assert.equal(page("css/base.css"), face("Figtree") + "h1{font-family:Zodiak,Georgia}");
  writeFileSync(join(root, "site/fonts/Zodiak.woff2"), "x"); r = run(root); assert.doesNotMatch(r.stderr, /fallback/); assert.match(page("index.html"), /fonts\/Zodiak/); assert.match(page("css/base.css"), /fonts\/Zodiak/);
  part("how", '<b data-m="nope">…</b>'); r = run(root); assert.notEqual(r.status, 0); assert.match(r.stderr, /no data-m or data-n "nope"/);
  part("how", '<b data-n="design">?</b><ul id="sourceList"></ul>'); r = run(root); assert.equal(r.status, 0, r.stderr); assert.match(page("index.html"), /<b data-n="design">3\.5<\/b><ul id="sourceList"><li>/);
  for (const bad of [root, join(root, "site"), join(root, "core/x")]) assert.notEqual(run(root, "--out", bad).status, 0, bad);
  assert.ok(readdirSync(join(root, "site/parts")).length > 0);
});
