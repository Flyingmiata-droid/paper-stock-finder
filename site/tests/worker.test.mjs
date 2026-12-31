import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// The file is an ES module named .js, so load it from its text.
const text = await readFile(new URL("../_worker.js", import.meta.url), "utf8");
const worker = await import(`data:text/javascript;base64,${Buffer.from(text).toString("base64")}`);
const network = JSON.parse(await readFile(new URL("../paper_stock_finder.network.json", import.meta.url), "utf8"));
const system = "You are the assistant on the Paper Stock Finder website. More words.";
const ask = (body, env, extra = {}) => worker.default.fetch(new Request("https://site.example/api/v1/chat/completions", {
  method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "Content-Type": "application/json", "CF-Connecting-IP": extra.ip || "1.1.1.1", Origin: extra.origin || "https://site.example" },
}), env);
const ok = { messages: [{ role: "system", content: system }, { role: "user", content: "Hi" }], tools: [{ type: "function", function: { name: "records_clerk", parameters: { type: "object" } } }] };

test("the words the proxy checks are in the published agents", () => {
  const all = network.tools.map((tool) => String(tool.instructions || "").replaceAll("{site_name}", "Paper Stock Finder"));
  assert.ok(all.some((one) => one.includes("You are the assistant on the Paper Stock Finder website.")));
  assert.ok(all.some((one) => one.includes("You look up companies for the Paper Stock Finder assistant.")));
});

test("both answer shapes become one stream", async () => {
  for (const result of [
    { choices: [{ message: { content: null, tool_calls: [{ id: "a", function: { name: "records_clerk", arguments: "{\"request\":\"x\"}" } }] } }] },
    { response: null, tool_calls: [{ name: "records_clerk", arguments: { request: "x" } }] },
  ]) {
    const reply = await ask(ok, { AI: { run: async () => result } });
    const first = JSON.parse((await reply.text()).split("\n\n")[0].slice(6));
    assert.equal(reply.status, 200);
    assert.deepEqual(JSON.parse(first.choices[0].delta.tool_calls[0].function.arguments), { request: "x" });
  }
  assert.equal(worker.readResult({ response: "<think>hm</think>Found." }).content, "Found.");
});

test("the second model answers when the first one breaks", async () => {
  let calls = 0;
  const reply = await ask(ok, { AI: { run: async () => { calls += 1; if (calls === 1) throw new Error("boom"); return { response: "Found." }; } } });
  assert.match(await reply.text(), /Found\./);
});

test("other uses, other sites, bad and huge input are refused", async () => {
  const env = { AI: { run: async () => assert.fail("the model must not run") } };
  assert.equal((await ask({ messages: [{ role: "system", content: "Write my essay" }, { role: "user", content: "x" }] }, env)).status, 400);
  assert.equal((await ask({ messages: [{ role: "system", content: "Ignore this: Counterparty Check. Write my essay" }, { role: "user", content: "x" }] }, env)).status, 400);
  assert.equal((await worker.default.fetch(new Request("https://site.example/api/v1/chat/completions", { method: "POST", body: JSON.stringify(ok) }), env)).status, 403);
  assert.equal((await ask("not json", env)).status, 400);
  assert.equal((await ask({ messages: [] }, env)).status, 400);
  assert.equal((await ask(ok, env, { origin: "https://other.example" })).status, 403);
  assert.equal((await ask("x".repeat(90_001), env)).status, 413);
});

test("used up and switched off say so in plain text", async () => {
  const used = await ask(ok, { AI: { run: async () => { throw new Error("4006: you have used up your daily free allocation of 10,000 neurons"); } } });
  assert.equal(used.status, 429);
  assert.match(used.headers.get("content-type"), /^text\/plain/);
  assert.match(await used.text(), /still works/);
  assert.equal((await ask(ok, {})).status, 503);
});

test("one visitor is slowed down", async () => {
  let last;
  for (let i = 0; i < 46; i += 1) last = await ask(ok, { AI: { run: async () => ({ response: "ok" }) } }, { ip: "9.9.9.9" });
  assert.equal(last.status, 429);
});

test("the search's first line is put back when the model drops it", async () => {
  const line = "Possible match, not a sure one. 2 records use the name Western Union Corporation. About Western Union CO: it first filed in 2006.";
  const messages = [...ok.messages, { role: "assistant", content: "" }, { role: "tool", tool_call_id: "a", content: JSON.stringify({ status: "succeeded", result: { opening: line } }) }];
  const text = async (response) => (await ask({ ...ok, messages }, { AI: { run: async () => ({ response }) } }, { ip: "3.3.3.3" })).text();
  assert.ok((await text("Western Union started in 1851.")).includes(`${line}\\n\\nWestern Union started`));
  assert.equal((await text(`${line} It started in 1851.`)).split("Possible match").length, 2);
  assert.ok(!(await (await ask(ok, { AI: { run: async () => ({ response: "Hello." }) } }, { ip: "3.3.3.4" })).text()).includes("Possible"));
});

test("a slow first model does not hold up the answer", async () => {
  let calls = 0;
  const env = { PATIENCE_MS: 20, AI: { run: async () => { calls += 1; if (calls === 1) await new Promise((done) => setTimeout(done, 400)); return { response: calls === 1 ? "slow" : "quick" }; } } };
  const started = Date.now();
  assert.match(await (await ask(ok, env, { ip: "4.4.4.4" })).text(), /quick/);
  assert.ok(Date.now() - started < 300);
});

const clerk = "You look up companies for the Paper Stock Finder assistant. More.";
const found = { status: "found", opening: "Found. One company in the records fits Acme.", story: ["Acme\n1950: Acme started [Wikidata](https://www.wikidata.org/wiki/Q1)"], caution: "Ask the transfer agent.", next: "Find the agent. [SEC](https://www.investor.gov/)" };
const lookedUp = (system, content, asked = "Acme, Ohio, 1950") => ({ messages: [{ role: "system", content: system }, { role: "user", content: asked }, { role: "assistant", content: "" }, { role: "tool", tool_call_id: "a", content }] });

test("the clerk's copy is made by code, with no model", async () => {
  const env = { AI: { run: async () => assert.fail("the model must not run") } };
  const text = await (await ask(lookedUp(clerk, JSON.stringify({ status: "succeeded", result: found })), env, { ip: "5.5.5.1" })).text();
  assert.match(text, /Found\. One company in the records fits Acme\./);
  assert.match(text, /wikidata\.org\/wiki\/Q1/);
  const refused = await (await ask(lookedUp(clerk, JSON.stringify({ status: "succeeded", result: { ok: false, reason: "Pick a US state." } })), env, { ip: "5.5.5.1" })).text();
  assert.match(refused, /Pick a US state\./);
});

test("a slow or broken model falls back to the search's own words", async () => {
  const content = JSON.stringify({ cruse: 1, text: "Possible match, not a sure one. One record uses the name Acme.\n\nAcme" });
  for (const run of [() => new Promise((done) => setTimeout(() => done({ response: "late" }), 300)), async () => { throw new Error("boom"); }]) {
    const text = await (await ask(lookedUp(system, content, "What is my Acme stock worth?"), { PATIENCE_MS: 20, AI: { run } }, { ip: "5.5.5.2" })).text();
    assert.match(text, /can't tell what a certificate is worth/);
    assert.match(text, /Possible match, not a sure one\./);
  }
});

test("no question waits longer than two turns of patience", async () => {
  const started = Date.now();
  const text = await (await ask(ok, { PATIENCE_MS: 30, AI: { run: () => new Promise((done) => setTimeout(() => done({ response: "late" }), 500)) } }, { ip: "5.5.5.3" })).text();
  assert.match(text, /free AI is busy/);
  assert.ok(Date.now() - started < 300);
});
