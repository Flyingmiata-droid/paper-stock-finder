# Paper Stock Finder

Type the company, state and year from an old US stock certificate. It shows what public records say happened next: new names, mergers, bankruptcy notices, closings. Every step links to its source.

Live: https://paper-stock-finder.pages.dev/

![The certificate form](screenshot.png)

It says found, possible match or not found. It never says what a certificate is worth, never looks for owners or heirs, and never asks for a certificate number.

## Use the search in your own site

If your site is an [open agentic website](https://github.com/cognizant-ai-labs/agentic-web), your agents can ask this one. Add this network to an agent's `tools`:

```
https://paper-stock-finder.pages.dev/paper_stock_finder
```

and `https://paper-stock-finder.pages.dev` to `allowed_peers`. The bridge shares two reads with every site, `trace_company` and `about_the_records`. A family history, probate or bank help site could use it.

You can also take the search without any agent. `site/js/finder.js` is one class with no dependencies:

```js
import { Finder } from "./js/finder.js";
const load = async (path) => {
  const reply = await fetch(`./data/${path}`);
  return reply.ok ? reply.json() : null;
};
const answer = await new Finder(load).search({ name: "General Automation Inc", state: "DE", year: "1997" });
```

Or link straight to a result: `https://paper-stock-finder.pages.dev/#company=General+Automation+Inc&state=DE&year=1997`. The part after `#` stays in the browser.

## How sure is it

Found needs one company that fits the name and the year or the state. A name that is only listed as another name for a company is never more than possible, because Penn Central Company and Penn Central Transportation Company were two companies.

On 30 test names with answers written before the search existed, it showed the right company for 27 and the full story for 20. None of the 30 was a wrong company stated as found. A tester who never saw the code then tried 25 harder names and a few more, and got three wrong companies stated as found. The rule above came from that. No third blind set has been run since. Both sets and the counts are in `build/results.md`.

## What is in the data

122,352 companies and 165,169 names, copied on 2026-12-30.

- SEC EDGAR bulk submissions: names, dates, takeover papers, delistings, bankruptcy notices
- Wikidata: older companies, mergers, start and end dates
- Wikipedia company facts through DBpedia

SEC files online start in the 1990s, so small old mines, oil and land companies are often missing. `build/` holds the scripts, in this order: `cut.py`, `sec.py`, `wd4.py`, `wdcut.py`, `dbp3.py`, `dbmerge.py`, `link.py`, `bid.py`, `bk.py`, `build_data.mjs`. They expect the SEC file `submissions.zip` beside them. The list of Wikipedia redirects is a partial pull, kept as `red.json`; `dbpred.py` is the script it came from. Put your own name and email in the User-Agent lines first, the SEC asks for that.

## Run it

```
npx wrangler pages dev site --ai AI
cd site && node --test "tests/*.test.mjs"
```

The free chat runs an open model on Cloudflare Workers AI through `site/_worker.js` and needs an `AI` binding and a Cloudflare login. The search needs nothing.

## Licenses

Our code is MIT. `site/runtime/` is the reference runtime and keeps its own license. Fonts are OFL. Wikidata facts are CC0. The Wikipedia facts in `site/data/` are CC BY-SA 3.0, from DBpedia. SEC records are public.

Found a wrong record? Open an issue with the company, state, year and a link that shows the right answer. Leave out certificate numbers and names of people.
