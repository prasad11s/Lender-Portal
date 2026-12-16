/* "Ask about this page": chat panel + chart area. The model calls tools (tools.js); this file runs them
   in the browser and draws any chart the model asks for. The key never reaches the browser:
   the chat goes to our own Netlify Function. */
(function () {
"use strict";
const $ = s => document.querySelector(s);
// Safe mini-markdown for chat answers: escape ALL html first, then convert only bold, italics, bullets and line breaks.
function md(text) {
  const inline = t => t.replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?![*\w])/g, "$1<em>$2</em>");
  const out = []; let list = [];
  const flush = () => { if (list.length) { out.push("<ul>" + list.map(x => "<li>" + x + "</li>").join("") + "</ul>"); list = []; } };
  String(text == null ? "" : text).split(/\r?\n/).forEach(line => {
    const e = esc(line), b = e.match(/^\s*[-*\u2022]\s+(.*)$/);
    if (b) list.push(inline(b[1])); else { flush(); if (e.trim()) out.push(inline(e)); }
  });
  flush();
  return out.reduce((h, p, i) => h + (i && !/^<ul>/.test(p) && !/<\/ul>$/.test(out[i - 1]) ? "<br>" : "") + p, "");
}
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ENDPOINT = window.LP_CHAT_URL || "/.netlify/functions/chat";
const MAX_ROUNDS = 6;
let tools, history = [], busy = false;

function drawBar(spec) {
  const max = Math.max.apply(null, spec.values.map(v => v.v)) || 1;
  return `<div class="achart"><h3>${esc(spec.label)}${spec.year ? " (" + esc(spec.year.replace(/^ACS 5-year \d{4} \((.*)\)$/, "$1")) + ")" : ""}</h3>` +
    spec.values.map(v => `<div class="gb" title="${esc(v.label + ": " + v.text + (v.margin ? ", " + v.margin : ""))}"><span class="cl" style="width:100px">${esc(v.label)}</span><span class="gw"><span class="gf" style="width:${(v.v / max * 72).toFixed(1)}%;background:${v.area === "Syracuse City" ? "#F76900" : v.area === "Suburban" ? "#2B72D7" : "#000E54"}"></span><span class="gv">${esc(v.text)}</span></span></div>`).join("") + `</div>`;
}
function drawMapChart(spec) {
  const D = LP.data, ms = spec.measure, m = LP.measure(ms);
  const vals = D.order.map(g => (D.tracts[g].v[ms] || [])[0]);
  const b = LP.breaks(vals, m.unit), P = LP.paths();
  const pa = D.order.map(g => { const v = (D.tracts[g].v[ms] || [])[0]; return `<path d="${P[g]}" fill="${v == null ? "#ddd" : LP.COLORS[LP.cls(v, b)]}" stroke="#fff" stroke-width=".4" vector-effect="non-scaling-stroke"><title>Tract ${esc(D.tracts[g].n)}: ${esc(LP.fmt(v, m.unit))}</title></path>`; }).join("");
  const leg = [0, 1, 2, 3, 4].map(k => `<span class="lg"><i style="background:${LP.COLORS[k]}"></i>${k === 0 ? "Under " + b[0] : k === 4 ? b[3] + " or more" : b[k - 1] + " to " + b[k]}</span>`).join(" ");
  return `<div class="achart amap"><h3>${esc(m.label)} by census tract${m.year ? " (" + esc(m.year.replace(/^ACS 5-year \d{4} \((.*)\)$/, "$1")) + ")" : ""}</h3><svg viewBox="0 0 369 400" role="img" aria-label="Map of ${esc(m.label)}">${pa}<path d="${LP.cityline()}" fill="none" stroke="#F76900" stroke-width="1.4" vector-effect="non-scaling-stroke"/></svg><div class="legend">${leg}</div></div>`;
}
function showChart(spec) {
  const area = $("#chartarea"); if (!area) return;
  area.innerHTML = (spec.kind === "map" ? drawMapChart(spec) : drawBar(spec));
}
LP.showChart = showChart;

function addMsg(role, text) {
  const box = $("#msgs"); const d = document.createElement("div");
  d.className = "msg " + (role === "user" ? "u" : "a"); d.textContent = text; box.appendChild(d); box.scrollTop = box.scrollHeight; return d;
}

async function callFn(messages) {
  const D = LP.data;
  const r = await fetch(ENDPOINT, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: messages.slice(-14), page: { slug: D.slug, domain: D.domain, year: D.year } })
  });
  let j = null; try { j = await r.json(); } catch (e) { /* not json */ }
  if (!r.ok) { const err = new Error((j && j.message) || "The assistant is busy. Please try again shortly."); err.friendly = true; throw err; }
  return j;
}

async function ask(q) {
  if (busy || !q.trim()) return;
  busy = true; $("#askbtn").disabled = true;
  const base = history.length;
  addMsg("user", q); history.push({ role: "user", content: q });
  const wait = addMsg("a", "Looking that up...");
  try {
    for (let i = 0; i < MAX_ROUNDS; i++) {
      const res = await callFn(history), msg = res.message;
      history.push(msg);
      if (msg.tool_calls && msg.tool_calls.length) {
        for (const tc of msg.tool_calls) {
          let args = {}; try { args = JSON.parse(tc.function.arguments || "{}"); } catch (e) { /* bad args */ }
          const out = tools.run(tc.function.name, args);
          if (out && out.drawn && out.spec) showChart(out.spec);
          if (out && out.action === "show_pair" && LP.showPair) LP.showPair(out.x, out.y);  // compare page only: sets its two dropdowns
          history.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(out).slice(0, 6000) });
        }
        continue;
      }
      wait.innerHTML = md(msg.content || "I don't have that.");
      busy = false; $("#askbtn").disabled = false; return;
    }
    wait.textContent = "I could not finish that. Please try a simpler question.";
  } catch (e) {
    wait.textContent = e.friendly ? e.message : "The assistant is not available right now. Please try again shortly.";
    history.length = base;
  }
  busy = false; $("#askbtn").disabled = false;
}

async function init() {
  const D = LP.data;
  let glossary = [];
  try { glossary = await (await fetch("../assets/glossary.json")).json(); } catch (e) { /* assistant still works without glossary */ }
  tools = LP.tools = LPTools.create(D, glossary);
  const rk = D.measures.find(m => m.rankable), c1 = (D.cards || [])[0];
  const sugg = D.slug === "compare" ? [
    "How closely are median household income and adults with a degree linked across tracts?",
    "Which tracts are in the hardest fifth on both income and degree?",
    "Show me households with no vehicle vs median household income"
  ] : [
    `What does "${c1.label}" mean?`,
    D.measures.length ? `Draw a map of ${D.measures.find(m => m.id === D.default).label}` : `How does the county compare with New York State and the U.S. on "${c1.label}"?`,
    rk ? `Which 5 tracts are highest for ${rk.label}?` : `How do Syracuse City and the suburbs compare on ${c1.label}?`
  ];
  $("#assistant").innerHTML = `<div class="ask"><h2>Ask about this page</h2><div id="chartarea" class="chartarea" aria-live="polite"></div>` +
    `<div id="msgs" class="msgs" aria-live="polite"></div><div class="sugg">${sugg.map(s => `<button type="button">${esc(s)}</button>`).join("")}</div>` +
    `<form class="askrow" id="askform"><input id="askq" type="text" maxlength="300" placeholder="Ask a question about the figures on this page" aria-label="Ask about this page" autocomplete="off"><button id="askbtn" type="submit">Ask</button></form>` +
    `<div class="askfoot">Answers come only from this page's data. It does not give advice or opinions. Limited number of questions per day.</div></div>`;
  $("#askform").addEventListener("submit", e => { e.preventDefault(); const q = $("#askq").value; $("#askq").value = ""; ask(q); });
  document.querySelectorAll(".sugg button").forEach(b => b.addEventListener("click", () => ask(b.textContent)));
}
document.addEventListener("lp-ready", init);
if (window.LP && window.LP.data) init();
})();
