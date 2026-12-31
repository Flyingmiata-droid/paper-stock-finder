// The search itself. No AI, no page code. The page, the assistant and the bridge that
// other agent sites call all use this one class, so they give the same answer.

/**
 * Finds what public records say happened to a company named on an old stock certificate.
 *
 * It never guesses. A match is "found" only when one company fits the name and the year
 * or state agrees with the record. Anything weaker is "possible" and says why.
 */
export class Finder {
  /** Legal endings that certificates and records write in many ways. */
  static ENDINGS = new Set(["INC", "INCORPORATED", "CORP", "CORPORATION", "CO", "COMPANY",
    "COMPANIES", "COS", "LTD", "LIMITED", "LP", "LLC", "PLC", "LLP", "NV", "SA", "AG"]);

  /** What each short code in the data files means. */
  static EVENTS = {
    BK: "Filed a notice under the SEC heading for bankruptcy or receivership",
    DEFM14A: "Sent shareholders a proxy statement about a merger or sale",
    DEFM14C: "Sent shareholders a notice about a merger or sale",
    "8-K12B": "Reported that one company took over another's SEC registration",
    "8-K12G3": "Reported that one company took over another's SEC registration",
    CTRL: "Reported a change in who controls the company",
    25: "Notice filed to take a security off a stock exchange",
    "25-NSE": "A stock exchange filed a notice to take a security off its list",
    "15-12G": "Filed to end its SEC registration for a class of securities",
    "15-12B": "Filed to end its SEC registration for a class of securities",
  };

  /** Two letter codes and names of the states, for the form and the checks. */
  static STATES = {
    AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado",
    CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia",
    HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky",
    LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
    MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire",
    NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota",
    OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island",
    SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
    VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  };

  /**
   * :param load: Function that takes a path such as "n/ap.json" and returns a promise of
   *   its parsed JSON, or null when there is no such file.
   */
  constructor(load) {
    this.load = load;
    this.cache = new Map();
  }

  /**
   * Turn a printed company name into the form both sides are compared in.
   *
   * :param name: Any company name.
   * :return: Capital letters and digits, with legal endings and a leading THE removed.
   */
  static key(name) {
    let text = String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase()
      .replace(/\u00d8/g, "O").replace(/\u00c6/g, "AE").replace(/\u0152/g, "OE");
    text = text.replace(/\s*[/\\](?:[A-Z]{2,3}|NEW|OLD|ADR|FI|TA|CAN)[/\\]?\s*$/g, " ");
    text = text.replace(/&/g, " AND ").replace(/['\u2018\u2019.]/g, "").replace(/[^A-Z0-9]+/g, " ").trim();
    let words = text.split(" ").filter(Boolean);
    // Join initials, so "I B M" and "A T AND T" match "IBM" and "AT AND T" writing.
    const joined = [];
    for (const word of words) {
      const last = joined.length - 1;
      if (word.length === 1 && last >= 0 && joined[last].initials) {
        joined[last].text += word;
      } else {
        joined.push({ text: word, initials: word.length === 1 });
      }
    }
    words = joined.map((part) => part.text);
    if (words.length > 1 && words[0] === "THE") {
      words.shift();
    }
    if (words.length > 1 && words[words.length - 1] === "THE") {
      words.pop();
    }
    while (words.length > 1 && (Finder.ENDINGS.has(words[words.length - 1]) || words[words.length - 1] === "AND")) {
      words.pop();
    }
    return words.join(" ").replace(/\bRAIL ROAD\b/g, "RAILROAD").replace(/\bRR\b/g, "RAILROAD")
      .replace(/\bRY\b/g, "RAILWAY").replace(/\bINTL\b/g, "INTERNATIONAL").replace(/\bMFG\b/g, "MANUFACTURING")
      .replace(/\bAIR LINES\b/g, "AIRLINES").replace(/\bTEL\b/g, "TELEPHONE");
  }

  /** How each kind of legal ending is said to the visitor. */
  static ENDING_WORDS = { INC: "Incorporated", CORP: "Corporation", CO: "Company", LTD: "Limited", LLC: "LLC", LP: "a partnership" };

  /**
   * Give the kind of legal ending a name has, such as "CORP" for "Corporation".
   *
   * :param name: Any company name.
   * :return: A key of ENDING_WORDS, or "" when there is none.
   */
  static ending(name) {
    const text = String(name).toUpperCase().replace(/\s*[/\\](?:[A-Z]{2,3}|NEW|OLD|ADR|FI|TA|CAN)[/\\]?\s*$/g, "").replace(/\./g, "").replace(/[^A-Z]+/g, " ").trim();
    const last = text.split(" ").pop();
    return { INC: "INC", INCORPORATED: "INC", CORP: "CORP", CORPORATION: "CORP", CO: "CO", COMPANY: "CO", COMPANIES: "CO", COS: "CO", LTD: "LTD", LIMITED: "LTD", LLC: "LLC", LP: "LP" }[last] || "";
  }

  /**
   * Name the data file that holds a key.
   *
   * :param key: A key from key().
   * :return: Two characters, padded with "_".
   */
  static shard(key) {
    const two = key.replace(/ /g, "").slice(0, 2).padEnd(2, "_").toLowerCase();
    // Second letters share a file in pairs (a and b, c and d), which keeps the file count low.
    const pairs = "abcdefghijklmnopqrstuvwxyz0123456789";
    const place = pairs.indexOf(two[1]);
    return two[0] + (place < 0 ? "_" : pairs[place - (place % 2)]);
  }

  /**
   * Name the data file that holds a company record.
   *
   * :param id: A record id, such as "s320193" or "Q312".
   * :return: The path under the data folder.
   */
  static recordPath(id) {
    return `c/${Number(id.slice(1)) % 400}.json`;
  }

  async file(path) {
    if (!this.cache.has(path)) {
      this.cache.set(path, this.load(path));
    }
    try {
      return await this.cache.get(path);
    } catch (error) {
      // Do not remember a failed download.
      this.cache.delete(path);
      throw error;
    }
  }

  async record(id) {
    const file = await this.file(Finder.recordPath(id));
    return file && file[id] ? { id, ...file[id] } : null;
  }

  /**
   * Check the visitor's input before any search.
   *
   * :param input: An object with name, state and year.
   * :return: {ok: true, name, state, year, key} or {ok: false, reason, field}.
   */
  static check(input) {
    const name = String(input?.name ?? "").replace(/\s+/g, " ").trim();
    const stateText = String(input?.state ?? "").trim();
    const yearText = String(input?.year ?? "").trim();
    if (name.length < 2 || name.length > 120 || !/[\p{L}\p{N}]/u.test(name) || !Finder.key(name)) {
      return { ok: false, field: "name", reason: "Type the company name as it is printed on the certificate." };
    }
    let state = stateText.toUpperCase();
    for (const [code, full] of Object.entries(Finder.STATES)) {
      if (full.toUpperCase() === state) {
        state = code;
      }
    }
    if (state && !Finder.STATES[state]) {
      return { ok: false, field: "state", reason: "Pick a US state, or leave the state empty." };
    }
    const thisYear = new Date().getFullYear();
    if (yearText && (!/^\d{4}$/.test(yearText) || Number(yearText) < 1780 || Number(yearText) > thisYear)) {
      return { ok: false, field: "year", reason: `Use a four digit year from 1780 to ${thisYear}, or leave it empty.` };
    }
    return { ok: true, name, state, year: yearText ? Number(yearText) : null, key: Finder.key(name) };
  }

  /**
   * Search the records for one certificate.
   *
   * :param input: An object with name, state and year. Only the name is needed.
   * :return: A promise of the answer: status "found", "possible" or "not_found", with
   *   the matches, or {ok: false, reason, field} when the input is refused.
   */
  async search(input) {
    const asked = Finder.check(input);
    if (!asked.ok) {
      return asked;
    }
    const answer = {
      ok: true,
      asked: { name: asked.name, state: asked.state || null, year: asked.year },
      status: "not_found",
      matches: [],
      similar: [],
    };
    const names = (await this.file(`n/${Finder.shard(asked.key)}.json`)) || {};
    const ids = names[asked.key] || [];
    const found = [];
    for (const id of ids.slice(0, 40)) {
      const record = await this.record(id);
      if (record) {
        found.push(this.judge(record, asked));
      }
    }
    found.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    // Several companies used this name. One that fits the state or the year better than
    // all the others goes first, but it is "found" only when no other one also fits.
    const fits = found.filter((match) => match.fits);
    const rivals = found.filter((match) => !match.ruledOut);
    const others = rivals.filter((match) => !match.fits && (!match.unlikely || (match.newer && !fits[0]?.record.k)));
    if (fits.length === 1 && others.length === 0) {
      answer.status = "found";
      rivals.splice(0, rivals.length, fits[0], ...rivals.filter((match) => match !== fits[0]));
    } else if (rivals.length) {
      answer.status = "possible";
    }
    answer.matches = [];
    // When one fits, the others are only named, with the reason they do not.
    const shown = answer.status === "found" ? rivals.slice(0, 1) : rivals.slice(0, 6);
    answer.alsoNamed = answer.status === "found" ? rivals.slice(1, 5).map((match) => ({ name: match.name, why: match.doubts[0] })) : [];
    for (const match of shown) {
      answer.matches.push(await this.describe(match, answer.status, asked));
    }
    answer.moreMatches = answer.status === "found" ? 0 : Math.max(0, rivals.length - 6);
    answer.ruledOut = found.filter((match) => match.ruledOut).slice(0, 4)
      .map((match) => ({ name: match.record.n, why: match.ruledOut }));
    if (answer.status === "not_found") {
      const out = new Set(answer.ruledOut.map((item) => item.name));
      answer.similar = (await this.similar(asked.key, names)).filter((item) => !out.has(item.name));
    }
    return answer;
  }

  /**
   * Compare one record with the certificate's state and year.
   *
   * :param record: A company record whose name matches.
   * :param asked: The checked input.
   * :return: The record with a score, whether it fits, and the reasons in plain words.
   */
  judge(record, asked) {
    const match = { record, name: record.n, score: 0, fits: false, ruledOut: "", agrees: [], doubts: [] };
    const span = Finder.nameSpan(record, asked.key);
    if (asked.state) {
      if (record.st === asked.state) {
        // A state alone says little when the paper is much older than the filings.
        match.score += asked.year && !record.b && span && asked.year < span.from - 8 ? 1 : 3;
        match.agrees.push(`The record says it was incorporated in ${Finder.STATES[asked.state]}, the same as the certificate.`);
      } else if (record.st && Finder.STATES[record.st]) {
        match.score -= 2;
        match.doubts.push(`The record's state of incorporation is ${Finder.STATES[record.st]}, not ${Finder.STATES[asked.state]}. A company can move, or this may be a different one.`);
      } else {
        match.doubts.push("The record has no state of incorporation to compare.");
      }
    }
    if (asked.year) {
      if (record.b && asked.year < record.b) {
        match.ruledOut = `The record says it started in ${record.b}, after the certificate's year.`;
      } else if ((record.d || record.dw) && asked.year > (record.d || record.dw) + 1) {
        match.ruledOut = `The record says it ended in ${record.d || record.dw}, before the certificate's year.`;
      } else if (record.b && !(span && span.from > 1997 && asked.year < span.from && record.b < span.from - 3)) {
        match.score += 2;
        match.yearFits = true;
        match.agrees.push(`It started in ${record.b}${record.d ? ` and ended in ${record.d}` : ""}, so ${asked.year} fits.`);
      } else if (span && asked.year >= span.from && asked.year <= span.to) {
        match.score += 2;
        match.yearFits = true;
        match.agrees.push(`SEC filings used this name in ${asked.year}.`);
      } else if (span && asked.year < span.from) {
        if (span.from > 1997) {
          match.score -= 3;
          match.newer = true;
          match.doubts.push(`This company first filed with the SEC under this name in ${span.from}. The company on an older paper may be a different one with the same name.`);
        } else {
          match.doubts.push(`SEC files online start in the mid 1990s. The first one under this name is from ${span.from}, and the certificate is older, so check that it is the same company.`);
        }
      } else if (span) {
        match.score -= 1;
        match.doubts.push(`SEC filings stopped using this name around ${span.to}, before the certificate's year.`);
      }
    } else {
      match.doubts.push("No year was given, so the time could not be checked.");
    }
    const own = [record.n, record.w, ...(record.a || []).map(([name]) => name), ...(record.o || [])];
    const borrowed = !own.some((name) => name && Finder.key(name) === asked.key);
    if (borrowed) {
      match.score -= 2;
      match.doubts.push(`Wikipedia sends this name to its article on ${record.w || record.n}. It can be an older name, or a company that one took over.`);
    }
    // Wikidata describes a business. Another name it lists can be a parent or a unit with its own shares,
    // such as Penn Central Company and Penn Central Transportation Company.
    const main = [record.n, record.w, record.p && record.p.replace(/\s*\([^)]*\)$/, ""), ...(record.a || []).map(([name]) => name)];
    const alias = !borrowed && !main.some((name) => name && Finder.key(name) === asked.key);
    if (alias) {
      match.score -= 1;
      match.doubts.push(`Wikidata lists this name as another name for ${record.w || record.n}. It can be the same company, or a parent or unit with its own shares.`);
    }
    // Western Union Corp and Western Union Co were two companies. Compare the legal ending too.
    const ending = Finder.ending(asked.name);
    const theirs = new Set(own.filter((name) => name && Finder.key(name) === asked.key).map(Finder.ending).filter(Boolean));
    const endingClash = Boolean(ending && theirs.size && !theirs.has(ending) && record.k);
    if (endingClash) {
      match.score -= 1;
      match.doubts.push(`Your paper says ${Finder.ENDING_WORDS[ending]}, the record says ${Finder.ENDING_WORDS[[...theirs][0]]}. Two companies can share a name and differ only there.`);
    }
    const stateClash = asked.state && record.st && Finder.STATES[record.st] && record.st !== asked.state;
    const old = span && asked.year && !record.b && asked.year < span.from;
    match.fits = !match.ruledOut && !stateClash && !borrowed && !alias && !endingClash && !match.newer
      && (match.yearFits === true || (asked.state === record.st && Boolean(asked.state) && !old && match.score >= 3));
    // A company of another state does not stop a match that fits. A younger company with the
    // same name does, unless SEC filings themselves back the match: the older company may
    // have changed its name when it gave this one up.
    match.unlikely = Boolean(stateClash || match.newer);
    return match;
  }

  /**
   * Work out the years SEC filings used the searched name.
   *
   * :param record: A company record.
   * :param key: The searched name's key.
   * :return: {from, to} in years, or null.
   */
  static nameSpan(record, key) {
    if (!record.f) {
      return null;
    }
    const first = Number(record.f.slice(0, 4));
    const last = Number(record.l.slice(0, 4));
    for (const [name, from, to] of record.a || []) {
      if (Finder.key(name) === key && Finder.key(record.n) !== key) {
        return { from: Math.min(first, Number(from.slice(0, 4)) || first), to: Number(to.slice(0, 4)) || last };
      }
    }
    let start = first;
    for (const [name, , to] of record.a || []) {
      if (Finder.key(name) !== key && to) {
        start = Math.max(start, Number(to.slice(0, 4)));
      }
    }
    return { from: start, to: last };
  }

  /**
   * Turn a judged match into the answer the page and the agent show.
   *
   * :param match: A match from judge().
   * :param status: "found" or "possible".
   * :param asked: The checked input.
   * :return: A promise of the company's story, each step with its source link.
   */
  async describe(match, status, asked) {
    const record = match.record;
    const story = {
      id: record.id,
      name: record.n,
      status: status === "found" ? "found" : "possible match",
      stateOfIncorporation: Finder.STATES[record.st] || null,
      hint: Finder.hint(record),
      agrees: match.agrees,
      doubts: match.doubts,
      steps: Finder.steps(record),
      later: [],
      links: Finder.links(record),
    };
    story.summary = Finder.summary(record);
    if (record.x) {
      story.fate = record.x;
      story.fateUrl = Finder.wikipedia(record.p);
    }
    if (record.s) {
      story.successorNote = record.s;
    }
    // Follow the company that took over, up to three hops, so the trail does not stop.
    const seen = new Set([record.id]);
    let next = Finder.heir(record);
    while (next && !seen.has(next.id) && story.later.length < 3) {
      seen.add(next.id);
      const heir = await this.record(next.id);
      if (!heir) {
        break;
      }
      story.later.push({
        kind: next.deal ? "deal" : next.loose ? "replaced" : "merged", name: heir.n, summary: Finder.summary(heir), steps: Finder.steps(heir).slice(-8), links: Finder.links(heir),
      });
      // The other name on takeover papers is one hop only: the deal may not have closed.
      // "Replaced by" is followed once: a second one is often a brand, not a company.
      next = next.deal ? null : Finder.heir(heir, next.loose);
    }
    return story;
  }

  /** One line that tells companies with the same name apart. */
  static hint(record) {
    const from = record.b || (record.f ? Number(record.f.slice(0, 4)) : null);
    const to = record.d || record.dw || (record.l && !(record.t || []).length ? Number(record.l.slice(0, 4)) : null);
    const years = !from ? "" : record.b ? `started ${from}${to ? `, records end ${to}` : ""}` : `SEC filings ${from} to ${to || "now"}`;
    return [Finder.STATES[record.st], years].filter(Boolean).join(", ");
  }

  /**
   * Give the record that took over: the only one named, or the first merger by date.
   * "Replaced by" often means the business and not the shares, so it is followed only
   * when it names one company.
   */
  static heir(record, mergedOnly = false) {
    const rows = (record.r || []).filter(([kind, , id]) => id && (kind === "merged" || (kind === "replaced" && !mergedOnly)));
    const merged = rows.filter(([kind, , , date]) => kind === "merged" && date).sort((a, b) => a[3].localeCompare(b[3]));
    const ids = new Set(rows.map(([, , id]) => id));
    if (ids.size === 1) {
      return { id: rows[0][2], loose: rows[0][0] === "replaced" };
    }
    if (merged.length) {
      return { id: merged[0][2], loose: false };
    }
    const deal = (record.m || []).filter(([, , , id]) => id);
    return !rows.length && (record.m || []).length === 1 && deal.length === 1 ? { id: deal[0][3], deal: true } : null;
  }

  /** The words for each kind of link between companies in Wikidata. */
  static RELATIONS = {
    merged: "Merged into",
    replaced: "Replaced by",
    followed: "Followed by",
    parent: "Listed as part of",
    owner: "Listed as owned by",
  };

  /**
   * List what the records say, oldest first. Every step has a source link.
   *
   * :param record: A company record.
   * :return: The steps, each with when, what and source.
   */
  static steps(record) {
    const steps = [];
    const wiki = record.q ? `https://www.wikidata.org/wiki/${record.q}` : "";
    const sec = record.k ? Finder.secPage(record.k) : "";
    if (record.b) {
      steps.push({ sort: `${record.b}`, when: `${record.b}`, what: `${record.w || record.n} started`, source: wiki, from: "Wikidata" });
    }
    const names = [...(record.a || [])].sort((x, y) => (x[2] || "9").localeCompare(y[2] || "9"));
    for (let i = 0; i < names.length; i += 1) {
      const [name, , to] = names[i];
      const after = i + 1 < names.length ? names[i + 1][0] : record.n;
      if (Finder.plain(name) !== Finder.plain(after)) {
        steps.push({
          sort: to || "", when: Finder.month(to), kind: "name", old: name, next: after,
          what: `Name on SEC filings changed from ${name} to ${after}`, source: sec, from: "SEC",
        });
      }
    }
    for (const [kind, name, , date] of record.r || []) {
      steps.push({
        sort: date || (kind === "parent" || kind === "owner" ? "9998" : record.d ? `${record.d}` : "9997"),
        when: date ? Finder.month(date) : "Date not in the record", kind,
        what: `${Finder.RELATIONS[kind]} ${name}`, source: wiki, from: "Wikidata",
      });
    }
    for (const [date, code, number] of record.e || []) {
      steps.push({
        sort: date, when: Finder.month(date), kind: "filing", what: Finder.EVENTS[code],
        source: Finder.filing(record.k, number), from: "SEC",
      });
    }
    for (const [name, date, number] of record.m || []) {
      steps.push({
        sort: date, when: Finder.month(date), kind: "deal", what: `Takeover papers at the SEC name it together with ${name}`,
        source: Finder.filing(record.k, number), from: "SEC",
      });
    }
    if (record.d) {
      steps.push({ sort: `${record.d}~`, when: `${record.d}`, what: `${record.w || record.n} ended`, source: wiki, from: "Wikidata" });
    }
    if (record.dw) {
      steps.push({ sort: `${record.dw}~`, when: `${record.dw}`, what: `${record.w || record.n} ended`, source: Finder.wikipedia(record.p), from: "Wikipedia" });
    }
    if (record.l) {
      steps.push({ sort: `${record.l}~`, when: Finder.month(record.l), what: "Most recent SEC filing in our copy", source: sec, from: "SEC" });
    }
    steps.sort((x, y) => x.sort.localeCompare(y.sort));
    return steps.map(({ sort, ...step }) => step);
  }

  /**
   * Say in one or two sentences where the trail ends. Only what the record holds.
   *
   * :param record: A company record.
   * :return: Plain text.
   */
  static summary(record) {
    const parts = [];
    const took = (record.r || []).filter(([kind]) => kind === "merged" || kind === "replaced");
    if (took.length) {
      for (const kind of ["merged", "replaced"]) {
        const rows = took.filter((row) => row[0] === kind).sort((a, b) => (a[3] || "9").localeCompare(b[3] || "9"));
        if (rows.length) {
          parts.push(`Wikidata lists it as ${Finder.RELATIONS[kind].toLowerCase()} ${Finder.stop(Finder.list(rows.map(([, name]) => name)))}`);
        }
      }
      if (took.some(([kind]) => kind === "replaced")) {
        parts.push("Replaced can mean the business only, and not the company that issued the shares.");
      }
    }
    const after = (record.r || []).filter(([kind]) => kind === "followed").map(([, name]) => name);
    if (after.length) {
      parts.push(`Wikidata lists what came after it: ${Finder.stop(Finder.list(after))}`);
    }
    if (record.m && record.m.length) {
      const last = record.m.map(([, date]) => date).sort().pop();
      parts.push(`SEC takeover papers from ${Finder.month(last)} name it together with ${Finder.stop(Finder.list(record.m.map(([name]) => name)))} Open them to see if that deal closed.`);
    }
    if (record.a && record.a.some(([name]) => Finder.plain(name) !== Finder.plain(record.n))) {
      parts.push(`The last name on its SEC filings is ${Finder.stop(record.n)}`);
    }
    if ((record.e || []).some(([, code]) => code === "BK")) {
      parts.push("It filed a bankruptcy or receivership notice with the SEC. That can be about the company or a unit of it.");
    }
    if (record.t && record.t.length) {
      parts.push(`The SEC lists a ticker symbol for it today: ${record.t.slice(0, 3).join(", ")}.`);
    } else if (record.l) {
      parts.push(`Its last SEC filing in our copy is from ${Finder.month(record.l)}.`);
    }
    if (record.d) {
      parts.push(`Wikidata says it ended in ${record.d}.`);
    }
    if (record.dw) {
      parts.push(`Wikipedia says it ended in ${record.dw}.`);
    }
    if (!parts.length && record.b) {
      parts.push(`Wikidata says it started in ${record.b}. The record does not say what happened later.`);
    }
    return parts.join(" ");
  }

  /** End a sentence with one full stop, also after "Inc." */
  static stop(text) {
    return text.endsWith(".") ? text : `${text}.`;
  }

  static list(names) {
    const unique = [...new Set(names)];
    return unique.length < 2 ? unique.join("") : `${unique.slice(0, -1).join(", ")} and ${unique[unique.length - 1]}`;
  }

  static links(record) {
    const links = [];
    if (record.k) {
      links.push({ label: "All its SEC filings", url: Finder.secPage(record.k) });
    }
    if (record.p) {
      links.push({ label: "Wikipedia article", url: Finder.wikipedia(record.p) });
    }
    if (record.q) {
      links.push({ label: "Wikidata record", url: `https://www.wikidata.org/wiki/${record.q}` });
    }
    return links;
  }

  static filing(cik, number) {
    return `https://www.sec.gov/Archives/edgar/data/${cik}/${number.replace(/-/g, "")}/${number}-index.htm`;
  }

  static wikipedia(title) {
    return `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
  }

  static secPage(cik) {
    return `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${String(cik).padStart(10, "0")}&owner=include&count=40`;
  }

  static plain(name) {
    return String(name).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
  }

  static month(date) {
    if (!date) {
      return "Date not in the record";
    }
    const [year, month] = date.split("-");
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return month && Number(month) ? `${names[Number(month) - 1]} ${year}` : year;
  }

  /**
   * Suggest names that are written almost the same. These are never a match.
   *
   * :param key: The searched key.
   * :param names: The name file the key belongs to.
   * :return: Up to six names, closest first.
   */
  async similar(key, names) {
    const words = new Set(key.split(" "));
    const near = [];
    for (const other of Object.keys(names)) {
      const theirs = other.split(" ");
      const shared = theirs.filter((word) => words.has(word)).length;
      const prefix = other.startsWith(`${key} `) || key.startsWith(`${other} `);
      const gap = Math.abs(other.length - key.length) <= 2 ? Finder.distance(key, other, 2) : 3;
      if (gap <= (key.length > 7 ? 2 : 1)) {
        near.push([gap, other]);
      } else if (prefix && shared >= 1 && other.length > 3) {
        near.push([3 + Math.abs(other.length - key.length) / 50, other]);
      } else if (shared >= 2 && shared >= words.size - 1) {
        near.push([5 - shared / 10, other]);
      }
    }
    near.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
    const out = [];
    const used = new Set();
    for (const [, other] of near.slice(0, 12)) {
      const record = await this.record(names[other][0]);
      if (record && !used.has(record.id) && out.length < 6) {
        used.add(record.id);
        const written = [record.n, record.w, ...(record.a || []).map(([name]) => name), ...(record.o || [])]
          .find((name) => name && Finder.key(name) === other);
        out.push({ name: written || record.n });
      }
    }
    return out;
  }

  /** Count the letter changes between two texts, giving up past a limit. */
  static distance(a, b, limit) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
      const next = [i];
      for (let j = 1; j <= b.length; j += 1) {
        next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      if (Math.min(...next) > limit) {
        return limit + 1;
      }
      row = next;
    }
    return row[b.length];
  }
}
