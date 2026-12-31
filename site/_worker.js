// The free chat. The page's agents call this address with no key, and it runs an open
// model on Cloudflare Workers AI. On the free plan Cloudflare stops at a daily limit and
// charges nothing, so the limit is the spending cap. Only /api/ comes here (_routes.json).
// Everything else on this site is static files.

const MODELS = ["@cf/zai-org/glm-4.7-flash", "@cf/qwen/qwen3-30b-a3b-fp8"];
const PATH = "/api/v1/chat/completions";
const MAX_BODY = 90_000;
const MAX_TOKENS = 1100;
const WINDOW_MS = 10 * 60 * 1000;
const CALLS_PER_WINDOW = 45;
// The first words of the agents this site runs. Other prompts are refused, so this
// address is no use as a free model for something else.
const OUR_AGENTS = [
  "You are the assistant on the Paper Stock Finder website.",
  "You look up companies for the Paper Stock Finder assistant.",
  // The partner site's agents, which run here after the visitor agrees.
  "You are the desk of the Counterparty Check website.",
  "You read records for the Counterparty Check desk.",
  "You check a draft for the Counterparty Check desk.",
];
const USED_UP = "Today's free chat is used up. The search at the top of the page still works. To keep chatting now, add your own key in the AI model settings.";

/** The first model gets this long, then the second one is asked too and the first answer wins. */
const PATIENCE_MS = 7000;

const BUSY = "The free AI is busy right now. Type the company, state and year in the form at the top of the page. It uses the same records and answers at once.";

/** Calls per visitor in this running copy. It is a brake, not a lock. */
const seen = new Map();

function headers(request, type) {
  const own = new URL(request.url).origin;
  return {
    "Content-Type": type,
    "Access-Control-Allow-Origin": own,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
}

function say(request, status, text) {
  return new Response(text, { status, headers: headers(request, "text/plain; charset=utf-8") });
}

function tooMany(request) {
  const who = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  for (const [key, row] of seen) {
    if (now - row.start > WINDOW_MS) {
      seen.delete(key);
    }
  }
  const row = seen.get(who);
  if (!row || now - row.start > WINDOW_MS) {
    seen.set(who, { start: now, calls: 1 });
    return false;
  }
  row.calls += 1;
  return row.calls > CALLS_PER_WINDOW;
}

/**
 * Check the request. Returns a reason to refuse it, or "".
 */
export function refuse(body) {
  if (!body || !Array.isArray(body.messages) || !body.messages.length || body.messages.length > 80) {
    return "The chat sent something this site can't read.";
  }
  const system = body.messages[0]?.role === "system" ? String(body.messages[0].content || "") : "";
  return OUR_AGENTS.some((start) => system.trimStart().startsWith(start)) ? "" : "This address only runs the assistant on this page.";
}

/**
 * Give one shape to the two shapes Workers AI models answer in.
 *
 * :param result: What env.AI.run returned.
 * :return: {content, toolCalls} in the OpenAI form.
 */
export function readResult(result) {
  const message = result?.choices?.[0]?.message;
  const raw = message ? message.tool_calls : result?.tool_calls;
  const toolCalls = (raw || []).map((call, index) => {
    const fn = call.function || call;
    const args = typeof fn.arguments === "string" ? fn.arguments : JSON.stringify(fn.arguments || {});
    return { index, id: call.id || `call_${index}_${Math.random().toString(36).slice(2, 9)}`, type: "function", function: { name: fn.name, arguments: args || "{}" } };
  }).filter((call) => call.function.name);
  const text = message ? message.content : result?.response;
  // Some models print their thinking first. It is not part of the answer.
  const content = String(text || "").replace(/<think>[\s\S]*?<\/think>/g, "").replace(/^[\s\S]*<\/think>/, "")
    .replace(/[ \t]*[\u2014\u2013][ \t]*/g, ", ").trim();
  return { content, toolCalls };
}

const OPENINGS = /(?:Found\. One company in the records|Possible match, not a sure one\.|Not found\.)[^\n"\\]*/;

/**
 * Put the search's own first line back when the model dropped or changed it, so a possible
 * match can never be told as a sure one.
 *
 * :param content: The model's text.
 * :param messages: The chat so far.
 * :return: The text, starting with the line the search wrote.
 */
export function keepOpening(content, messages) {
  const since = messages.slice(messages.findLastIndex((one) => one.role === "user") + 1);
  const lines = since.filter((one) => one.role === "tool")
    .map((one) => String(one.content || "").match(OPENINGS)?.[0].trim()).filter(Boolean);
  const line = lines[lines.length - 1];
  if (!line || !content || content.replace(/\s+/g, " ").startsWith(line)) {
    return content;
  }
  return `${line}\n\n${content.replace(OPENINGS, "").trim()}`;
}

const CLERK = "You look up companies for the Paper Stock Finder assistant.";
const GUIDE = "You are the assistant on the Paper Stock Finder website.";

/**
 * Read the search's answer out of the last tool message, as plain text.
 *
 * :param messages: The chat so far.
 * :return: The text the search wrote, or "" when the last message holds none.
 */
export function report(messages) {
  const last = messages[messages.length - 1];
  if (last?.role !== "tool") {
    return "";
  }
  let data;
  try {
    data = JSON.parse(String(last.content || ""));
  } catch {
    return "";
  }
  const result = data?.result;
  if (result?.ok === false && typeof result.reason === "string") {
    return result.reason;
  }
  if (typeof result?.opening === "string" && Array.isArray(result.story)) {
    const names = result.otherNamesToCheckForSpelling;
    return [result.opening, ...result.story, names?.length ? `Other names, only to check the spelling: ${names.join(", ")}.` : "", result.caution, result.next]
      .filter(Boolean).join("\n\n");
  }
  return typeof data?.text === "string" && OPENINGS.test(data.text) ? data.text.trim() : "";
}

/**
 * What code can answer by itself, with no AI model.
 *
 * The clerk only copies the search's answer, so code does that at once. The guide's last
 * step has a plain answer ready for when the free model is slow.
 *
 * :param messages: The chat so far.
 * :return: {now} to answer at once, {later} to answer when the models are slow, or {}.
 */
export function withoutModel(messages) {
  const system = String(messages[0]?.content || "").trimStart();
  const text = report(messages);
  if (!text) {
    return {};
  }
  if (system.startsWith(CLERK)) {
    return { now: text };
  }
  if (system.startsWith(GUIDE)) {
    const asked = String(messages.findLast((one) => one.role === "user")?.content || "");
    const worth = /\b(worth|value|valuable|money|cash)\b/i.test(asked)
      ? "This site can't tell what a certificate is worth. Only the transfer agent or the company can say if the shares still count.\n\n" : "";
    return { later: `${worth}${text}\n\nThe page has more steps and a letter you can send.` };
  }
  return {};
}

/** Write the answer as the stream the browser runtime reads. */
export function asStream({ content, toolCalls }, model) {
  const line = (delta, finish) => `data: ${JSON.stringify({
    id: "chatcmpl-psf", object: "chat.completion.chunk", created: Math.floor(Date.now() / 1000), model,
    choices: [{ index: 0, delta, finish_reason: finish }],
  })}\n\n`;
  const delta = { role: "assistant" };
  if (content) {
    delta.content = content;
  }
  if (toolCalls.length) {
    delta.tool_calls = toolCalls;
  }
  return `${line(delta, null)}${line({}, toolCalls.length ? "tool_calls" : "stop")}data: [DONE]\n\n`;
}

async function chat(request, env) {
  const origin = request.headers.get("Origin");
  // Browsers always send this on a POST. It stops other pages, not a script that lies.
  if (origin !== new URL(request.url).origin) {
    return say(request, 403, "This address only runs the assistant on its own page.");
  }
  if (tooMany(request)) {
    return say(request, 429, "That is a lot of questions at once. Wait a few minutes, or use the search at the top of the page.");
  }
  const text = await request.text();
  if (text.length > MAX_BODY) {
    return say(request, 413, "This chat got too long. Select New chat and ask again.");
  }
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  const reason = refuse(body);
  if (reason) {
    return say(request, 400, reason);
  }
  const plain = withoutModel(body.messages);
  const send = (answer, model) => new Response(asStream(answer, model), { headers: headers(request, "text/event-stream") });
  if (plain.now) {
    return send({ content: plain.now, toolCalls: [] }, "site-code");
  }
  if (!env.AI) {
    return say(request, 503, "The free chat is not switched on yet. The search at the top of the page works.");
  }
  const input = {
    messages: body.messages,
    max_tokens: MAX_TOKENS,
    temperature: 0.1,
    chat_template_kwargs: { enable_thinking: false },
  };
  if (Array.isArray(body.tools) && body.tools.length) {
    input.tools = body.tools;
  }
  let usedUp = false;
  const run = async (model) => {
    try {
      const answer = readResult(await env.AI.run(model, input));
      if (!answer.toolCalls.length) {
        answer.content = keepOpening(answer.content, body.messages);
      }
      if (answer.content || answer.toolCalls.length) {
        return { answer, model };
      }
    } catch (error) {
      const message = String(error?.message || error);
      console.error("Workers AI", model, message);
      usedUp = usedUp || /neuron|daily|quota|4006/i.test(message);
    }
    return null;
  };
  const first = run(MODELS[0]);
  let timer;
  let won = await Promise.race([first, new Promise((done) => { timer = setTimeout(() => done("slow"), env.PATIENCE_MS || PATIENCE_MS); })]);
  clearTimeout(timer);
  if (plain.later && (won === "slow" || !won)) {
    return send({ content: plain.later, toolCalls: [] }, "site-code");
  }
  if (won === "slow") {
    const second = run(MODELS[1]);
    let late;
    const enough = new Promise((done) => { late = setTimeout(() => done("late"), env.PATIENCE_MS || PATIENCE_MS); });
    won = await Promise.race([(async () => await Promise.race([first, second]) || await first || await second)(), enough]);
    clearTimeout(late);
    if (won === "late") {
      return send({ content: BUSY, toolCalls: [] }, "site-code");
    }
  } else if (!won && !usedUp) {
    won = await run(MODELS[1]);
  }
  if (won) {
    return send(won.answer, won.model);
  }
  if (usedUp) {
    return say(request, 429, USED_UP);
  }
  return say(request, 502, "The free chat did not answer. Try again in a minute, or use the search at the top of the page.");
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: headers(request, "text/plain") });
    }
    if (pathname === PATH && request.method === "POST") {
      return chat(request, env);
    }
    return say(request, 404, "Nothing here.");
  },
};
