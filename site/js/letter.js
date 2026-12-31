import { Finder } from "./finder.js";

/** Writes the letter a family can send next. Only facts from the answer go in it. */
export class Letter {
  /** One line, without the SEC's own state marks, such as "/OR/". */
  static clean(name) {
    return String(name).replace(/\s+/g, " ").replace(/\s*[/\\][A-Z]{2,3}[/\\]?\s*$/, "").trim();
  }

  /**
   * :param answer: An answer from Finder.search().
   * :return: The letter as plain text, with blanks the family fills in.
   */
  static write(answer) {
    const { status, matches } = answer;
    const asked = { ...answer.asked, name: Letter.clean(answer.asked.name) };
    const state = Finder.STATES[asked.state];
    const what = `${asked.name}${state ? `, a company of the state of ${state}` : ""}${asked.year ? `, dated ${asked.year}` : ""}`;
    const lines = [
      "[Date]",
      "",
      "To: [the transfer agent named on the certificate, or the company's shareholder office]",
      "",
      "Hello,",
      "",
      `I have an old stock certificate from ${Finder.stop(what)}`,
    ];
    const match = matches[0] && { ...matches[0], name: Letter.clean(matches[0].name) };
    if (status === "found" && Finder.plain(match.name) !== Finder.plain(asked.name)) {
      lines.push(`Public records list this company under the name ${Finder.stop(match.name)}`);
    } else if (status === "possible" && matches.length === 1 && Finder.plain(match.name) !== Finder.plain(asked.name)) {
      lines.push(`It may be the company that public records list as ${match.name}. I am not sure of that.`);
    }
    if (status === "found") {
      const next = match.later.filter((later) => later.kind === "merged").map((later) => Letter.clean(later.name));
      if (next.length) {
        lines.push(`Wikidata says it was merged into ${Finder.stop(next[0])}`);
      }
    }
    lines.push(
      "",
      "Could you tell me:",
      "",
      "1. Do you keep the shareholder records for this company? If not, do you know who does?",
      "2. Were the shares on certificates like this one exchanged or cancelled, or do they still count?",
      "3. If they still count, what papers do you need from us?",
      "",
      "I can send a copy of the certificate if you ask for it.",
      "",
      "Thank you,",
      "[Your name]",
      "[Your address and phone]",
    );
    return lines.join("\n");
  }
}
