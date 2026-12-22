import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ensureZodiak } from "../scripts/fonts.mjs";

const css = "@font-face{src: url('//cdn.fontshare.com/wf/A/B.woff2') format('woff2'), url('//cdn.fontshare.com/wf/A/B.ttf')}";
const font = Buffer.concat([Buffer.from("wOF2"), Buffer.alloc(6000, 1)]);
const web = (sheet, body, status = 200) => { const asked = []; return { asked, fetcher: async (u) => { asked.push(u); return u.includes("api.") ? new Response(sheet, { status }) : new Response(body); } }; };

test("fonts: downloads once, from Fontshare only; no network is not a disaster", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ambler-")), file = join(dir, "fonts/Zodiak.woff2"); t.after(() => rmSync(dir, { recursive: true }));
  const fails = async (fetcher, re) => { await assert.rejects(ensureZodiak({ file, fetcher }), re); assert.equal(existsSync(file), false); };
  await fails(async () => { throw Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } }); }, /cannot reach api\.fontshare\.com \(ENOTFOUND\)/);
  await fails(web(css, font, 503).fetcher, /answered 503/);
  await fails(web("body{}", font).fetcher, /no woff2 link/);
  await fails(web(css.replaceAll("cdn.fontshare.com", "evil.test"), font).fetcher, /no woff2 link/);
  await fails(web(css, "<html>not a font</html>").fetcher, /not a woff2 font/);
  const good = web(css, font);
  assert.equal(await ensureZodiak({ file, fetcher: good.fetcher }), "downloaded");
  assert.deepEqual(readFileSync(file), font); assert.deepEqual(readdirSync(join(dir, "fonts")), ["Zodiak.woff2"]);
  assert.deepEqual(good.asked[1], "https://cdn.fontshare.com/wf/A/B.woff2");
  assert.equal(await ensureZodiak({ file, fetcher: () => assert.fail("asked again") }), "present");
});
