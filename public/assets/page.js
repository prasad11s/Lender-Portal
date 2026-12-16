/* Lender Center dashboard page runtime. One file for all 10 pages.
   Reads ./data.json (built by build_site.py) and ../assets/tracts.geojson. No libraries. */
(function () {
"use strict";
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const AREAS = ["County", "Syracuse City", "Suburban"];
const AREA_LABEL = { County: "Whole county", "Syracuse City": "Syracuse City", Suburban: "Suburbs" };
const AREA_KEY = { County: "county", "Syracuse City": "city", Suburban: "sub" };
const COLORS = ["#E4E9F5", "#B4C1E6", "#7C93D4", "#2F4EA8", "#000E54"];
const LP = window.LP = { state: { area: "County", sel: {}, measure: null, hit: null }, hooks: {} };
let D, PATHS = {}, CITYLINE = "", PROJ = null;

/* ---------- formatting ---------- */
const num = x => Math.round(x).toLocaleString("en-US");
function fmt(v, unit) {
  if (v == null) return "not available";
  if (unit === "usd") return "$" + num(v);
  if (unit === "min") return v.toFixed(1) + " minutes";
  if (unit === "mi") return v.toFixed(1) + " miles";
  if (unit === "num") return v.toFixed(1);
  return v.toFixed(1) + "%";
}
/* A margin of error shown as a likely range: value plus or minus margin, kept inside 0 and 100 for shares. */
function rangeTxt(v, m, unit) {
  if (v == null || m == null) return "";
  const lo = Math.max(0, v - m), hi = unit === "pct" ? Math.min(100, v + m) : v + m;
  return "probably between " + fmt(lo, unit) + " and " + fmt(hi, unit) + " (survey estimate)";
}
LP.fmt = fmt; LP.rangeTxt = rangeTxt; LP.num = num;

/* ---------- map geometry ---------- */
function buildPaths(geo) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const rings = f => f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  geo.features.forEach(f => rings(f).forEach(p => p[0].forEach(c => { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); })));
  const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180), W = 369, H = 400;
  const s = Math.min(W / ((x1 - x0) * k), H / (y1 - y0)) * 0.97;
  const ox = (W - (x1 - x0) * k * s) / 2, oy = (H - (y1 - y0) * s) / 2;
  const P = c => [ox + (c[0] - x0) * k * s, oy + (y1 - c[1]) * s];
  PROJ = P;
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
LP.paths = () => PATHS;
LP.cityline = () => CITYLINE;

/* ---------- classes ---------- */
function breaks(vals, unit) {
  const s = vals.filter(v => v != null).sort((a, b) => a - b);
  if (!s.length) return [0, 0, 0, 0];
  return [.2, .4, .6, .8].map(q => { const v = s[Math.floor(q * (s.length - 1))]; return unit === "usd" ? Math.round(v / 100) * 100 : Math.round(v * 10) / 10; });
}
const cls = (v, b) => { let i = 0; while (i < 4 && v > b[i]) i++; return i; };
const rtxt = (v, unit) => unit === "usd" ? "$" + num(v) : unit === "min" ? v + " min" : unit === "mi" ? v + " mi" : v + "%";
LP.breaks = breaks; LP.cls = cls; LP.COLORS = COLORS;
const meas = id => D.measures.find(m => m.id === id);
LP.measure = meas;
const inArea = (g, a) => a === "County" || D.tracts[g].a === AREA_KEY[a];
LP.inArea = inArea;

/* ---------- header, cards ---------- */
function drawHeader() {
  $("#h1").textContent = D.title;
  $("#sub").textContent = "Census Bureau survey (American Community Survey), " + (D.year || "").replace(/^ACS 5-year \d{4} \((.*)\)$/, "$1") + ". 142 census tracts.";
  const box = $("#areabtns");
  box.innerHTML = AREAS.map(a => `<button type="button" data-a="${esc(a)}" aria-pressed="${a === LP.state.area}">${AREA_LABEL[a]}</button>`).join("");
  box.addEventListener("click", e => { const b = e.target.closest("button"); if (b) setArea(b.dataset.a); });
}
function setArea(a) {
  LP.state.area = a;
  document.querySelectorAll("#areabtns button").forEach(b => b.setAttribute("aria-pressed", b.dataset.a === a));
  drawCards(); D.charts.forEach(drawChart); drawMap();
}
LP.setArea = setArea;
function cardHtml(c, a) {
  const v = c.values[a] || {}, d = v.d || "not available";
  const tip = v.x ? v.x : (c.tip || "") + (v.r ? " " + v.r.charAt(0).toUpperCase() + v.r.slice(1) + "." : "") + (c.year ? " " + c.year + "." : "");
  const about = c.base && /^[\d.]+%$/.test(d) && v.v != null ? `<div class="about">About ${c.dec === 1 ? v.v.toFixed(1) : Math.round(v.v)} out of every 100 ${esc(c.base)}</div>` : "";
  return `<div class="card" tabindex="0" title="${esc(tip)}" aria-label="${esc(c.label + ": " + d + (v.r ? ", " + v.r : ""))}"><span class="tipnote" aria-hidden="true">&#9432;</span><div class="lab">${esc(c.label)}</div><div class="num${d.length > 10 ? " small" : ""}">${esc(d)}</div>${about}<div class="cap">${v.cap ? esc(v.cap) : ""}</div></div>`;
}
function drawCards() {
  const a = LP.state.area;
  $("#kpis").innerHTML = D.cards.filter(c => !c.section).map(c => cardHtml(c, a)).join("");
  $("#kpis2").innerHTML = D.cards.filter(c => c.section).map(c => cardHtml(c, a)).join("");
  const sec = D.cards.find(c => c.section);
  $("#morebelow").innerHTML = sec ? `More below: <a href="#sec2">${esc(sec.section)}</a>` : "";
}

/* ---------- charts ---------- */
function viewFor(ch) {
  const sel = LP.state.sel[ch.id] || {};
  let v = ch.views.find(x => Object.keys(sel).every(k => !x.sel || x.sel[k] === sel[k]));
  return v || ch.views.find(x => !x.sel || x.sel.set === sel.set) || ch.views[0];
}
function initSel(ch) {
  const s = {}; (ch.axes || []).forEach(ax => s[ax.key] = ax.options[0].id); LP.state.sel[ch.id] = s;
}
function drawChart(ch) {
  const host = document.getElementById("chart-" + ch.id);
  const v = viewFor(ch), a = LP.state.area, fm = v.fmt;
  const rows = v.rows, data = v.data.filter(d => d.a === "*" || d.a === a);
  const get = (r, s) => data.find(d => d.r === r && d.s === s);
  const unit = fm === "usd" ? "usd" : fm === "num" ? "num" : "pct";
  let h = `<h2>${esc(ch.title)}${v.byArea ? " <span class='muted' style='font-weight:400'>(" + AREA_LABEL[a].toLowerCase() + ")</span>" : ""}</h2>`;
  if (ch.axes) h += ch.axes.map(ax => `<div class="tiles axis2" data-ax="${ax.key}">${ax.options.map(o => `<button type="button" data-o="${esc(o.id)}" aria-pressed="${LP.state.sel[ch.id][ax.key] === o.id}">${esc(o.label)}</button>`).join("")}</div>`).join("");
  if (v.kind === "stack" || v.segs.length > 1) h += `<div class="legend">${v.segs.map(s => `<span class="lg"><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join("")}</div>`;
  h += `<div class="cwrap">`;
  if (v.kind === "stack") {
    rows.forEach(r => {
      h += `<div class="crow"><span class="cl">${esc(r.label)}</span><span class="cbar">`;
      v.segs.forEach(s => {
        const d = get(r.id, s.id); if (!d || d.v == null) return;
        const tc = ["#FF8E00"].includes(s.color) ? "#000" : "#fff";
        const tip = `${r.label}: ${s.label} ${d.v.toFixed(1)}%${d.m != null ? ", " + rangeTxt(d.v, d.m, "pct") : ""}${d.c != null ? ", about " + num(d.c) + " " + (v.byArea ? "" : "") : ""}`;
        h += `<span class="seg" style="width:${d.v}%;background:${s.color};color:${tc}" title="${esc(tip)}">${d.v >= 6 ? (v.dec === 1 ? d.v.toFixed(1) : Math.round(d.v)) + "%" : ""}</span>`;
      });
      h += `</span></div>`;
    });
  } else {
    let max = 0; data.forEach(d => { if (d.v != null) max = Math.max(max, d.v); if (d.ref != null) max = Math.max(max, d.ref); });
    max = max || 1;
    const care = (v.care || []);
    rows.forEach(r => {
      h += `<div class="grow"><span class="cl">${esc(r.label)}</span><div class="gbars">`;
      v.segs.forEach(s => {
        const d = get(r.id, s.id);
        const wc = care.some(c => c[0] === r.id && c[1] === s.id);
        const sl = v.segs.length > 1 ? s.label + ": " : "";
        if (!d || d.v == null) { h += `<div class="gb"><span class="gw"><span class="gv muted">${esc(sl)}not available</span></span></div>`; return; }
        const tip = `${r.label}${v.segs.length > 1 ? ", " + s.label : ""}: ${fmt(d.v, unit)}${d.m != null ? ", " + rangeTxt(d.v, d.m, unit) : ""}${wc ? ", use with care" : ""}${d.c != null && unit === "pct" ? ". " + num(d.c) + " of " + num(d.b) : ""}`;
        const ref = d.ref != null ? `<span class="refline" style="left:${(d.ref / max * 100).toFixed(1)}%" title="${esc((AREA_LABEL[a]) + " all ages: " + d.ref.toFixed(1) + "%")}"></span>` : "";
        h += `<div class="gb" title="${esc(tip)}"><span class="gw"><span class="gf" style="width:${(d.v / max * 78).toFixed(1)}%;background:${s.color}"></span><span class="gv">${esc(fmt(d.v, unit))}${wc ? " *" : ""}</span>${ref}</span></div>`;
      });
      h += `</div></div>`;
    });
    if (data.some(d => d.ref != null)) h += `<div class="ylab">Dashed line: ${AREA_LABEL[a].toLowerCase()} figure for all ages.</div>`;
  }
  h += `</div>`;
  if (v.caption) h += `<div class="capt">${esc(v.caption)}</div>`;
  if (ch.sub) h += `<div class="ylab">${esc(ch.sub)}</div>`;
  if (ch.note) h += `<div class="ylab">${esc(ch.note)}</div>`;
  host.innerHTML = h;
  host.querySelectorAll(".tiles[data-ax]").forEach(box => box.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    LP.state.sel[ch.id][box.dataset.ax] = b.dataset.o; drawChart(ch);
  }));
}

/* ---------- map ---------- */
const $q = s => document.querySelector(s);
function tipText(g, ms) {
  const t = D.tracts[g], m = meas(ms), v = t.v[ms] || [], unit = m.unit;
  let s = `<b>Tract ${esc(t.n)}</b> (${t.a === "city" ? "Syracuse City" : "Suburbs"})<br>${esc(m.label)}: ${fmt(v[0], unit)}`;
  if (v[1] != null && v[0] != null) s += `<br>${rangeTxt(v[0], v[1], unit)}`;
  if (v[2]) s += ` <i>use with care</i>`;
  if (v[4] != null && v[5] != null && unit === "pct") s += `<br>${num(v[4])} of ${num(v[5])}`;
  if (t.gq) s += `<br>* Many residents live in group housing`;
  if (t.note) s += `<br>&#8224; ${esc(t.note)}`;
  return s;
}
LP.tipText = tipText;
/* Optional map pins (data.json "points": name, address, lat, lon). Only the Access to legal help page has them. Same projection as the tracts. */
const pinXY = p => PROJ([p.lon, p.lat]);
function pinsSvg() {
  if (!D.points || !D.points.length) return "";
  return `<g class="pins">` + D.points.map((p, i) => { const xy = pinXY(p); return `<circle class="pin" data-i="${i}" cx="${xy[0].toFixed(1)}" cy="${xy[1].toFixed(1)}" r="4.5" tabindex="0" aria-label="${esc("Free legal aid office: " + p.name + ", " + p.address)}"></circle>`; }).join("") + `</g>`;
}
function pinTip(i) {
  const xy = pinXY(D.points[i]);
  const near = D.points.filter(p => { const q = pinXY(p); return Math.hypot(q[0] - xy[0], q[1] - xy[1]) < 8; });
  return "<b>Free legal aid office</b>" + near.map(p => `<br>${esc(p.name)}<br>${esc(p.address)}`).join("<br>");
}
LP.pinTip = pinTip;
function drawMap() {
  const ms = LP.state.measure, a = LP.state.area, m = meas(ms), unit = m.unit;
  const ids = D.order.filter(g => inArea(g, a));
  const val = g => (D.tracts[g].v[ms] || [])[0];
  const b = breaks(ids.map(val), unit);
  const svg = $("#mapsvg");
  if (!svg.dataset.built) {
    svg.innerHTML = D.order.map(g => `<path class="tp" data-g="${g}" d="${PATHS[g]}"></path>`).join("") + `<path class="cityline" d="${CITYLINE}"></path>` + pinsSvg();
    svg.dataset.built = 1;
  }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  svg.querySelectorAll(".tp").forEach(p => {
    const g = p.dataset.g, v = D.tracts[g].v[ms] || [], ina = inArea(g, a);
    p.classList.toggle("out", !ina); p.classList.toggle("wc", ina && v[2] === 1); p.classList.toggle("hit", g === LP.state.hit);
    p.style.fill = v[0] == null ? "#ddd" : COLORS[cls(v[0], b)];
    if (ina) { const bb = p.getBBox(); x0 = Math.min(x0, bb.x); y0 = Math.min(y0, bb.y); x1 = Math.max(x1, bb.x + bb.width); y1 = Math.max(y1, bb.y + bb.height); }
  });
  if (a === "County" || x0 > x1) svg.setAttribute("viewBox", "0 0 369 400");
  else { const w = x1 - x0, h = y1 - y0, s = Math.max(w / 369, h / 400) * 1.08, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; svg.setAttribute("viewBox", (cx - 369 * s / 2) + " " + (cy - 400 * s / 2) + " " + 369 * s + " " + 400 * s); }
  const hit = $(".tp.hit", svg); if (hit) hit.parentNode.insertBefore(hit, svg.querySelector(".cityline"));
  const yr = m.year ? ", " + m.year.replace("ACS 5-year ", "").replace(/^(\d{4}) \(/, "(").replace("(", "").replace(")", "") : "";
  $("#maptitle").textContent = m.label.replace(/\s*\(%.*?\)\s*$/, "").replace(/\s*\(%\)\s*$/, "") + " by census tract, " + AREA_LABEL[a].toLowerCase() + (m.year ? ", " + m.year.replace(/^ACS 5-year \d{4} \((.*)\)$/, "$1").replace(/^2020 Census.*/, "2020 Census") : "");
  const cnt = k => ids.filter(g => val(g) != null && cls(val(g), b) === k).length;
  const rng = [`Lowest fifth: under ${rtxt(b[0], unit)}`, `${rtxt(b[0], unit)} to ${rtxt(b[1], unit)}`, `${rtxt(b[1], unit)} to ${rtxt(b[2], unit)}`, `${rtxt(b[2], unit)} to ${rtxt(b[3], unit)}`, `Highest fifth: ${rtxt(b[3], unit)} or more`];
  $("#mlegend").innerHTML = `<b>Tracts split into five equal groups, lowest to highest</b>` + rng.map((r, k) => `<div class="ml"><i style="background:${COLORS[k]}"></i>${r} <span class="muted">(${cnt(k)} tracts)</span></div>`).join("") + `<div class="ml"><i style="background:#ddd"></i>No figure <span class="muted">(${ids.filter(g => val(g) == null).length})</span></div>` + (D.points && D.points.length ? `<div class="ml"><i class="pinkey"></i>Free legal aid office</div>` : "");
  const wc = ids.filter(g => (D.tracts[g].v[ms] || [])[2] === 1).length;
  $("#carenote").textContent = m.has_moe ? `${wc} of ${ids.length} tracts have small survey samples, so their numbers are less certain (shown paler). Hover a tract for details.` : "No likely range is published for this measure; small tracts can be far off. Hover for details.";
  drawRank(ids, ms, m, a);
  find(false);
}
function drawRank(ids, ms, m, a) {
  $("#ranktitle").textContent = "Highest and lowest 10 tracts for " + m.label + ", " + AREA_LABEL[a].toLowerCase();
  const box = $("#rankbox");
  if (!m.rankable) {
    $("#ranknote").textContent = m.has_moe ? "Not shown: too few survey responses to rank tracts fairly." : "Not shown: no likely range is published for this measure, so tracts are not ranked.";
    box.innerHTML = ""; return;
  }
  const el = ids.filter(g => (D.tracts[g].v[ms] || [])[3] === 1 && D.tracts[g].v[ms][0] != null).sort((x, y) => D.tracts[y].v[ms][0] - D.tracts[x].v[ms][0]);
  $("#ranknote").textContent = `Only the ${el.length} tracts with reliable figures; mostly group-housing tracts are left out.`;
  const mx = el.length ? D.tracts[el[0]].v[ms][0] : 1;
  const row = (g, col) => { const t = D.tracts[g], v = t.v[ms][0]; return `<div class="rb"><span class="rl">Tract ${esc(t.n)}${t.gq ? " *" : ""}${t.note ? " &#8224;" : ""}</span><span class="rt"><span class="rf" style="width:${Math.max(2, 120 * v / mx)}px;background:${col}"></span><span class="rv">${fmt(v, m.unit)}</span></span></div>`; };
  box.innerHTML = `<div class="rcol"><div class="rh">Highest 10</div>${el.slice(0, 10).map(g => row(g, "#000E54")).join("")}</div><div class="rcol"><div class="rh">Lowest 10</div>${el.slice(-10).reverse().map(g => row(g, "#F76900")).join("")}</div>`;
}
LP.rankList = (ms, a, n) => {
  const m = meas(ms); if (!m || !m.rankable) return null;
  const el = D.order.filter(g => inArea(g, a) && (D.tracts[g].v[ms] || [])[3] === 1 && D.tracts[g].v[ms][0] != null).sort((x, y) => D.tracts[y].v[ms][0] - D.tracts[x].v[ms][0]);
  return { n: el.length, top: el.slice(0, n), bottom: el.slice(-n).reverse() };
};
function find(scroll) {
  const q = $("#tsearch").value.trim().replace(/^tract\s*/i, "");
  const g = D.order.find(k => D.tracts[k].n === q);
  LP.state.hit = g || null;
  document.querySelectorAll("#mapsvg .tp").forEach(p => p.classList.toggle("hit", p.dataset.g === LP.state.hit));
  const h = $("#mapsvg .tp.hit"); if (h) h.parentNode.insertBefore(h, $("#mapsvg .cityline"));
  $("#findres").innerHTML = q === "" ? '<span class="muted">Type a tract number to see its figures.</span>' : g ? "Find a tract result: " + tipText(g, LP.state.measure).replace(/<br>/g, ". ").replace(/<\/?b>|<\/?i>/g, "") : `<span class="muted">No tract numbered "${esc(q)}". Try a number from the list, for example ${esc(D.tracts[D.order[5]].n)}.</span>`;
}
function wireMap() {
  const svg = $("#mapsvg"), tip = $("#tip");
  svg.addEventListener("mousemove", e => {
    const pin = e.target.closest(".pin"), p = e.target.closest(".tp"); if (!p && !pin) { tip.style.display = "none"; return; }
    const r = $("#mapbox").getBoundingClientRect();
    tip.innerHTML = pin ? pinTip(+pin.dataset.i) : tipText(p.dataset.g, LP.state.measure); tip.style.display = "block";
    tip.style.left = Math.min(e.clientX - r.left + 12, r.width - 230) + "px"; tip.style.top = Math.min(e.clientY - r.top + 12, r.height - 100) + "px";
  });
  svg.addEventListener("mouseleave", () => tip.style.display = "none");
  svg.addEventListener("focusin", e => { const pin = e.target.closest && e.target.closest(".pin"); if (pin) { tip.innerHTML = pinTip(+pin.dataset.i); tip.style.display = "block"; tip.style.left = "12px"; tip.style.top = "12px"; } });
  svg.addEventListener("focusout", () => tip.style.display = "none");
  svg.addEventListener("click", e => { const p = e.target.closest(".tp"); if (p) { $("#tsearch").value = D.tracts[p.dataset.g].n; find(); } });
  $("#msel").addEventListener("change", () => { LP.state.measure = $("#msel").value; drawMap(); });
  $("#tsearch").addEventListener("input", () => find());
}
LP.setMeasure = id => { $("#msel").value = id; LP.state.measure = id; drawMap(); };

/* ---------- footer ---------- */
function drawResources() {
  const R = D.resources; if (!R) return;
  let box = document.getElementById("resources");
  if (!box) { box = document.createElement("section"); box.id = "resources"; $("#foot").parentNode.insertBefore(box, $("#foot")); }
  const item = x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>: ${esc(x.help)}</li>`;
  const row = (k, v) => v ? `<div class="rrow"><b>${k}</b> ${esc(v)}</div>` : "";
  const office = x => `<div class="office"><h3><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a></h3>` + row("Address:", x.address) + `<div class="rrow"><b>Phone:</b> <a href="tel:${esc(x.phone.replace(/[^0-9]/g, ""))}">${esc(x.phone)}</a></div>` + row("Hours:", x.hours) + row("What it handles:", x.handles) + row("Who it serves:", x.serves) + row("How to ask for help:", x.how) +
    (x.not_verified && x.not_verified.length ? `<div class="rrow unv"><b>Could not verify on its website:</b> ${x.not_verified.map(esc).join(" ")}</div>` : "") + `</div>`;
  if (R.items.length && R.items[0].address) {
    box.innerHTML = `<h2 class="sech">${esc(R.title)}</h2><p class="muted" style="font-size:12px;margin:2px 0 6px">${esc(R.intro)}</p>${R.items.map(office).join("")}` +
      (R.private_note ? `<p style="font-size:13px;margin:8px 0">${esc(R.private_note)}</p>` : "") +
      (R.more ? `<p style="font-size:13px;margin:6px 0"><b>More providers:</b> ${item(R.more).replace(/^<li>|<\/li>$/g, "")}</p>` : "") +
      (R.rule ? `<p style="font-size:13px;margin:6px 0"><b>Who qualifies:</b> ${item(R.rule).replace(/^<li>|<\/li>$/g, "")}</p>` : "");
    return;
  }
  box.innerHTML = `<h2>${esc(R.title)}</h2><p class="muted" style="font-size:12px;margin:2px 0 6px">${esc(R.intro)}</p><ul style="font-size:13px;line-height:1.5;padding-left:18px;margin:4px 0">${R.items.map(item).join("")}</ul>` +
    (R.more ? `<p style="font-size:13px;margin:6px 0"><b>More providers:</b> ${item(R.more).replace(/^<li>|<\/li>$/g, "")}</p>` : "") +
    (R.rule ? `<p style="font-size:13px;margin:6px 0"><b>Who qualifies:</b> ${item(R.rule).replace(/^<li>|<\/li>$/g, "")}</p>` : "");
}
function drawFoot() {
  let h = "";
  const fns = D.footnotes || [];
  fns.forEach(f => { h += `<p><b>${esc(f.h)}:</b> ${esc(f.t)}</p>`; });
  if (!fns.some(f => /use with care/i.test(f.h))) h += `<p><b>Use with care:</b> small survey sample, so the true value could be well above or below.</p>`;
  if (D.notes && D.notes.map_note) h += `<p>${esc(D.notes.map_note)}</p>`;
  h += `<p>Likely ranges are survey estimates at 90% confidence. Hover over a card to see its range.</p>`;
  if (D.summary) h += `<p><a class="dl" href="${esc(D.summary)}" download>Download the plain-language summary (Word)</a></p>`;
  $("#foot").innerHTML = h;
}

/* ---------- start ---------- */
async function start() {
  D = LP.data = await (await fetch("data.json")).json();
  const geo = LP.geo = await (await fetch("../assets/tracts.geojson")).json();
  document.title = D.title;
  buildPaths(geo);
  drawHeader();
  $("#charts").innerHTML = D.charts.filter(c => !c.section).map(c => `<section id="chart-${c.id}"></section>`).join("");
  const sec = D.cards.find(c => c.section) || D.charts.find(c => c.section);
  if (sec) { $("#sec2").style.display = ""; $("#sec2title").textContent = sec.section; $("#charts2").innerHTML = D.charts.filter(c => c.section).map(c => `<section id="chart-${c.id}"></section>`).join(""); }
  D.charts.forEach(initSel);
  const sel = $("#msel");
  sel.innerHTML = D.measures.map(m => `<option value="${m.id}">${esc(m.label)}${m.optional ? " (optional)" : ""}</option>`).join("");
  sel.value = LP.state.measure = D.default;
  $("#tlist").innerHTML = D.order.map(g => `<option value="${esc(D.tracts[g].n)}">`).join("");
  if (D.points && D.points.length) {  // this page answers three questions in order: who may need help, can they reach it (cards, then map), where to go
    $("#mapsec").parentNode.insertBefore($("#sec2"), $("#mapsec"));
    const h = document.createElement("h2"); h.className = "sech"; h.textContent = D.heads && D.heads.top || "Who may need free legal help?"; $("#kpis").parentNode.insertBefore(h, $("#kpis"));
  }
  drawResources(); drawFoot(); wireMap(); drawCards(); D.charts.forEach(drawChart);
  if (D.measures.length) drawMap(); else $("#mapsec").style.display = "none";  // small pages have no tract map
  document.dispatchEvent(new Event("lp-ready"));
}
start().catch(e => {
  const local = location.protocol === "file:";
  document.body.insertAdjacentHTML("afterbegin", local
    ? "<p style='padding:16px;max-width:725px;margin:0 auto;font-size:14px'><b>This page needs a web server.</b><br>Open this page through a web server, e.g. run <code>python -m http.server</code> in the site folder and visit http://localhost:8000/" + (document.getElementById("page") ? document.getElementById("page").dataset.slug : "") + "/</p>"
    : "<p style='padding:16px'>Sorry, this page could not load its data.</p>");
  console.error(e);
});
})();
