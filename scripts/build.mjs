/* node scripts/build.mjs [--out dir]     default: dist
   Joins site/parts/*.html into index.html and method.html, copies css, js, fonts and icons,
   turns the data files into js/data.js. A missing part is skipped with a warning.
   {{name}} in a part becomes COPY.name or facts().name; an unknown name stops the build. */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COPY } from "../site/js/copy.js";
import { facts } from "../site/js/model.js";
import * as prepared from "../site/js/prepared.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), ".."), SITE = join(ROOT, "site"), CORE = join(ROOT, "core");
const at = process.argv.indexOf("--out");
if (at > 0 && !process.argv[at + 1]) { console.error("--out needs a folder"); process.exit(1); }
const OUT = resolve(at > 0 ? process.argv[at + 1] : join(ROOT, "dist"));
const MARK = ".ambler-build"; // files are cleaned up only in a folder this script made
if ([ROOT, SITE, CORE].some((d) => d === OUT || d.startsWith(OUT + "/")) || OUT.startsWith(SITE + "/") || OUT.startsWith(CORE + "/")) { console.error(`Refusing to build into ${OUT}`); process.exit(1); }

const PAGES = {
  "index.html": { parts: ["head", "hero", "how", "check", "numbers", "limits", "final", "foot"], js: ["hero.js", "check.js", "numbers.js"], css: ["base.css", "hero.css", "check.css", "story.css"] },
  "method.html": { parts: ["head", "method", "foot"], js: ["method.js"], css: ["base.css", "hero.css", "story.css"], title: "Method · Ambler" }
};
const warnings = [], warn = (m) => { if (!warnings.includes(m)) warnings.push(m); };
const written = new Set([MARK]);
/* Writes beside the target and renames, so a page being served never sees half a file. */
function put(name, data) {
  const file = join(OUT, name);
  written.add(name);
  if (existsSync(file) && readFileSync(file).equals(Buffer.from(data))) return;
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, data); renameSync(tmp, file);
}
const filesIn = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name))).sort() : []);

/* A font that was not downloaded: no preload and no @font-face, so the browser goes straight to the fallback. */
const noFont = (path) => { const f = /fonts\/[\w.-]+/.exec(path)?.[0]; if (!f || existsSync(join(SITE, f))) return false; warn(`site/${f} is missing, the page uses the fallback font. To get it: npm run fonts`); return true; };
const cssFonts = (css) => css.replace(/@font-face\s*\{[^}]*\}\n?/g, (rule) => (noFont(/url\(([^)]*)\)/.exec(rule)?.[1] ?? "") ? "" : rule));

/* ---------- data ---------- */
const json = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : (warn(`${relative(ROOT, file)} is missing, exported as null`), null));
const widths = json(join(CORE, "results/widths.json"));
if (widths) delete widths.sensitivity; // only for checking, a third of a megabyte nobody reads
const data = { speeds: json(join(CORE, "data/speeds.json")), rules: json(join(CORE, "data/rules.json")), widths, sources: json(join(CORE, "data/sources.json")) };

/* Numbers, tables and sources go into the HTML here, so the pages are complete without JavaScript. */
const spans = prepared.words(data), INTO = {
  sourceList: () => prepared.sourceList(data), spreadTable: () => prepared.spreadTable(data), crowdFig: () => prepared.crowdSvg(560),
  numTable: () => widths && prepared.widthTable(data), numNote: () => widths && prepared.widthNote(data), numFrom: () => widths && prepared.widthFrom()
};
function prepare(html) {
  html = html.replace(/(<(\w+)\b[^>]*\bdata-[mn]="(\w+)"[^>]*>)[^<]*(<\/\2>)/g, (_, open, tag, key, close) => {
    if (!Object.hasOwn(spans, key)) throw new Error(`there is no data-m or data-n "${key}" in site/js/prepared.js. Known: ${Object.keys(spans).join(", ")}`);
    return open + spans[key] + close;
  });
  for (const [id, make] of Object.entries(INTO)) {
    const spot = id === "crowdFig" ? /(<figure\b[^>]*\bid="crowdFig"[^>]*>\s*<(div)\b[^>]*>)[^<]*(<\/\2>)/ : new RegExp(`(<(\\w+)\\b[^>]*\\bid="${id}"[^>]*>)[^<]*(</\\2>)`);
    if (spot.test(html)) html = html.replace(spot, (_, open, tag, close) => open + (make() || "") + close); else if (html.includes(`id="${id}"`)) warn(`#${id} is not an empty element, left as it is`);
  }
  return html;
}

/* ---------- pages ---------- */
const HEAD = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Ambler</title>\n<meta name="darkreader-lock">\n<meta name="color-scheme" content="only dark">\n</head>\n<body>\n`;
const names = { ...COPY, ...facts() };
const fill = (html, name) => html.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key) => {
  if (!Object.hasOwn(names, key)) throw new Error(`site/parts/${name}.html: there is no {{${key}}}. Known: ${Object.keys(names).join(", ")}`);
  return names[key];
});
const allPageJs = new Set(Object.values(PAGES).flatMap((p) => p.js));
function build(page, { parts, js, css, title }) {
  let html = parts.map((name) => {
    const file = join(SITE, "parts", `${name}.html`);
    if (existsSync(file)) return fill(readFileSync(file, "utf8"), name).trimEnd() + "\n";
    warn(`site/parts/${name}.html is missing, skipped`);
    return name === "head" ? HEAD : "";
  }).join("");
  if (!/<\/head>/i.test(html)) throw new Error("site/parts/head.html must contain </head>");
  if (!/<\/body>/i.test(html)) html += "</body>\n</html>\n";
  if (title) html = html.replace(/<title>[^<]*<\/title>/i, `<title>${title}</title>`);
  // A script of another page is dropped, a script or style of this page that nobody linked is added.
  html = html.replace(/[ \t]*<script\b[^>]*\bsrc="(?:\.\/)?js\/([\w.-]+)"[^>]*><\/script>\n?/gi, (tag, f) => (allPageJs.has(f) && !js.includes(f) ? "" : tag));
  html = html.replace(/[ \t]*<link\b[^>]*\bas="font"[^>]*>\n?/gi, (tag) => (noFont(tag) ? "" : tag));
  const linked = (path) => new RegExp(`["'](?:\\./)?${path.replace(/\./g, "\\.")}["'?]`).test(html);
  const addCss = css.filter((f) => existsSync(join(SITE, "css", f)) && !linked(`css/${f}`)).map((f) => `<link rel="stylesheet" href="css/${f}">\n`).join("");
  const addJs = js.filter((f) => existsSync(join(SITE, "js", f)) && !linked(`js/${f}`)).map((f) => `<script type="module" src="js/${f}"></script>\n`).join("");
  html = html.replace(/<\/head>/i, () => `${addCss}</head>`).replace(/<\/body>(?![\s\S]*<\/body>)/i, () => `${addJs}</body>`);
  put(page, prepare(html));
}
for (const [page, spec] of Object.entries(PAGES)) build(page, spec);

/* ---------- styles, fonts, icons, everything else in site/ ---------- */
for (const f of filesIn(SITE)) if (!/^(parts|js)\//.test(f) && !/(^|\/)\./.test(f)) put(f, f.endsWith(".css") ? cssFonts(readFileSync(join(SITE, f), "utf8")) : readFileSync(join(SITE, f)));

/* ---------- scripts ---------- */
put("js/data.js", "/* Made by scripts/build.mjs. Do not edit. */\n" + Object.entries(data).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};\n`).join(""));

const script = (text) => text
  .replace(/^import (\w+) from "\.\/data\/(\w+)\.json" with \{ type: "json" \};$/gm, 'import { $2 as $1 } from "./data.js";')
  .replace(/(from\s*|import\s*)"\.\.\/\.\.\/core\/(core|letter|format)\.js"/g, '$1"./$2.js"');
for (const f of ["core.js", "letter.js", "format.js"]) put(`js/${f}`, script(readFileSync(join(CORE, f), "utf8")));
for (const f of filesIn(join(SITE, "js"))) put(`js/${f}`, script(readFileSync(join(SITE, "js", f), "utf8")));
for (const f of written) if (f.startsWith("js/")) {
  const text = readFileSync(join(OUT, f), "utf8");
  if (/\.json" with|\/core\/core\.js|\/core\/(letter|format)\.js/.test(text.replace(/\/\*[\s\S]*?\*\//g, ""))) throw new Error(`${f} still imports a file that is not in the build`);
  for (const [, target] of text.matchAll(/^\s*(?:import|export)\b[^"'\n]*["'](\.\/[^"']+)["']/gm)) if (!written.has(join("js", target))) warn(`${f} imports ${target}, which does not exist`);
}
for (const page of Object.keys(PAGES)) for (const [, ref] of readFileSync(join(OUT, page), "utf8").matchAll(/\b(?:src|href)="((?!https?:|mailto:|data:|#|\/\/)[^"?#]+)/g)) if (!/^\.?\/?$/.test(ref) && !written.has(join(ref))) warn(`${page} points to ${ref}, which does not exist`);

/* ---------- files from an earlier build ---------- */
if (existsSync(join(OUT, MARK))) for (const f of filesIn(OUT)) if (!written.has(f) && !f.endsWith(".tmp")) rmSync(join(OUT, f));
put(MARK, "");
for (const w of warnings) console.warn(`warning: ${w}`);
console.log(`built ${written.size - 1} files into ${OUT}`);
