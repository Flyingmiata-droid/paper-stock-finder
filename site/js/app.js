import { Finder } from "./finder.js";
import { Letter } from "./letter.js";
import { Records } from "./records.js";

/**
 * The page: one form, one result. The assistant calls the same trace() the button does.
 */
export class App {
  constructor() {
    this.finder = new Finder(Records.load);
    this.form = document.querySelector("#search");
    this.result = document.querySelector("#result");
    this.error = document.querySelector("#error");
    this.last = null;
    this.version = 0;
    this.turn = 0;
  }

  /** Fill the state list, wire the buttons and say what the records cover. */
  start() {
    const state = document.querySelector("#state");
    for (const [code, name] of Object.entries(Finder.STATES)) {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = name;
      state.append(option);
    }
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.submit();
    });
    for (const button of document.querySelectorAll(".tries button")) {
      button.addEventListener("click", () => this.submit(button.dataset));
    }
    this.showCoverage();
    window.addEventListener("hashchange", () => this.openAddress());
    this.openAddress();
  }

  async showCoverage() {
    const about = await Records.load("about.json").catch(() => null);
    if (about) {
      document.querySelector("#coverage").textContent = `Right now it holds ${about.names.toLocaleString("en-US")} names for ${about.companies.toLocaleString("en-US")} companies.`;
    }
  }

  /** The button's road: read the form, search, then move to the answer. */
  async submit(preset) {
    const input = preset
      ? { name: preset.name, state: preset.state || "", year: preset.year || "" }
      : { name: document.querySelector("#name").value, state: document.querySelector("#state").value, year: document.querySelector("#year").value };
    const answer = await this.trace(input);
    if (answer.ok) {
      this.result.focus({ preventScroll: true });
      this.result.scrollIntoView({ block: "start" });
    } else if (answer.field) {
      document.querySelector(`#${answer.field}`).focus();
    }
  }

  /**
   * Search and show the answer on the page. Never moves focus.
   *
   * :param input: An object with name, state and year.
   * :return: A promise of the finder's answer with next steps.
   */
  async trace(input) {
    const checked = Finder.check(input);
    this.error.textContent = checked.ok ? "" : checked.reason;
    for (const field of ["name", "state", "year"]) {
      document.querySelector(`#${field}`).removeAttribute("aria-invalid");
    }
    if (!checked.ok) {
      document.querySelector(`#${checked.field}`).setAttribute("aria-invalid", "true");
      return checked;
    }
    document.querySelector("#name").value = checked.name;
    document.querySelector("#state").value = checked.state;
    document.querySelector("#year").value = checked.year || "";
    // A slow first search must not overwrite a newer one.
    this.turn += 1;
    const turn = this.turn;
    let answer;
    try {
      answer = await this.lookUp(input);
    } catch (error) {
      console.error("Search failed", error);
      answer = { ok: false, reason: "The records did not load. Check your connection and try again." };
      if (turn === this.turn) {
        this.error.textContent = answer.reason;
      }
      return answer;
    }
    if (turn === this.turn) {
      this.last = answer;
      this.version += 1;
      this.render(answer);
    }
    return answer;
  }

  /** Search without changing the page. */
  async lookUp(input) {
    return Records.answer(this.finder, input);
  }

  /** What is on the page now, for the assistant. */
  getState() {
    return { version: this.version, showing: this.last ? { asked: this.last.asked, status: this.last.status, names: this.last.matches.map((match) => match.name) } : null };
  }

  render(answer) {
    const { asked } = answer;
    const box = this.result;
    box.hidden = false;
    box.replaceChildren();
    const words = { found: "Found", possible: "Possible match", not_found: "Not found" }[answer.status];
    const head = App.make("div", "verdict");
    head.append(App.make("p", `stamp ${answer.status}`, words));
    const title = App.make("h2", "", App.title(answer));
    const detail = [Finder.STATES[asked.state], asked.year].filter(Boolean).join(", ");
    head.append(title, App.make("p", "asked", `You asked about ${asked.name}${detail ? ` (${detail})` : ""}.`));
    box.append(head);
    if (answer.status === "not_found") {
      box.append(App.make("p", "plain", answer.ruledOut.length
        ? "A company with this name is in the records, but the dates rule it out. See below."
        : "This name is not in the records we hold. That is common for companies that closed before the 1990s, and it says nothing about whether the shares count."));
    }
    if (answer.status === "possible" && answer.matches.length > 1) {
      box.append(App.make("p", "plain", `${answer.matches.length + answer.moreMatches} records use this name. Two of them can be about the same company. Compare each one with your certificate.`));
    }
    answer.matches.forEach((match, index) => {
      const card = this.story(match, answer.matches.length > 1);
      card.open = index === 0;
      box.append(card);
    });
    const unfit = [...answer.alsoNamed, ...answer.ruledOut];
    if (unfit.length) {
      const block = App.make("div", "ruled");
      block.append(App.make("h3", "", "Same name, does not fit your paper"));
      for (const item of unfit) {
        block.append(App.make("p", "", `${Finder.stop(item.name)} ${item.why}`));
      }
      box.append(block);
    }
    if (answer.similar.length) {
      const near = App.make("div", "similar");
      near.append(App.make("h3", "", "Names written almost the same"), App.make("p", "", "These are different names. Pick one only if it is what the paper says."));
      const list = App.make("ul");
      for (const item of answer.similar) {
        const button = App.make("button", "", item.name);
        button.type = "button";
        button.addEventListener("click", () => this.submit({ name: item.name, state: asked.state || "", year: asked.year || "" }));
        const row = App.make("li");
        row.append(button);
        list.append(row);
      }
      near.append(list);
      box.append(near);
    }
    box.append(this.next(answer));
  }

  static title(answer) {
    if (answer.status === "found") {
      const [match] = answer.matches;
      const after = match.later.filter((later) => later.kind !== "deal");
      const end = after.length ? after[after.length - 1].name : match.name;
      return end === match.name ? match.name : `${match.name}, and then ${end}`;
    }
    return answer.status === "possible" ? "It may be this company" : "No company we can point to";
  }

  story(match, folded) {
    const card = App.make(folded ? "details" : "article", "story");
    if (folded) {
      const line = App.make("summary", "", match.name);
      line.append(App.make("span", "hint", match.hint));
      card.append(line);
    } else {
      card.append(App.make("h3", "", match.name));
    }
    card.append(this.names(match));
    if (match.summary) {
      card.append(App.make("p", "plain", match.summary));
    }
    if (match.fate) {
      card.append(App.source("p", "plain", `Wikipedia's note on how it ended: ${Finder.stop(match.fate)}`, match.fateUrl, "Wikipedia"));
    }
    if (match.successorNote) {
      card.append(App.source("p", "plain", `Wikipedia lists what came after it: ${Finder.stop(match.successorNote)}`, match.links.find((link) => link.label === "Wikipedia article")?.url, "Wikipedia"));
    }
    const why = App.make("ul", "why");
    for (const text of match.agrees) {
      why.append(App.make("li", "yes", text));
    }
    for (const text of match.doubts) {
      why.append(App.make("li", "check", text));
    }
    if (why.children.length) {
      card.append(why);
    }
    card.append(App.steps(match.steps, "In order"));
    for (const later of match.later) {
      const box = App.make("div", "later");
      box.append(App.make("h4", "", later.kind === "deal" ? `The other company on the takeover papers: ${later.name}` : `Then ${later.name}`), App.make("p", "plain", later.summary), App.steps(later.steps, ""), App.linkRow(later.links));
      card.append(box);
    }
    card.append(App.make("p", "caution", "A business can be sold while the company that issued the shares lives on. Before you act, ask the transfer agent which company stands behind this paper."));
    card.append(App.linkRow(match.links));
    return card;
  }

  /** The names in a row, like cancelled stubs. The last one is the name still in use. */
  names(match) {
    const chain = [];
    for (const step of match.steps) {
      if (step.kind === "name") {
        if (chain[chain.length - 1] !== step.old) {
          chain.push(step.old);
        }
        chain.push(step.next);
      }
    }
    const last = match.later.filter((later) => later.kind !== "deal").map((later) => later.name);
    const all = [...(chain.length ? chain : last.length ? [match.name] : []), ...last];
    const list = App.make("ol", "stubs");
    if (all.length < 2) {
      list.hidden = true;
      return list;
    }
    list.setAttribute("aria-label", "Names, oldest first");
    all.forEach((name, index) => list.append(App.make("li", index < all.length - 1 ? "old" : "last", name)));
    return list;
  }

  next(answer) {
    const steps = answer.nextSteps;
    const box = App.make("div", "next");
    box.append(App.make("h3", "", "What to do next"));
    const list = App.make("ol");
    for (const step of steps) {
      const item = App.make("li");
      item.append(App.make("strong", "", step.do), App.make("p", "", step.why));
      const links = [step.url ? { url: step.url, label: step.label } : null, step.also].filter(Boolean);
      if (links.length) {
        item.append(App.linkRow(links));
      }
      list.append(item);
    }
    const print = App.make("button", "print", "Print this for the family");
    print.type = "button";
    print.addEventListener("click", () => window.print());
    const copy = App.make("button", "print quiet", "Copy a link to this result");
    copy.type = "button";
    copy.addEventListener("click", () => App.copy(copy, App.address(answer.asked)));
    const row = App.make("p", "buttons");
    row.append(print, copy);
    box.append(list, this.letter(answer), row);
    return box;
  }

  /** A letter to the transfer agent, ready to copy. */
  letter(answer) {
    const box = App.make("details", "letter");
    box.append(App.make("summary", "", "A letter you can send"));
    const text = App.make("pre", "", Letter.write(answer));
    text.tabIndex = 0;
    const copy = App.make("button", "print quiet", "Copy the letter");
    copy.type = "button";
    copy.addEventListener("click", () => App.copy(copy, text.textContent));
    box.append(App.make("p", "", "Fill in the parts in brackets. Send a copy of the certificate, never the paper itself, until you know who you are dealing with."), text, copy);
    return box;
  }

  static async copy(button, text) {
    const before = button.textContent;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Could not copy. Select the text instead";
    }
    setTimeout(() => {
      button.textContent = before;
    }, 2500);
  }

  /** The address of a result. The part after # stays in the browser and is never sent. */
  static address(asked) {
    const parts = new URLSearchParams({ company: asked.name });
    if (asked.state) {
      parts.set("state", asked.state);
    }
    if (asked.year) {
      parts.set("year", String(asked.year));
    }
    return `${location.origin}${location.pathname}#${parts}`;
  }

  /** Open a result from its address. */
  openAddress() {
    const parts = new URLSearchParams(location.hash.slice(1));
    if (parts.get("company")) {
      this.submit({ name: parts.get("company"), state: parts.get("state") || "", year: parts.get("year") || "" });
    }
  }

  static steps(steps, label) {
    const list = App.make("ol", "steps");
    if (label) {
      list.setAttribute("aria-label", label);
    }
    for (const step of steps) {
      const row = App.make("li");
      row.append(App.make("span", "when", step.when));
      row.append(App.source("span", "what", step.what, step.source, step.from));
      list.append(row);
    }
    return list;
  }

  static source(tag, name, text, url, label) {
    const element = App.make(tag, name, `${text} `);
    if (url) {
      element.append(App.link(url, label));
    }
    return element;
  }

  static linkRow(links) {
    const row = App.make("p", "links");
    for (const item of links) {
      row.append(App.link(item.url, item.label), " ");
    }
    return row;
  }

  static link(url, label) {
    const link = App.make("a", "", label);
    link.href = url;
    link.rel = "noopener";
    link.target = "_blank";
    return link;
  }

  static make(tag, name, text) {
    const element = document.createElement(tag);
    if (name) {
      element.className = name;
    }
    if (text) {
      element.textContent = text;
    }
    return element;
  }
}

App.page = new App();
App.page.start();
