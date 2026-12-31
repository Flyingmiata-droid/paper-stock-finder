import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { Finder } from "../site/js/finder.js";
const sec = JSON.parse(readFileSync("sec.json")), wd = JSON.parse(readFileSync("wdfull.json"));
const bid = JSON.parse(readFileSync("bid.json"));
const bk = JSON.parse(readFileSync("bk.json"));
// Before Aug 2004 the bankruptcy item number was often misused, so those filings were opened and read.
const real = ([d, c, acc]) => c !== "BK" || d >= "2004-08-24" || bk[acc] === true;
const recs = new Map(), byCik = new Map();
const short = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)));
const secIds = new Set(sec.map((s) => s.k));
for (const s of sec) { const id = `s${s.k}`; recs.set(id, { n: s.n.trim(), st: s.st, t: s.t, k: s.k, a: s.a.map(([n, f, t]) => [n.trim(), f.slice(0, 7), t.slice(0, 7)]), f: s.f?.slice(0, 7), l: s.l?.slice(0, 7), e: s.e.filter(real), m: (bid[s.k] || []).map(([n, d, acc, , k]) => [n, d, acc, secIds.has(k) ? `s${k}` : ""]) }); byCik.set(s.k, id); }
const secByKey = new Map();
for (const r of recs.values()) for (const k of new Set([r.n, ...r.a.map((x) => x[0])].map(Finder.key))) { if (!secByKey.has(k)) secByKey.set(k, []); secByKey.get(k).push(r); }
const redirect = new Map(); let joined = 0;
for (const w of wd) {
  const hits = [...new Set(w.k.map((k) => byCik.get(k)).filter(Boolean))];
  const extra = { q: w.q, w: w.w, o: w.o, b: w.b, d: w.d, p: w.p, r: w.r, x: w.x, s: w.s, dw: w.dw, u: w.u };
  // One Wikidata item to one SEC company only, and only if a name agrees: else keep apart.
  if (hits.length === 1 && !recs.get(hits[0]).q) {
    const r = recs.get(hits[0]);
    const keys = new Set([r.n, ...r.a.map((x) => x[0])].map(Finder.key));
    // The SEC company must be old enough to be the one in Wikidata: SEC files went online by 1997, so a
    // first filing later than that, by a company said to be much older, is likely a newer company.
    const first = Number((r.f || "0").slice(0, 4));
    const same = first <= 1997 || !w.b || w.b >= first - 3;
    if (same && [w.w, ...w.o].some((n) => keys.has(Finder.key(n)))) { Object.assign(r, extra); redirect.set(w.q, hits[0]); joined++; continue; }
  }
  // No CIK in Wikidata: join only when one SEC company has the same full name, was already filing by 1997,
  // and stopped filing within a year of the end date in Wikidata.
  if (!w.k.length && w.b && (w.d || w.dw)) {
    const c = (secByKey.get(Finder.key(w.w)) || []);
    if (c.length === 1 && !c[0].q) {
      const r = c[0], first = Number(r.f.slice(0, 4)), last = Number(r.l.slice(0, 4));
      if (first <= 1997 && w.b <= first && Math.abs(last - (w.d || w.dw)) <= 1) { Object.assign(r, extra); redirect.set(w.q, `s${r.k}`); joined++; continue; }
    }
  }
  recs.set(w.q, { n: w.w, ...extra }); redirect.set(w.q, w.q);
}
for (const r of recs.values()) if (r.r) r.r = r.r.filter(([k, n]) => k !== "owner" || !/blackrock|vanguard|state street|fidelity|fmr|berkshire|capital group|morgan|goldman|invest|asset|fund|price|trust|geode|public|sharehold/i.test(n)).map(([k, n, q, d]) => [k, n, redirect.get(q) || "", d]);
const names = new Map(), files = new Map();
const add = (n, id) => { const k = Finder.key(n); if (!k || k.length < 2) return; let a = names.get(k); if (!a) names.set(k, a = []); if (!a.includes(id)) a.push(id); };
for (const [id, r] of recs) { add(r.n, id); if (r.w) add(r.w, id); for (const x of r.a || []) add(x[0], id); for (const x of r.o || []) if (x.length > 2) add(x, id);
   const p = Finder.recordPath(id); if (!files.has(p)) files.set(p, {}); if (r.w === r.n) delete r.w; const { u, ...keep } = r; files.get(p)[id] = short(keep); }
// Names that Wikipedia only redirects are added last, and only where no record owns the name.
for (const [id, r] of recs) for (const x of r.u || []) { const k = Finder.key(x); if (!names.has(k)) add(x, id); }
for (const [k, ids] of names) { const p = `n/${Finder.shard(k)}.json`; if (!files.has(p)) files.set(p, {}); files.get(p)[k] = ids; }
const D = "../site/data"; rmSync(D, { recursive: true, force: true }); mkdirSync(D + "/n", { recursive: true }); mkdirSync(D + "/c");
let bytes = 0, max = 0; for (const [p, o] of files) { const t = JSON.stringify(o); bytes += t.length; max = Math.max(max, t.length); writeFileSync(`${D}/${p}`, t); }
const about = { made: "2026-12-30", companies: recs.size, names: names.size, sec: sec.length, wikidata: wd.length, joined, renamed: sec.filter((s) => s.a.length).length };
writeFileSync(D + "/about.json", JSON.stringify(about)); console.log(about, files.size, bytes / 1e6, max / 1e3);
