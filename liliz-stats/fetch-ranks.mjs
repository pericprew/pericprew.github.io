// Daily keyword rank tracking for stats.lilizlab.com (LILIZ 數據中心 → 成長診斷).
// Runs on GitHub Actions (Apple's public search API blocks Cloudflare Workers, same as the ratings job).
// For every app × storefront × term in keywords.json: where the app sits in Apple's public search results
// (top 200), how many results there are, and how hard the term is (median rating count of the top 10).
// Apple's public search API approximates, but is not identical to, App Store search — good for trends.
import fs from "node:fs";

const here = new URL(".", import.meta.url);
const CFG = JSON.parse(fs.readFileSync(new URL("keywords.json", here), "utf8"));
const OUT = new URL("ranks.json", here);
const HIST = new URL("ranks-history.json", here);
const KEEP_DAYS = 180;
const GAP_MS = 3200; // Apple allows roughly 20 requests a minute
const UA = { "user-agent": "liliz-stats-ranks/1.0 (+https://lilizlab.com)", accept: "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());

async function search(cc, term) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${cc}&entity=software&limit=200`;
  for (let i = 0; i < 4; i++) {
    let res;
    try { res = await fetch(url, { headers: UA }); } catch { await sleep(8000); continue; }
    if (res.ok) { try { return JSON.parse(await res.text()); } catch { return null; } }
    if (res.status === 403 || res.status === 429 || res.status >= 500) { await sleep(30000 * (i + 1)); continue; }
    return null;
  }
  return null;
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

const cache = new Map();
const rows = [];
const errors = [];
for (const [appId, app] of Object.entries(CFG.apps)) {
  for (const [cc, terms] of Object.entries(app.terms || {})) {
    for (const t of terms) {
      const key = cc + "|" + t.toLowerCase();
      let r = cache.get(key);
      if (r === undefined) {
        r = await search(cc, t);
        cache.set(key, r);
        await sleep(GAP_MS);
      }
      if (!r) { errors.push(`${cc} "${t}"`); rows.push({ a: appId, cc, t, e: 1 }); continue; }
      const list = r.results || [];
      const i = list.findIndex((x) => String(x.trackId) === appId);
      const top10 = list.slice(0, 10).map((x) => x.userRatingCount || 0);
      rows.push({
        a: appId, cc, t,
        p: i < 0 ? null : i + 1,           // null = not in the top 200
        n: r.resultCount || list.length,    // how many apps Apple returned (max 200)
        m: median(top10),                   // competition: median rating count of the top 10
        top: list[0] ? String(list[0].trackName || "").slice(0, 60) : "",
        topId: list[0] ? String(list[0].trackId) : "",
      });
    }
  }
}

fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), day: today, rows, errors }, null, 0) + "\n");

// history: { "<appId>|<cc>|<term>": { "YYYY-MM-DD": rank or 0 for not-in-top-200 } }
let hist = {};
try { hist = JSON.parse(fs.readFileSync(HIST, "utf8")); } catch {}
for (const r of rows) {
  if (r.e) continue;
  const k = `${r.a}|${r.cc}|${r.t}`;
  (hist[k] ||= {})[today] = r.p || 0;
}
const cutoff = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
for (const k of Object.keys(hist)) {
  for (const d of Object.keys(hist[k])) if (d < cutoff) delete hist[k][d];
  if (!Object.keys(hist[k]).length) delete hist[k];
}
fs.writeFileSync(HIST, JSON.stringify(hist) + "\n");

const ranked = rows.filter((r) => r.p).length;
console.log(`${rows.length} rows, ${ranked} ranked in top 200, ${errors.length} errors`);
if (errors.length > rows.length / 2) { console.error("Too many failed lookups:", errors.slice(0, 10)); process.exit(1); }
