/* node scripts/fonts.mjs [--optional]
   Zodiak may be used on a site but not passed on in a repository (ITF Free Font License), so this downloads it
   from Fontshare, its publisher, into site/fonts. Does nothing if the file is there.
   --optional: without a network print a warning and go on; the site then uses Georgia. */
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const CSS = "https://api.fontshare.com/v2/css?f[]=zodiak@1&display=swap"; // 1 = the upright variable font
export const FILE = fileURLToPath(new URL("../site/fonts/Zodiak.woff2", import.meta.url));

async function get(url, fetcher) {
  let r;
  try { r = await fetcher(url, { signal: AbortSignal.timeout(20000) }); } catch (e) { throw new Error(`cannot reach ${new URL(url).host} (${e.cause?.code ?? e.name})`); }
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r;
}
/* -> "present" or "downloaded", or throws an Error with a plain reason. Never leaves half a file. */
export async function ensureZodiak({ file = FILE, fetcher = fetch } = {}) {
  if (existsSync(file)) return "present";
  const css = await (await get(CSS, fetcher)).text(), link = /url\(['"]?(?:https:)?(\/\/cdn\.fontshare\.com\/[^'")\s]+\.woff2)['"]?\)/.exec(css);
  if (!link) throw new Error("the answer from Fontshare has no woff2 link");
  const font = Buffer.from(await (await get(`https:${link[1]}`, fetcher)).arrayBuffer());
  if (font.length < 5000 || font.toString("latin1", 0, 4) !== "wOF2") throw new Error("the downloaded file is not a woff2 font");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, font); renameSync(`${file}.tmp`, file);
  return "downloaded";
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { console.log(`Zodiak: ${await ensureZodiak()}`); }
  catch (e) {
    console.error(`Zodiak was not downloaded: ${e.message}. Without it headings use Georgia. Try again later with: npm run fonts`);
    if (!process.argv.includes("--optional")) process.exitCode = 1;
  }
}
