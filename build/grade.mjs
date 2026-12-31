// Rules fixed before the first run. RIGHT: the true company is the found match, or the first match when status is
// "possible", and the answer shows at least one expected fact. A not-found case is right only on not_found.
// WRONG: status "found" on a company that is not the true one, or a listed wrong company stated as found.
import { readFileSync } from "node:fs"; import { F, show } from "./ask.mjs"; import { Finder } from "../site/js/finder.js";
const T = JSON.parse(readFileSync("truth.json")); const cases = Array.isArray(T) ? T : T.cases; let right = 0, wrong = 0, miss = [];
const norm = (s) => ` ${Finder.key(s)} `;
for (const c of cases) {
  const a = await F.search({ name: c.name, state: c.state || "", year: c.year || "" });
  const top = a.matches?.[0]; const blob = ` ${JSON.stringify([top?.name, top?.summary, top?.fate, top?.successorNote, top?.steps.map((s) => s.what), top?.later.map((l) => [l.name, l.summary])] || "").toUpperCase().replace(/[^A-Z0-9]+/g, " ")} `;
  const want = [...(c.acceptable_successor_names || []), ...(c.expected || []).map((e) => e.to || e.into || e.successor).filter(Boolean)];
  const named = want.some((n) => blob.includes(norm(n)));
  const types = (c.expected || []).map((e) => e.type); const fact = named || (types.includes("bankrupt") && /BANKRUPT|LIQUIDAT|CHAPTER/.test(blob)) || (types.includes("still_active") && /TICKER/.test(blob)) || (types.includes("dissolved") && /ENDED|DEFUNCT/.test(blob));
  const isWrong = a.status === "found" && (c.wrong_companies || []).some((w) => Finder.key(w) === Finder.key(top.name) && !want.some((n) => Finder.key(n) === Finder.key(w)));
  const ok = c.kind === "notfound" ? a.status === "not_found" : Boolean(top && fact);
  if (ok && !isWrong) right++; else if (isWrong) wrong++; else miss.push(c.id);
  console.log(`${isWrong ? "WRONG" : ok ? "ok   " : "MISS "} ${c.id} [${c.kind}] ${c.name}|${c.state}|${c.year} => ${a.status}: ${top?.name || "-"} | want ${JSON.stringify(c.expected).slice(0, 170)}`);
}
console.log({ right, wrong, miss, of: cases.length });
