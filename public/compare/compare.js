/* Connecting the topics: dot chart of two tract measures, one sentence, "harder on both" list and map.
   Reads ./data.json (built by build_site.py from 3_data_final/cross_topic) and ../assets/tracts.geojson.
   The map projection below is the same code as buildPaths() in ../assets/page.js. No libraries, no assistant. */
(function () {
"use strict";
const $ = s => document.querySelector(s);
window.LP = window.LP || { hooks: {}, state: {} };  // exists before assistant.js loads
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const CITY = "#F76900", SUB = "#2B72D7", NAVY = "#000E54";
let D, MS = {}, PATHS = {}, CITYLINE = "";
const num = x => Math.round(x).toLocaleString("en-US");
function fmt(v, unit) {
  if (v == null) return "not available";
  if (unit === "usd") return "$" + num(v);
  if (unit === "mi") return v.toFixed(1) + " miles";
  return v.toFixed(1) + "%";
}
function range(v, m, unit) {
  if (v == null || m == null) return "";
  const lo = Math.max(0, v - m), hi = unit === "pct" ? Math.min(100, v + m) : v + m;
  return "probably between " + fmt(lo, unit) + " and " + fmt(hi, unit);
}
/* ---- map geometry (same as page.js) ---- */
function buildPaths(geo) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const rings = f => f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  geo.features.forEach(f => rings(f).forEach(p => p[0].forEach(c => { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); })));
  const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180), W = 369, H = 400;
  const s = Math.min(W / ((x1 - x0) * k), H / (y1 - y0)) * 0.97;
  const ox = (W - (x1 - x0) * k * s) / 2, oy = (H - (y1 - y0) * s) / 2;
  const P = c => [ox + (c[0] - x0) * k * s, oy + (y1 - c[1]) * s];
  const edges = {};
  geo.features.forEach(f => {
    const g = f.properties.geoid, t = D.tracts[g];
    let d = "";
    rings(f).forEach(poly => poly.forEach((ring, ri) => {
      ring.forEach((c, i) => { const p = P(c); d += (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1); });
      d += "Z";
      if (t && t.a === "city" && ri === 0) for (let i = 0; i < ring.length - 1; i++) {
        const a = P(ring[i]), b = P(ring[i + 1]), ka = a.map(v => v.toFixed(1)).join(","), kb = b.map(v => v.toFixed(1)).join(",");
        const key = ka < kb ? ka + "|" + kb : kb + "|" + ka;
        edges[key] = edges[key] ? edges[key] + 1 : 1;
        if (edges[key] === 1) edges[key] = { n: 1, a, b }; else if (typeof edges[key] === "number") edges[key] = 2;
      }
    }));
    PATHS[g] = d;
  });
  Object.values(edges).forEach(e => { if (e && e.n === 1) CITYLINE += "M" + e.a[0].toFixed(1) + "," + e.a[1].toFixed(1) + "L" + e.b[0].toFixed(1) + "," + e.b[1].toFixed(1); });
}
function niceTicks(lo, hi) {
  const raw = (hi - lo) / 5, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p, step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(6)); return out;
}
const tick = (v, unit) => unit === "usd" ? "$" + num(v) : unit === "mi" ? v + " mi" : v + "%";
const st = () => ({ x: $("#xsel").value, y: $("#ysel").value });
const cls = t => t[3] === 1 ? "usable" : "hollow";

function draw() {
  const { x, y } = st(), X = MS[x], Y = MS[y], key = x + "|" + y, p = D.pairs[key];
  $("#claim").textContent = p[4] + " Moving together does not mean one causes the other.";
  const nm = [X, Y].filter(m => !m.hasMargin).map(m => m.short);
  $("#margnote").textContent = nm.length ? "No tract margins of error are published for the " + nm.join(" or the ") + ", so no tract could be marked use with care for it; its figures are used as published." : "";
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  $("#dottitle").textContent = cap(Y.short) + " compared with " + X.short + ", by census tract";
  /* points */
  const pts = [];
  D.order.forEach(g => { const t = D.tracts[g], a = t.v[x], b = t.v[y]; if (a[0] == null || b[0] == null) return; pts.push({ g, t, a, b, use: a[3] === 1 && b[3] === 1 }); });
  const hk = D.harder[key] || null, hs = new Set(hk || []);
  const xs = pts.map(q => q.a[0]), ys = pts.map(q => q.b[0]);
  const pad = (lo, hi) => { const d = (hi - lo) || 1; return [lo - d * .04, hi + d * .04]; };
  const [xl, xh] = pad(Math.min(...xs), Math.max(...xs)), [yl, yh] = pad(Math.min(...ys), Math.max(...ys));
  const L = 64, R = 10, T = 10, B = 44, W = 693, H = 420;
  const sx = v => L + (v - xl) / (xh - xl) * (W - L - R), sy = v => H - B - (v - yl) / (yh - yl) * (H - B - T);
  let s = "";
  niceTicks(yl, yh).forEach(v => { s += `<line class="gl" x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}"/><text x="${L - 6}" y="${sy(v) + 3}" text-anchor="end">${esc(tick(v, Y.unit))}</text>`; });
  niceTicks(xl, xh).forEach(v => { s += `<line class="gl" y1="${T}" y2="${H - B}" x1="${sx(v)}" x2="${sx(v)}"/><text x="${sx(v)}" y="${H - B + 14}" text-anchor="middle">${esc(tick(v, X.unit))}</text>`; });
  s += `<line class="ax" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/><line class="ax" x1="${L}" x2="${L}" y1="${T}" y2="${H - B}"/>`;
  s += `<text x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">${esc(X.short.charAt(0).toUpperCase() + X.short.slice(1))}</text>`;
  s += `<text transform="translate(12 ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle">${esc(Y.short.charAt(0).toUpperCase() + Y.short.slice(1))}</text>`.replace(/(.{0})$/, "");
  const draw1 = q => {
    const c = q.t.a === "city" ? CITY : SUB, cx = sx(q.a[0]).toFixed(1), cy = sy(q.b[0]).toFixed(1);
    let o = "";
    if (hs.has(q.g)) o += `<circle cx="${cx}" cy="${cy}" r="7.5" fill="none" stroke="${NAVY}" stroke-width="2"/>`;
    o += q.use ? `<circle class="dot" data-g="${q.g}" cx="${cx}" cy="${cy}" r="4.2" fill="${c}" fill-opacity=".85" stroke="#fff" stroke-width=".8"/>`
               : `<circle class="dot" data-g="${q.g}" cx="${cx}" cy="${cy}" r="4" fill="#fff" stroke="${c}" stroke-width="1.5"/>`;
    return o;
  };
  pts.filter(q => !q.use).forEach(q => s += draw1(q));
  pts.filter(q => q.use && !hs.has(q.g)).forEach(q => s += draw1(q));
  pts.filter(q => q.use && hs.has(q.g)).forEach(q => s += draw1(q));
  $("#dotsvg").innerHTML = s;
  const nu = pts.filter(q => q.use).length;
  $("#dlegend").innerHTML = `<span><i style="background:${CITY}"></i>Syracuse City</span><span><i style="background:${SUB}"></i>Suburbs</span><span><i style="border:1.5px solid #555;background:#fff"></i>Hollow: use with care or mostly group housing, left out of the statistic</span>` + (hk ? `<span><i style="border:2px solid ${NAVY};background:#fff"></i>Ring: hardest fifth on both</span>` : "");
  $("#dotnote").textContent = `${nu} tracts are reliable on both measures and used for the statistic; ${pts.length - nu} more are drawn hollow. Hover a dot for the tract and both values.`;
  /* harder on both */
  const dirs = X.dir && Y.dir;
  $("#hardsec").style.display = "";
  const ctext = m => m.dir === "lower" ? `${m.short}: at or below ${fmt(m.cut, m.unit)}` : `${m.short}: at or above ${fmt(m.cut, m.unit)}`;
  if (!dirs) {
    const who = [X, Y].filter(m => !m.dir).map(m => m.short).join(" and the ");
    $("#hardtitle").textContent = "Harder on both";
    $("#hardlist").textContent = `Not shown for this pair: the ${who} describes who lives in a tract, not a hardship, so it has no harder end.`;
    $("#mapwrap").style.display = "none"; return;
  }
  $("#mapwrap").style.display = "";
  const names = hk.map(g => D.tracts[g].n);
  $("#hardtitle").textContent = "Harder on both: " + hk.length + (hk.length === 1 ? " tract" : " tracts");
  $("#hardlist").innerHTML = (hk.length ? `<b>Tracts ${esc(names.join(", "))}.</b> ` : "No tract is in the hardest fifth on both. ") + `Hardest fifth means the 20% of reliable tracts at the harder end of each measure (${esc(ctext(X))}; ${esc(ctext(Y))}). Only tracts that are reliable on both measures are listed.`;
  const svg = $("#mapsvg");
  if (!svg.dataset.built) { svg.innerHTML = D.order.map(g => `<path class="tp" data-g="${g}" d="${PATHS[g]}"></path>`).join("") + `<path class="cityline" d="${CITYLINE}"></path>`; svg.dataset.built = 1; }
  svg.querySelectorAll(".tp").forEach(pth => { const on = hs.has(pth.dataset.g); pth.style.fill = on ? NAVY : "#E4E9F5"; });
  svg.querySelectorAll(".tp").forEach(pth => { if (hs.has(pth.dataset.g)) pth.parentNode.insertBefore(pth, svg.querySelector(".cityline")); });
  $("#mlegend").innerHTML = `<b>Hardest fifth on both</b><div class="ml"><i style="background:${NAVY}"></i>In the hardest fifth on both <span class="muted">(${hk.length})</span></div><div class="ml"><i style="background:#E4E9F5"></i>Other tracts</div>`;
}
function tipHtml(g) {
  const { x, y } = st(), t = D.tracts[g], rows = [x, y].map(id => {
    const m = MS[id], v = t.v[id];
    let s = `${esc(m.short.charAt(0).toUpperCase() + m.short.slice(1))}: ${fmt(v[0], m.unit)}`;
    if (v[1] != null && v[0] != null) s += `<br>${esc(range(v[0], v[1], m.unit))}`;
    if (v[2] === 1) s += ` <i>use with care</i>`; else if (v[2] === 2) s += ` <i>(no margin published)</i>`;
    return s;
  });
  return `<b>Tract ${esc(t.n)}</b> (${t.a === "city" ? "Syracuse City" : "Suburbs"})<br>${rows.join("<br>")}` + (t.gq ? "<br>Most residents live in group housing; left out of the statistic" : "");
}
function wire() {
  const tip = $("#dtip"), box = $("#dotbox");
  $("#dotsvg").addEventListener("mousemove", e => {
    const c = e.target.closest(".dot"); if (!c) { tip.style.display = "none"; return; }
    const r = box.getBoundingClientRect();
    tip.innerHTML = tipHtml(c.dataset.g); tip.style.display = "block";
    tip.style.left = Math.min(e.clientX - r.left + 12, r.width - 230) + "px"; tip.style.top = Math.max(0, e.clientY - r.top + 12) + "px";
  });
  $("#dotsvg").addEventListener("mouseleave", () => tip.style.display = "none");
  const mt = $("#tip"), mb = $("#mapwrap");
  $("#mapsvg").addEventListener("mousemove", e => {
    const p = e.target.closest(".tp"); if (!p) { mt.style.display = "none"; return; }
    const r = mb.getBoundingClientRect(); mt.innerHTML = tipHtml(p.dataset.g); mt.style.display = "block";
    mt.style.left = Math.min(e.clientX - r.left + 12, r.width - 230) + "px"; mt.style.top = Math.min(e.clientY - r.top + 12, r.height - 110) + "px";
  });
  $("#mapsvg").addEventListener("mouseleave", () => mt.style.display = "none");
  const fix = which => () => {
    const xs = $("#xsel"), ys = $("#ysel");
    if (xs.value === ys.value) { const other = which === "x" ? ys : xs, i = D.measures.findIndex(m => m.id === other.value); other.value = D.measures[(i + 1) % D.measures.length].id; if (other.value === (which === "x" ? xs : ys).value) other.value = D.measures[(i + 2) % D.measures.length].id; }
    draw();
  };
  $("#xsel").addEventListener("change", fix("x")); $("#ysel").addEventListener("change", fix("y"));
}
function foot() {
  const yrs = {}; D.measures.forEach(m => (yrs[m.year] = yrs[m.year] || []).push(m));
  const keys = Object.keys(yrs).sort((p, q) => yrs[q].length - yrs[p].length), main = keys[0].replace(/^ACS 5-year \d{4} \((.*)\)$/, "$1");
  const up = t => t.charAt(0).toUpperCase() + t.slice(1), yl = keys.slice(1).map(k => `${up(yrs[k].map(m => m.short).join("; "))}: ${k.replace(/^ACS 5-year \d{4} \((.*)\)$/, "$1")}`).join(". ");
  const links = D.measures.map(m => `<a href="../${esc(m.page)}/">${esc(m.pageName)}</a>`).filter((v, i, a) => a.indexOf(v) === i).join(", ");
  $("#foot").innerHTML = `<p><b>Years differ by page:</b> ${yrs[keys[0]].length} of the 12 measures are survey years ${esc(main)}. ${esc(yl)}. These pages are compared as they are; the differences in years are not change over time.</p>` +
    `<p><b>Survey margins:</b> tract figures are survey estimates. A tract is "use with care" when its margin of error is more than 30% of the value (or the value is 0); such tracts are drawn hollow and left out of the statistic. Margins at 90% confidence; hover a dot to see them. Where a source has no tract margins (people without health insurance, households with no internet subscription, people who speak another language at home), tracts are used as published.</p>` +
    `<p><b>Group housing:</b> tracts 43.01, 43.02 and 56.02, where half or more of residents live in group housing such as dorms or prisons, are left out of every statistic.</p>` +
    `<p><b>How it is worked out:</b> the strength is the Spearman rank correlation (rho) across tracts that are reliable on both measures: 0.6 or more strong, 0.4 to 0.6 moderate, 0.2 to 0.4 weak, under 0.2 little or none. At least ${D.minTracts} tracts are needed. It shows patterns across tracts, not why they exist, and not what any one household or person experiences. It gives no advice.</p>` +
    `<p>Measures come from these pages: ${links}.</p>`;
}
async function start() {
  D = await (await fetch("data.json")).json();
  const geo = await (await fetch("../assets/tracts.geojson")).json();
  D.measures.forEach(m => MS[m.id] = m);
  $("#sub").textContent = "Census Bureau survey (American Community Survey) and other sources, mostly 2020 to 2024. 142 census tracts.";
  buildPaths(geo);
  const opts = D.measures.map(m => `<option value="${esc(m.id)}">${esc(m.short.charAt(0).toUpperCase() + m.short.slice(1))}</option>`).join("");
  $("#xsel").innerHTML = opts; $("#ysel").innerHTML = opts;
  $("#xsel").value = "median_household_income_usd"; $("#ysel").value = "bachelors_or_higher_pct";
  wire(); foot(); draw();
  Object.assign(window.LP, { data: D, showPair: (x, y) => { if (!MS[x] || !MS[y] || x === y) return; $("#xsel").value = x; $("#ysel").value = y; draw(); } });
  document.dispatchEvent(new Event("lp-ready"));
}
start().catch(e => {
  const local = location.protocol === "file:";
  document.body.insertAdjacentHTML("afterbegin", local ? "<p style='padding:16px;max-width:725px;margin:0 auto;font-size:14px'><b>This page needs a web server.</b><br>Run <code>python -m http.server</code> in the site's public folder and visit http://localhost:8000/compare/</p>" : "<p style='padding:16px'>Sorry, this page could not load its data.</p>");
  console.error(e);
});
})();
