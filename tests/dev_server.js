// Local test server: serves the site, runs netlify/functions/chat.js at /.netlify/functions/chat,
// and (unless real LLM_* settings are present) starts a tiny fake OpenAI-compatible model so the
// whole chat loop can be tested without a key. The fake model is NOT a quality test of any real model.
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "public");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".geojson": "application/json", ".docx": "application/octet-stream" };

function mockLLM() {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      let b = ""; q.on("data", c => b += c); q.on("end", () => {
        const j = JSON.parse(b), m = j.messages, last = m[m.length - 1];
        const send = msg => { r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify({ choices: [{ message: msg }] })); };
        if (j.model === "fail-model") { r.writeHead(500); return r.end("{}"); }
        const tc = (name, args) => ({ role: "assistant", content: null, tool_calls: [{ id: "call_" + Math.random().toString(36).slice(2, 8), type: "function", function: { name, arguments: JSON.stringify(args) } }] });
        const cmpPage = /Connecting the topics/.test((m[0] && m[0].content) || "");
        if (cmpPage && last.role === "user") {   // fake model for the compare page: a show request calls show_pair, anything else calls get_link
          const t = last.content.toLowerCase();
          if (/show|\bvs\b/.test(t)) return send(tc("show_pair", { x: "no vehicle", y: "median household income" }));
          return send(tc("get_link", { x: "median household income", y: "bachelor degree" }));
        }
        if (cmpPage && last.role === "tool") {
          const out = JSON.parse(last.content);
          if (out.action === "show_pair") return send({ role: "assistant", content: "The chart above now shows " + out.shown + "." });
          if (out.page_sentence) return send({ role: "assistant", content: out.page_sentence });
          return send({ role: "assistant", content: "I don't have that." });
        }
        if (last.role === "user") {
          const t = last.content.toLowerCase();
          if (/\bmap\b|draw/.test(t)) return send(tc("make_chart", { kind: "map", measure: t.replace(/.*(map of|draw( a)?( map of)?)/, "") }));
          return send(tc("find_measure", { words: last.content }));
        }
        if (last.role === "tool") {
          const prev = m.filter(x => x.role === "tool").length;
          const out = JSON.parse(last.content);
          if (out.matches && out.matches[0]) return send(tc("get_area_values", { measure: out.matches[0].measure }));
          if (out.values) return send({ role: "assistant", content: out.label + " (" + out.year + "): " + Object.entries(out.values).map(([k, v]) => k + " " + (v.value || v)).join("; ") + "." });
          if (out.drawn) return send({ role: "assistant", content: "Here is the chart. " + (out.note || "") });
          return send({ role: "assistant", content: "I don't have that." });
        }
        send({ role: "assistant", content: "I don't have that." });
      });
    }).listen(0, () => res(s));
  });
}

async function start(opts = {}) {
  let llm = null;
  if (!process.env.LLM_API_KEY) {
    llm = await mockLLM();
    process.env.LLM_BASE_URL = "http://localhost:" + llm.address().port;
    process.env.LLM_MODEL = process.env.LLM_MODEL || "mock-model";
    process.env.LLM_API_KEY = "test-key-not-real";
  }
  if (opts.dailyLimit) process.env.DAILY_LIMIT = String(opts.dailyLimit);
  delete require.cache[require.resolve("../netlify/functions/chat.js")];
  const fn = require("../netlify/functions/chat.js");
  const srv = http.createServer((q, r) => {
    const url = q.url.split("?")[0];
    if (url === "/.netlify/functions/chat") {
      let b = ""; q.on("data", c => b += c); q.on("end", async () => {
        const out = await fn.handler({ httpMethod: q.method, headers: q.headers, body: b });
        r.writeHead(out.statusCode, out.headers); r.end(out.body);
      }); return;
    }
    let p = decodeURIComponent(url); if (p.endsWith("/")) p += "index.html";
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": MIME[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => srv.listen(0, ok));
  return { base: "http://localhost:" + srv.address().port, close() { srv.close(); if (llm) llm.close(); } };
}
module.exports = { start };
if (require.main === module) start().then(s => console.log("Test server:", s.base));
