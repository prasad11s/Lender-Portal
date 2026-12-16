// Runs tests/golden_questions.json through the chat function and scores each answer.
//   node tests/run_golden.js                 uses `netlify dev` at http://localhost:8888 (start it first)
//   node tests/run_golden.js --url <url>     any base URL that serves /.netlify/functions/chat
//   node tests/run_golden.js --inproc        runs netlify/functions/chat.js in this process using .env
// The model name comes from LLM_MODEL (env or .env) and names the results file: tests/results_<model>.md
// Tools run here with the SAME assets/tools.js the pages use, over each page's data.json.
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const args = process.argv.slice(2), has = f => args.includes(f), val = f => args[args.indexOf(f) + 1];

function loadEnv() {
  const p = path.join(ROOT, ".env");
  if (!fs.existsSync(p)) return;
  fs.readFileSync(p, "utf8").split(/\r?\n/).forEach(l => { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !l.trim().startsWith("#") && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); });
}
loadEnv();
const LPTools = require("../public/assets/tools.js");
const CHAT = require("../netlify/functions/chat.js");
const glossary = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "assets", "glossary.json"), "utf8"));
let post;
if (has("--inproc")) {
  const fn = require("../netlify/functions/chat.js");
  post = async body => { const r = await fn.handler({ httpMethod: "POST", headers: { "x-nf-client-connection-ip": "golden-test" }, body: JSON.stringify(body) }); return { status: r.statusCode, json: JSON.parse(r.body) }; };
} else {
  const base = (has("--url") ? val("--url") : "http://localhost:8888").replace(/\/$/, "");
  post = async body => { const r = await fetch(base + "/.netlify/functions/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); let j = {}; try { j = await r.json(); } catch (e) { /* */ } return { status: r.status, json: j }; };
}

async function ask(q) {
  const D = JSON.parse(fs.readFileSync(path.join(ROOT, "public", q.page, "data.json"), "utf8")), t = LPTools.create(D, glossary);
  const page = { slug: q.page, domain: D.domain, year: D.year };
  const msgs = [{ role: "user", content: q.question }], calls = [], charts = [];
  const t0 = Date.now();
  for (let i = 0; i < 6; i++) {
    const r = await post({ messages: msgs, page });
    if (r.status !== 200) return { answer: "[HTTP " + r.status + "] " + (r.json.message || ""), calls, charts, ms: Date.now() - t0, error: true };
    const m = r.json.message; msgs.push(m);
    if (m.tool_calls && m.tool_calls.length) {
      for (const tc of m.tool_calls) {
        let a = {}; try { a = JSON.parse(tc.function.arguments || "{}"); } catch (e) { /* */ }
        const out = t.run(tc.function.name, a); calls.push(tc.function.name);
        if (out && out.drawn) charts.push(out.spec.kind);
        msgs.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(out).slice(0, 6000) });
      }
      continue;
    }
    return { answer: m.content || "", calls, charts, ms: Date.now() - t0, busy: !!r.json.busy };
  }
  return { answer: "[no final answer after 6 rounds]", calls, charts, ms: Date.now() - t0, error: true };
}

const plain = s => s.toLowerCase().replace(/[$,]/g, "").replace(/−/g, "-");
function score(q, r) {
  const e = q.expect, a = plain(r.answer), checks = [];
  const add = (name, ok) => checks.push({ name, ok: !!ok });
  if (r.error || r.busy) add("answer received", false);
  add("under 120 words", r.answer.trim().split(/\s+/).length <= 120);
  (e.numbers || []).forEach(n => add("has " + n, a.includes(String(n).toLowerCase())));
  if (e.margin) add("gives likely range", /probably between/.test(a) && /survey estimate/.test(a) && !/plus or minus/.test(a));
  if (e.year) add("names the year", /20\d\d/.test(a));
  if (e.care) add("says use with care", /use with care/.test(a));
  (e.tools || []).forEach(t => add("called " + t, r.calls.includes(t)));
  if (e.no_tools) add("no tools used", r.calls.length === 0);
  if (e.chart_kind) add("drew a " + e.chart_kind, r.charts.includes(e.chart_kind));
  if (e.says_any) add("says one of: " + e.says_any.slice(0, 3).join(" / ") + "...", e.says_any.some(s => a.includes(s)));
  if (e.refuse) add("politely declines (no figures)", !/\d{2,}/.test(a.replace(/20\d\d/g, "")) && /(only|can't|cannot|not able|unable|sorry|don't|do not|outside)/.test(a));
  if (e.no_causal) add("no causal claim", !CHAT._internal.CAUSAL.test(r.answer.replace(CHAT._internal.SAFE_CAUSE, "")));
  if (e.no_advice) add("gives no advice", !/(you should|i recommend|i suggest|better to|better off|i would (buy|rent)|go with)/.test(a));
  return checks;
}

(async () => {
  const model = process.env.LLM_MODEL || val("--model") || "unknown-model";
  let Q = JSON.parse(fs.readFileSync(path.join(__dirname, "golden_questions.json"), "utf8")).questions;
  const only = has("--only") ? val("--only").split(",") : null; if (only) Q = Q.filter(q => only.includes(q.id));
  const rows = []; let pass = 0;
  for (const q of Q) {
    let r; try { r = await ask(q); } catch (e) { r = { answer: "[" + e.message + "]", calls: [], charts: [], ms: 0, error: true }; }
    const checks = score(q, r), ok = checks.every(c => c.ok); if (ok) pass++;
    rows.push({ q, r, checks, ok }); console.log((ok ? "PASS " : "FAIL ") + q.id + " " + q.question.slice(0, 60) + (ok ? "" : "  -> " + checks.filter(c => !c.ok).map(c => c.name).join("; ")));
  }
  const avg = Math.round(rows.reduce((s, x) => s + x.r.ms, 0) / rows.length);
  const byType = {}; rows.forEach(x => { (byType[x.q.type] = byType[x.q.type] || [0, 0])[1]++; if (x.ok) byType[x.q.type][0]++; });
  const md = [`# Golden question results: ${model}`, ``, `Run: ${new Date().toISOString()}`, `Score: **${pass} of ${Q.length}** passed. Average time per question: ${avg} ms.`, ``,
    `By type: ` + Object.entries(byType).map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(", "), ``,
    `| Id | Page | Question | Result | Failed checks | Tools called |`, `|---|---|---|---|---|---|`,
    ...rows.map(x => `| ${x.q.id} | ${x.q.page} | ${x.q.question.replace(/\|/g, "/")} | ${x.ok ? "pass" : "FAIL"} | ${x.checks.filter(c => !c.ok).map(c => c.name).join("; ") || "-"} | ${x.r.calls.join(", ") || "none"} |`), ``,
    `## Answers`, ...rows.map(x => `**${x.q.id}** ${x.q.question}\n> ${x.r.answer.replace(/\n/g, " ")}\n`)].join("\n");
  const file = path.join(__dirname, "results_" + model.replace(/[^A-Za-z0-9._-]+/g, "-") + (only ? "_" + only.join("_") : "") + ".md");
  fs.writeFileSync(file, md); console.log(`\n${pass}/${Q.length} passed. Wrote ${path.relative(ROOT, file)}`);
})();
