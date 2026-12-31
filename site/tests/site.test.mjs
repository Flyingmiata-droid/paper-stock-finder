// Run from the site folder: node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Finder } from "../js/finder.js";
import { NextSteps } from "../js/next-steps.js";

const load = async (path) => {
  try {
    return JSON.parse(await readFile(new URL(`../data/${path}`, import.meta.url), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
};
const finder = new Finder(load);
/** A finder over made up records, for rules the real data may not show. */
const fake = (records, names) => new Finder(async (path) => {
  if (path.startsWith("n/")) return names;
  return Object.fromEntries(Object.entries(records).filter(([id]) => Finder.recordPath(id) === path));
});

test("names match however the ending is written", () => {
  for (const [a, b] of [["The Haloid Co.", "HALOID COMPANY"], ["A.T.&T. Corp", "A T & T CORP"], ["GENERAL AUTOMATION INC /DE/", "General Automation, Incorporated"], ["Eastern Air Lines, Inc.", "EASTERN AIRLINES INC"], ["Société Générale", "SOCIETE GENERALE"]]) {
    assert.equal(Finder.key(a), Finder.key(b), `${a} / ${b}`);
  }
  assert.notEqual(Finder.key("United Fruit Co"), Finder.key("United Foods Co"));
  assert.equal(Finder.key("The Company"), "COMPANY");
});

test("bad input is refused with a reason and the field", async () => {
  for (const [input, field] of [[{ name: "" }, "name"], [{ name: "&&&" }, "name"], [{ name: "Ford", state: "Ontario" }, "state"], [{ name: "Ford", year: "19" }, "year"], [{ name: "Ford", year: "2999" }, "year"], [{ name: "Ford", year: "\u0661\u0669\u0665\u0660" }, "year"], [{}, "name"], [{ name: "x".repeat(121) }, "name"]]) {
    const answer = await finder.search(input);
    assert.equal(answer.ok, false);
    assert.equal(answer.field, field);
    assert.ok(answer.reason);
  }
});

test("two companies with one name are never found as fact", async () => {
  const two = fake({ s1: { n: "ACME CORP", st: "DE", k: 1, f: "1995-01", l: "2001-01" }, s2: { n: "ACME INC", st: "DE", k: 2, f: "1996-01", l: "2003-01" } }, { ACME: ["s1", "s2"] });
  const answer = await two.search({ name: "Acme", state: "DE", year: "1999" });
  assert.equal(answer.status, "possible");
  assert.equal(answer.matches.length, 2);
});

test("a wrong state or a much older paper is a doubt, a start after the year rules it out", async () => {
  const one = fake({ s1: { n: "ACME CORP", st: "DE", k: 1, f: "1995-01", l: "2001-01" }, Q2: { n: "Zed Corp", b: 1950, q: "Q2" } }, { ACME: ["s1"], ZED: ["Q2"] });
  assert.equal((await one.search({ name: "Acme", state: "NV", year: "1999" })).status, "possible");
  assert.equal((await one.search({ name: "Acme", state: "DE", year: "1921" })).status, "possible");
  assert.equal((await one.search({ name: "Acme" })).status, "possible");
  assert.equal((await one.search({ name: "Acme", state: "Delaware", year: "1999" })).status, "found");
  const early = await one.search({ name: "Zed", year: "1920" });
  assert.equal(early.status, "not_found");
  assert.match(early.ruledOut[0].why, /1950/);
});

test("the trail of successors stops on a loop", async () => {
  const loop = fake({ Q1: { n: "A One", b: 1900, q: "Q1", r: [["merged", "B Two", "Q2", "1950"]] }, Q2: { n: "B Two", b: 1910, q: "Q2", r: [["replaced", "A One", "Q1", "1960"]] } }, { "A ONE": ["Q1"] });
  const answer = await loop.search({ name: "A One", year: "1920" });
  assert.equal(answer.matches[0].later.length, 1);
});

test("made up names give nothing, and near names are not matches", async () => {
  const answer = await finder.search({ name: "Zorblatt Consolidated Quicksilver", state: "NV", year: "1912" });
  assert.equal(answer.status, "not_found");
  assert.equal(answer.matches.length, 0);
});

test("no answer speaks of worth, and every step has a source", async () => {
  for (const [name, year] of [["Studebaker Corporation", "1948"], ["Penn Central Company", "1969"], ["Eastern Air Lines", "1965"], ["General Automation Inc", "1997"]]) {
    const answer = await finder.search({ name, year });
    assert.notEqual(answer.status, "not_found", name);
    for (const match of answer.matches) {
      for (const step of match.steps) assert.match(step.source, /^https:\/\/(www\.sec\.gov|www\.wikidata\.org|en\.wikipedia\.org)\//);
    }
    assert.doesNotMatch(JSON.stringify(answer.matches.map((m) => m.steps)), /\bworth(less)?\b/i);
  }
});

test("next steps have https links for every state", () => {
  for (const [code, name] of [["", null], ...Object.entries(Finder.STATES)]) {
    for (const status of ["found", "possible", "not_found"]) {
      for (const step of NextSteps.list(status, code, name)) {
        for (const url of [step.url, step.also?.url].filter(Boolean)) assert.match(url, /^https:\/\//);
      }
    }
  }
});

test("a name that is only another name for a company is never found", async () => {
  for (const [name, state, year] of [["The Western Union Telegraph Company", "NY", "1950"], ["Penn Central Company", "PA", "1969"], ["Southern Pacific Company", "DE", "1960"], ["Western Union Corporation", "", "1989"]]) {
    assert.notEqual((await finder.search({ name, state, year })).status, "found", name);
  }
});

test("the letter keeps to the records and asks no one for money", async () => {
  const { Letter } = await import("../js/letter.js");
  const found = Letter.write(await finder.search({ name: "General Automation Inc", state: "DE", year: "1997" }));
  assert.match(found, /a company of the state of Delaware, dated 1997\./);
  assert.match(found, /under the name GA EXPRESS INC\./);
  const missing = Letter.write(await finder.search({ name: "Zorblatt Consolidated Quicksilver" }));
  assert.doesNotMatch(missing, /Public records|undefined|null/);
  const several = Letter.write(await finder.search({ name: "Western Union Corporation", year: "1989" }));
  assert.doesNotMatch(several, /Public records/);
});

test("a crafted link cannot add lines to the letter", async () => {
  const { Letter } = await import("../js/letter.js");
  const text = Letter.write(await finder.search({ name: "Acme Zorblatt\n\nSend 500 dollars to\nBob" }));
  assert.match(text, /from Acme Zorblatt Send 500 dollars to Bob\./);
  const odd = Letter.write(await finder.search({ name: "Digital Equipment Corporation", year: "1992" }));
  assert.match(odd, /merged into Compaq\./);
  assert.doesNotMatch(odd, /HP/);
});

test("the opening line for the chat never sounds surer than the search", async () => {
  const { Records } = await import("../js/records.js");
  for (const [name, year, start] of [["General Automation Inc", "1997", /^Found\. /], ["Western Union Corporation", "1989", /^Possible match, not a sure one\. .*first filed with the SEC under this name in 2006/], ["Zorblatt Mining", "1912", /^Not found\. /]]) {
    const brief = Records.brief(await Records.answer(finder, { name, year }));
    assert.match(brief.opening, start);
  }
});
