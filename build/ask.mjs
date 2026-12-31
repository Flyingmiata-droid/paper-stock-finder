import { readFileSync, existsSync } from "node:fs"; import { Finder } from "../site/js/finder.js";
export const F = new Finder(async (p) => { const f = "../site/data/" + p; return existsSync(f) ? JSON.parse(readFileSync(f)) : null; });
export const show = (r) => { if (!r.ok) return console.log(r.reason); console.log(`\n## ${r.asked.name} ${r.asked.state} ${r.asked.year} => ${r.status} more ${r.moreMatches} ruledOut ${JSON.stringify(r.ruledOut)}`);
 for (const m of r.matches) { console.log(" -", m.name, "|", m.summary, "| doubts:", m.doubts.join(" / ")); if (m.steps.length < 14) m.steps.forEach((s) => console.log("     ", s.when, s.what)); m.later.forEach((l) => console.log("    ->", l.name, "|", l.summary)); }
 if (r.similar.length) console.log("  similar", r.similar.map((x) => x.name)); };
if (process.argv[2]) show(await F.search({ name: process.argv[2], state: process.argv[3], year: process.argv[4] }));
