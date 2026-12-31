const ALLOWED_HOSTS = new Set([
  "www.nseindia.in",
  "nseindia.in",
  "charting.nseindia.in",
  "nsearchives.nseindia.com",
  "www.niftyindices.com",
  "query1.finance.yahoo.com",
  "feeds.content.dowjones.io",
  "www.federalreserve.gov",
  "www.rbi.org.in"
]);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, X-NSE-Desk-Key",
  "Access-Control-Max-Age": "86400"
};

function reply(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra }
  });
}

function sameSecret(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function geminiPage() {
  const html = [
    "<!doctype html><html><head><meta charset=\"utf-8\"><title>Gemini bridge</title></head><body>",
    "<script>",
    "const send = (data) => parent.postMessage(data, \"*\");",
    "send({ nd: \"gem-ready\", live: true });",
    "addEventListener(\"message\", async (event) => {",
    "  if (event.source !== parent) return;",
    "  const d = event.data || {};",
    "  if (d.nd !== \"gem\" || typeof d.id !== \"number\" || typeof d.path !== \"string\" || typeof d.key !== \"string\") return;",
    "  const cleanPath = d.path.split(\"?\")[0]; const query = d.path.includes(\"?\") ? d.path.split(\"?\")[1] : \"\";",
    "  if (!/^[a-zA-Z0-9._-]+:(generateContent|streamGenerateContent)$/.test(cleanPath) || (query && query !== \"alt=sse\")) { send({ nd: \"gem-answer\", id: d.id, status: 400, text: \"Invalid Gemini request\" }); return; }",
    "  const url = \"https://generativelanguage.googleapis.com/v1beta/models/\" + d.path;",
    "  try {",
    "    const response = await fetch(url, { method: d.body ? \"POST\" : \"GET\", headers: { ...(d.body ? { \"Content-Type\": \"application/json\" } : {}), \"x-goog-api-key\": d.key }, body: d.body ? JSON.stringify(d.body) : undefined });",
    "    if (d.stream && response.ok && response.body) {",
    "      const reader = response.body.getReader(); const decoder = new TextDecoder();",
    "      while (true) { const part = await reader.read(); if (part.done) break; send({ nd: \"gem-part\", id: d.id, text: decoder.decode(part.value, { stream: true }) }); }",
    "      send({ nd: \"gem-answer\", id: d.id, status: response.status, text: \"\", live: true });",
    "    } else { send({ nd: \"gem-answer\", id: d.id, status: response.status, text: await response.text() }); }",
    "  } catch (error) { send({ nd: \"gem-answer\", id: d.id, status: 502, text: \"Gemini connection failed\" }); }",
    "});",
    "</script></body></html>"
  ].join("");
  return new Response(html, {
    headers: { ...CORS, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
  });
}


function authorized(request, env) {
  const expected = env.RELAY_KEY;
  if (typeof expected !== "string" || expected.length < 32) return { ok: false, status: 501, error: "relay-key-not-configured" };
  const origin = request.headers.get("Origin");
  if (env.APP_ORIGIN && origin && origin !== env.APP_ORIGIN) return { ok: false, status: 403, error: "origin-not-allowed" };
  if (!sameSecret(request.headers.get("X-NSE-Desk-Key") || "", expected)) return { ok: false, status: 401, error: "unauthorized" };
  return { ok: true };
}
async function aiRequest(payload, env) {
  const a = payload && payload.ai;
  const allowed = new Set(["@cf/openai/gpt-oss-120b", "@cf/google/gemma-4-26b-a4b-it", "@cf/openai/gpt-oss-20b"]);
  if (!a || !allowed.has(a.model) || !Array.isArray(a.messages) || a.messages.length < 1 || a.messages.length > 40) return reply({ error: "bad-ai-request" }, 400);
  let total = 0;
  for (const m of a.messages) {
    if (!m || !["system", "user", "assistant"].includes(m.role) || typeof m.content !== "string" || m.content.length > 24000) return reply({ error: "bad-ai-message" }, 400);
    total += m.content.length;
  }
  if (total > 120000) return reply({ error: "ai-prompt-too-large" }, 413);
  if (!env.AI || typeof env.AI.run !== "function") return reply({ error: "no-ai" }, 501);
  try {
    const result = await env.AI.run(a.model, { messages: a.messages, max_tokens: 8000 });
    const answer = typeof result === "string" ? result : result?.response || result?.choices?.[0]?.message?.content || result?.result?.response || "";
    if (typeof answer !== "string" || !answer.trim()) return reply({ error: "empty-ai-response" }, 502);
    return reply({ text: answer, model: a.model, in: -1, out: -1 });
  } catch { return reply({ error: "ai-upstream-failed" }, 502); }
}

async function proxyNse(body) {
  if (!body || typeof body.url !== "string") return reply({ error: "bad-request" }, 400);
  let target;
  try { target = new URL(body.url); } catch { return reply({ error: "bad-url" }, 400); }
  if (target.protocol !== "https:" || !ALLOWED_HOSTS.has(target.hostname) || target.username || target.password) {
    return reply({ error: "host-not-allowed" }, 403);
  }
  const method = String(body.method || "GET").toUpperCase();
  if (method !== "GET") return reply({ error: "method-not-allowed" }, 405);
  const headers = new Headers();
  if (body.headers && typeof body.headers === "object") {
    for (const name of ["accept", "accept-language"]) {
      const value = body.headers[name] || body.headers[name.toUpperCase()];
      if (typeof value === "string" && value.length < 300) headers.set(name, value);
    }
  }
  if (target.hostname === "charting.nseindia.in") {
    headers.set("Referer", "https://charting.nseindia.in/");
    headers.set("Origin", "https://charting.nseindia.in");
  } else if (/nseindia|niftyindices/.test(target.hostname)) {
    headers.set("Referer", "https://www.nseindia.in/");
    headers.set("Origin", "https://www.nseindia.in");
  }
  let upstream, current = target;
  try {
    for (let hop = 0; hop < 5; hop++) {
      upstream = await fetch(current.toString(), { method: "GET", headers, redirect: "manual" });
      if (![301, 302, 303, 307, 308].includes(upstream.status)) break;
      const location = upstream.headers.get("location");
      if (!location) break;
      current = new URL(location, current);
      if (current.protocol !== "https:" || !ALLOWED_HOSTS.has(current.hostname)) {
        return reply({ error: "redirect-not-allowed" }, 502);
      }
      if (hop === 4) return reply({ error: "too-many-redirects" }, 502);
    }
  } catch {
    return reply({ error: "upstream-unavailable" }, 502);
  }
  const finalHost = upstream.url ? new URL(upstream.url).hostname : current.hostname;
  if (finalHost && !ALLOWED_HOSTS.has(finalHost)) return reply({ error: "redirect-not-allowed" }, 502);
  const outHeaders = new Headers(CORS);
  outHeaders.set("Cache-Control", "no-store");
  outHeaders.set("Content-Type", upstream.headers.get("content-type") || "text/plain; charset=utf-8");
  return new Response(upstream.body, { status: upstream.status, headers: outHeaders });
}

async function journalRequest(payload, env) {
  const configKey = env.JOURNAL_KEY;
  if (!configKey) return reply({ error: "no-key" }, 501);
  if (configKey.length < 8) return reply({ error: "short-key" }, 501);
  if (!sameSecret(payload.key, configKey)) return reply({ error: "wrong-key" }, 401);
  if (!env.JOURNAL) return reply({ error: "no-database" }, 501);

  try {
    await env.JOURNAL.prepare(
      "CREATE TABLE IF NOT EXISTS nse_desk_store (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)"
    ).run();
    const op = payload.op;
    if (op === "index") {
      const result = await env.JOURNAL.prepare("SELECT k, at FROM nse_desk_store ORDER BY k").all();
      return reply({ rows: result.results || [] });
    }
    if (op === "get") {
      if (!Array.isArray(payload.ks) || payload.ks.length > 8) return reply({ error: "bad-data" }, 400);
      const keys = payload.ks.filter(k => typeof k === "string" && /^(my|set|chat|d:\d{4}-\d{2}-\d{2})$/.test(k));
      if (keys.length !== payload.ks.length) return reply({ error: "bad-data" }, 400);
      if (!keys.length) return reply({ rows: [] });
      const marks = keys.map(() => "?").join(",");
      const result = await env.JOURNAL.prepare(
        "SELECT k, v, at FROM nse_desk_store WHERE k IN (" + marks + ")"
      ).bind(...keys).all();
      return reply({ rows: result.results || [] });
    }
    if (op === "put") {
      if (typeof payload.k !== "string" || !/^(my|set|chat|d:\d{4}-\d{2}-\d{2})$/.test(payload.k) ||
          typeof payload.v !== "string" || payload.v.length > 1800000 ||
          !Number.isSafeInteger(payload.base) || payload.base < 0) {
        return reply({ error: "bad-data" }, 400);
      }
      const at = Math.max(Date.now(), payload.base + 1);
      let result;
      if (payload.base === 0) {
        result = await env.JOURNAL.prepare(
          "INSERT INTO nse_desk_store (k, v, at) VALUES (?, ?, ?) ON CONFLICT(k) DO NOTHING"
        ).bind(payload.k, payload.v, at).run();
      } else {
        result = await env.JOURNAL.prepare(
          "UPDATE nse_desk_store SET v = ?, at = ? WHERE k = ? AND at = ?"
        ).bind(payload.v, at, payload.k, payload.base).run();
      }
      if (!result.meta || result.meta.changes !== 1) return reply({ error: "conflict" }, 409);
      return reply({ at });
    }
    return reply({ error: "bad-operation" }, 400);
  } catch {
    return reply({ error: "database-error" }, 500);
  }
}

async function geminiRequest(payload) {
  const g = payload && payload.gemini;
  if (!g || typeof g.key !== "string" || typeof g.path !== "string" ||
      !/^[a-zA-Z0-9._-]+:(generateContent|streamGenerateContent)(\?alt=sse)?$/.test(g.path)) {
    return reply({ error: "bad-gemini-request" }, 400);
  }
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" + g.path;
  let upstream;
  try {
    upstream = await fetch(url, {
      method: g.body ? "POST" : "GET",
      headers: { ...(g.body ? { "Content-Type": "application/json" } : {}), "x-goog-api-key": g.key },
      body: g.body ? JSON.stringify(g.body) : undefined
    });
  } catch {
    return reply({ error: "gemini-unavailable" }, 502);
  }
  const headers = new Headers(CORS);
  headers.set("Cache-Control", "no-store");
  headers.set("Content-Type", upstream.headers.get("content-type") || "application/json; charset=utf-8");
  return new Response(upstream.body, { status: upstream.status, headers });
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const url = new URL(request.url);
    if (request.method === "GET" && url.searchParams.get("gemini") === "1") return geminiPage();
    if (request.method !== "POST") return reply({ ok: true, service: "NSE Desk relay", version: 2 });
    const auth = authorized(request, env);
    if (!auth.ok) return reply({ error: auth.error }, auth.status);
    if (env.RELAY_LIMITER && typeof env.RELAY_LIMITER.limit === "function") {
      try { const limit = await env.RELAY_LIMITER.limit({ key: request.headers.get("CF-Connecting-IP") || "unknown" }); if (!limit.success) return reply({ error: "rate-limited" }, 429); }
      catch { return reply({ error: "rate-limit-unavailable" }, 503); }
    }

    let payload;
    try {
      const raw = await request.text();
      if (raw.length > 1900000) return reply({ error: "request-too-large" }, 413);
      payload = JSON.parse(raw);
    } catch {
      return reply({ error: "bad-json" }, 400);
    }
    if (payload.journal) return journalRequest(payload.journal, env);
    if (payload.ai) return aiRequest(payload, env);
    if (payload.gemini) return geminiRequest(payload);
    return proxyNse(payload);
  }
};