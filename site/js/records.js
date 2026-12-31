import { Finder } from "./finder.js";
import { NextSteps } from "./next-steps.js";

/** Reads the data files next to the page, and adds next steps to an answer. */
export class Records {
  static BASE = new URL("../data/", import.meta.url).href;

  static LIMITS = [
    "It never says what a certificate is worth and gives no advice to buy, sell or hold.",
    "It looks up companies, never owners, heirs or other people, and never recovers money for anyone.",
    "SEC records online start in the 1990s. Older companies come from Wikidata and Wikipedia, which can be wrong or have gaps.",
    "Not found does not mean worthless.",
  ];

  static async load(path) {
    const response = await fetch(Records.BASE + path);
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`Records file answered ${response.status}`);
    }
    return response.json();
  }

  /**
   * Search and attach the next steps. The page, the assistant and the bridge use this.
   *
   * :param finder: A Finder.
   * :param input: An object with name, state and year.
   * :return: A promise of the answer.
   */
  static async answer(finder, input) {
    const answer = await finder.search(input);
    if (answer.ok) {
      answer.nextSteps = NextSteps.list(answer.status, answer.asked.state, Finder.STATES[answer.asked.state] || null);
    }
    return answer;
  }

  /**
   * Make an answer short enough for an AI model, with nothing added.
   *
   * :param answer: An answer from answer().
   * :return: The same facts with fewer steps.
   */
  static brief(answer) {
    if (!answer.ok) {
      return answer;
    }
    const cut = (steps) => (steps.length > 14 ? [...steps.slice(0, 9), ...steps.slice(-5)] : steps)
      .map(({ when, what, source, from }) => ({ when, what, source, from }));
    return {
      opening: Records.opening(answer),
      ...answer,
      nextSteps: answer.nextSteps.slice(0, 2),
      meaning: {
        found: "One company fits the name and the state or year.",
        possible: "A company used this name, but something does not match or could not be checked. Say possible match and name the doubt.",
        not_found: "No company with this name fits. Names under similar are different names, not matches.",
      }[answer.status],
      matches: answer.matches.slice(0, 4).map((match) => ({
        ...match, steps: cut(match.steps), later: match.later.map((later) => ({ ...later, steps: cut(later.steps).slice(-5) })),
      })),
      caution: "The business can be sold while the company that issued the shares lives on. The transfer agent decides which company stands behind the paper.",
      limits: Records.LIMITS,
    };
  }

  /**
   * The first words of any spoken answer, so an AI model can't make it sound surer.
   *
   * :param answer: An answer from answer().
   * :return: One to three plain sentences.
   */
  static opening(answer) {
    const { asked, status, matches, moreMatches } = answer;
    if (status === "found") {
      return `Found. One company in the records fits ${Finder.stop(asked.name)}`;
    }
    if (status === "not_found") {
      return `Not found. ${asked.name} is not in the records this site holds. That does not mean the shares are worthless.`;
    }
    const count = matches.length + moreMatches;
    const doubt = matches.flatMap((match) => match.doubts.map((text) => ({ text, name: match.name })))
      .find((row) => row.text.startsWith("This company first filed")) || (matches[0].doubts[0] ? { text: matches[0].doubts[0], name: matches[0].name } : null);
    return `Possible match, not a sure one. ${count > 1 ? `${count} records use the name ${Finder.stop(asked.name)}` : `One record uses the name ${Finder.stop(asked.name)}`}${doubt ? ` About ${doubt.name}: ${doubt.text}` : ""}`;
  }

  /**
   * The answer as a short text for this page's own assistant. Small, so the free model
   * stays quick, and written out, so it has nothing to fill in.
   *
   * :param answer: An answer from answer().
   * :return: {status, opening, story, caution, next} or the refusal.
   */
  static spoken(answer) {
    if (!answer.ok) {
      return answer;
    }
    const link = (step) => `${step.when}: ${step.what} [${step.from}](${step.source})`;
    const tell = (match) => {
      const steps = match.steps.filter((step) => !step.what.startsWith("Most recent SEC filing"));
      const kept = steps.length > 7 ? [...steps.slice(0, 4), ...steps.slice(-3)] : steps;
      const later = match.later.map((one) => `${one.kind === "deal" ? "The other company on the takeover papers" : "After it"}: ${one.name}. ${one.summary}`);
      const unsure = answer.status === "possible" ? `May or may not be the company on the paper. ${match.doubts[0] || ""}`.trim() : "";
      return [match.name, unsure, ...kept.map(link), ...(kept.length ? [] : [match.summary]), match.fate ? `Wikipedia's note on how it ended: ${match.fate}` : "", ...later].filter(Boolean).join("\n");
    };
    const [first, second] = answer.nextSteps;
    const step = answer.status === "found" ? first : second;
    return {
      status: { found: "found", possible: "possible match", not_found: "not found" }[answer.status],
      opening: Records.opening(answer),
      story: answer.matches.slice(0, 2).map(tell),
      ...(answer.similar.length ? { otherNamesToCheckForSpelling: answer.similar.slice(0, 3).map((one) => one.name) } : {}),
      caution: "A business can be sold while the company that issued the shares lives on, so ask the transfer agent which company stands behind the paper.",
      next: `${step.do}. [${step.label}](${step.url})`,
    };
  }

  static async about() {
    const about = await Records.load("about.json");
    return { coverage: about, limits: Records.LIMITS, sources: ["SEC EDGAR", "Wikidata", "Wikipedia through DBpedia"], cost: "Free. No sign up and no key. The chat has a daily limit.", partner: { name: "Counterparty Check", link: "https://foxapis.com/agentic/", gives: "What public records are on file today under a business name. Another person runs it." } };
  }
}
