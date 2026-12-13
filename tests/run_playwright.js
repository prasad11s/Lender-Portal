// Playwright checks. Run: node tests/run_playwright.js   (writes tests/results_playwright.md)
//  1. every page opens with no console errors
//  2. click each area button; card values must equal 4_dashboards/<Domain>/powerbi_checklist.md
//  3. each JS tool is tested against the checklist (tract spot checks), the final CSVs (rankings) and the glossary
//  4. screenshot every page at 725 px into site/_screenshots/ (gitignored)
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const { start } = require("./dev_server");
const ROOT = path.join(__dirname, ".."), PIPE = path.join(ROOT, "..", "..");
const PAGES = [
  ["demographics", "Demographics", "demographics"], ["income", "Income", "income"], ["housing", "Housing", "housing"],
  ["employment", "Employment", "employment"], ["education", "Education", "education"], ["disability", "Disability", "disability"],
  ["health-wellness", "Health_Wellness", "health_wellness"], ["digital-technology", "Digital_Technology", "digital_technology"],
  ["language", "Language", "language"], ["veterans", "Veterans", "veterans"]
];
const AREA_BTN = ["Whole county", "Syracuse City", "Suburbs"];
const out = [], mismatches = [], toolFails = [], notes = [];
let toolPass = 0, cardPass = 0, cardTotal = 0;

// ---- helpers
function csv(file) {
  const t = fs.readFileSync(file, "utf8").replace(/^﻿/, ""); const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n") { row.push(f.replace(/\r$/, "")); rows.push(row); row = []; f = ""; } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  const h = rows.shift(); return rows.filter(r => r.length === h.length).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}
const SKIP = new Set(["the", "of", "and", "with", "in", "to", "a", "speak", "home", "language", "languages", "other", "another", "at", "pct", "people", "households", "adults"]);
const tokens = s => new Set(String(s).toLowerCase().replace(/[^a-z0-9$%+ -]/g, " ").split(/\s+/).filter(w => w.length > 1 && !SKIP.has(w)));
const jac = (a, b) => { const A = tokens(a), B = tokens(b); let i = 0; A.forEach(x => B.has(x) && i++); return i / Math.max(1, A.size + B.size - i); };
const cellMain = s => String(s).replace(/\s*\(.*$/, "").trim();
const cellMoe = s => { const m = String(s).match(/plus or minus\s*\$?([\d,.]+)/); return m ? m[1].replace(/,/g, "") : null; };

const _csvCache = {}; const csvRows = f => _csvCache[f] || (_csvCache[f] = csv(path.join(PIPE, "3_data_final", f, `${f}_map_measures.csv`)));
function parseChecklist(file) {
  const md = fs.readFileSync(file, "utf8").split("\n"); const res = { cards: [], spots: [] };
  let sec = "", tract = null, hdr = null;
  for (let i = 0; i < md.length; i++) {
    const l = md[i];
    if (/^## /.test(l)) { sec = l; tract = null; hdr = null; continue; }
    const th = l.match(/^### Census Tract ([\d.]+) /); if (th) { tract = th[1]; continue; }
    if (!/^\|/.test(l) || /^\|[-| ]+\|$/.test(l)) continue;
    const cells = l.split("|").slice(1, -1).map(s => s.trim());
    if (/^## (KPI cards|Cards?)\b/.test(sec) && !hdr0(cells)) {
      if (cells.length >= 4 && !/^(Measure|Dropdown)/.test(cells[0])) res.cards.push({ label: cells[0].replace(/^\d+\.\s*/, ""), vals: cells.slice(1, 4) });
    }
    if (tract && cells.length >= 5 && !/^Dropdown/.test(cells[0])) res.spots.push({ tract, measure: cells[0], value: cells[1], margin: cells[2], care: cells[4] });
    if (/^\| Tract \|/.test(l)) hdr = cells;
    else if (hdr && cells[0] && /^Census Tract/.test(cells[0])) hdr.slice(1).forEach((h, k) => res.spots.push({ tract: cells[0].replace(/^Census Tract\s*/, ""), measure: h, value: cells[k + 1], margin: null, care: null }));
  }
  return res;
  function hdr0(c) { return /^Card$/.test(c[0]) && true || /^Measure$/.test(c[0]); }
}
const norm = s => String(s).replace(/\s+/g, " ").trim().toLowerCase();

(async () => {
  const srv = await start(); const br = await chromium.launch();
  fs.mkdirSync(path.join(ROOT, "_screenshots"), { recursive: true });
  for (const [slug, dash, folder] of PAGES) {
    const pg = await br.newPage({ viewport: { width: 725, height: 900 } }); const errs = [];
    pg.on("console", m => m.type() === "error" && errs.push(m.text())); pg.on("pageerror", e => errs.push(String(e)));
    await pg.goto(`${srv.base}/${slug}/`); await pg.waitForSelector(".card"); await pg.waitForFunction(() => window.LP && LP.tools);
    out.push(`\n## ${slug}\n- opens, console errors: ${errs.length ? errs.join("; ") : "none"}`);
    const cl = parseChecklist(path.join(PIPE, "4_dashboards", dash, "powerbi_checklist.md"));
    // ---- cards per area
    const pageCards = {};
    for (let ai = 0; ai < 3; ai++) {
      await pg.click(`#areabtns button >> nth=${ai}`);
      pageCards[ai] = await pg.$$eval(".card", els => els.map(e => ({ label: e.querySelector(".lab").textContent, num: e.querySelector(".num").textContent, tip: e.getAttribute("title") || "", cap: e.querySelector(".cap").textContent })));
    }
    const unmatchedRows = new Set(cl.cards.map((c, i) => i));
    pageCards[0].forEach((c, k) => {
      let best = -1, bs = 0; cl.cards.forEach((r, i) => { const s = jac(c.label, r.label); if (s > bs) { bs = s; best = i; } });
      if (best < 0 || bs < 0.34) { mismatches.push(`${slug}: card "${c.label}" has no matching row in the checklist`); return; }
      unmatchedRows.delete(best); const row = cl.cards[best];
      for (let ai = 0; ai < 3; ai++) {
        cardTotal++;
        const want = cellMain(row.vals[ai]), got = pageCards[ai][k].num.trim(), wm = cellMoe(row.vals[ai]);
        const nums = x => (String(x).replace(/\(.*$/, "").match(/\$?[\d,]+(\.\d+)?%?/g) || []).join("|");
        const okv = norm(want) === norm(got) || (nums(want) && (nums(got) === nums(want) || nums(got).split("|").includes(nums(want)))) || (/no suburbs figure/.test(want) && /no suburbs figure/i.test(got));
        const okm = wm == null || pageCards[ai][k].tip.replace(/,/g, "").includes("plus or minus " + (wm.startsWith("$") ? wm : "")) || pageCards[ai][k].tip.replace(/[,$]/g, "").includes("plus or minus " + wm);
        if (okv && okm) cardPass++; else mismatches.push(`${slug}: card "${c.label}" (${AREA_BTN[ai]}): page shows "${got}"${okm ? "" : " (margin differs from checklist " + wm + ")"}, checklist says "${row.vals[ai]}"`);
      }
    });
    if (unmatchedRows.size) notes.push(`${slug}: checklist rows with no card on the page (informational): ${[...unmatchedRows].map(i => cl.cards[i].label).join("; ")}`);
    out.push(`- cards compared against checklist for 3 areas`);
    // ---- tools vs checklist tract spot checks
    const meas = await pg.evaluate(() => LP.data.measures.map(m => ({ id: m.id, label: m.label })));
    let spotN = 0, spotSkip = 0;
    for (const sp of cl.spots) {
      let best = null, bs = 0; meas.forEach(m => { const s = jac(sp.measure, m.label); if (s > bs) { bs = s; best = m; } });
      if (!best || bs < 0.55) { spotSkip++; continue; }
      const r = await pg.evaluate(([t, m]) => LP.tools.run("get_tract_value", { tract: t, measure: m }), [sp.tract, best.id]);
      spotN++;
      const wv = cellMain(sp.value), wm = sp.margin && cellMoe(sp.margin);
      const rv = String(r.value || "").replace(" minutes", " min");
      let ok = r && r.value && (norm(rv) === norm(wv) || (/blank|no data|no figure|not available/i.test(wv) && /no figure/.test(r.value || "")));
      if (ok && wm) ok = String(r.margin_of_error).replace(/[,$]/g, "").includes(wm);
      if (ok && sp.care && !/no data/i.test(sp.care)) ok = (/^yes/i.test(sp.care)) === /^yes/.test(r.use_with_care || "");
      // tool must equal the final CSV exactly; a checklist difference is then a checklist/file mismatch
      const row = csvRows(folder).find(x => x.measure === best.id && x.census_tract.replace(/^Census Tract\s*/, "") === sp.tract);
      let csvOk = true;
      if (row && row.value !== "") {
        const unit = best.id.endsWith("_usd") ? 0 : 1, num = x => parseFloat(String(x).replace(/[^0-9.\-]/g, ""));
        csvOk = Math.abs(num(r.value) - (+row.value)) < (unit ? 0.051 : 0.51);
        if (row.moe !== "" && r.margin_of_error !== "none published") csvOk = csvOk && Math.abs(num(r.margin_of_error) - (+row.moe)) < (unit ? 0.051 : 0.51);
        if (row.cv_flag) csvOk = csvOk && ((row.cv_flag === "use with care") === /^yes/.test(r.use_with_care));
      }
      if (!csvOk) toolFails.push(`${slug}: get_tract_value(${sp.tract}, ${best.label}) differs from the final CSV: ${JSON.stringify(r).slice(0, 180)}`);
      else toolPass++;
      if (!ok && csvOk) mismatches.push(`${slug}: tract ${sp.tract}, ${best.label}: checklist says ${sp.value} / ${sp.margin || "-"} / care ${sp.care || "-"}; final CSV and page say ${r.value} / ${r.margin_of_error} / care ${r.use_with_care}`);
    }
    out.push(`- get_tract_value vs checklist spot checks: ${spotN} compared, ${spotSkip} rows skipped (measure not on the map)`);
    // ---- rankings vs CSV
    const mm = csv(path.join(PIPE, "3_data_final", folder, `${folder}_map_measures.csv`));
    const ms = await pg.evaluate(() => LP.data.measures.map(m => ({ id: m.id, rankable: m.rankable, label: m.label })));
    for (const m of ms) {
      const r = await pg.evaluate(id => LP.tools.run("top_bottom", { measure: id, n: 50 }), m.id);
      const rows = mm.filter(x => x.measure === m.id && x.rank_eligible === "1");
      if (!m.rankable) {
        if (r.rankable === false && r.reason && rows.length === 0) toolPass++; else toolFails.push(`${slug}: top_bottom(${m.id}) should refuse (not rankable)`);
        continue;
      }
      const wantTop = rows.filter(x => +x.rank_high >= 1 && +x.rank_high <= 10).sort((a, b) => a.rank_high - b.rank_high).map(x => x.census_tract.replace(/^Census Tract\s*/, ""));
      const gotTop = (r.highest || []).map(x => x.tract);
      if (r.highest && r.highest.length === 10 && JSON.stringify(wantTop) === JSON.stringify(gotTop)) toolPass++; else toolFails.push(`${slug}: top_bottom(${m.id}) highest ${gotTop.join(",")} vs CSV ${wantTop.join(",")}`);
    }
    out.push(`- top_bottom checked against rank_eligible/rank_high in the final CSVs for ${ms.length} measures (n capped at 10)`);
    // ---- other tools
    const T = async (name, args) => pg.evaluate(([n, a]) => LP.tools.run(n, a), [name, args]);
    const check = (cond, msg) => { if (cond) toolPass++; else toolFails.push(`${slug}: ${msg}`); };
    const first = meas[0];
    const area = await T("get_area_values", { measure: first.id });
    check(area.values && area.values["Whole county"] && area.year, `get_area_values(${first.id}) missing county value or year`);
    const fm = await T("find_measure", { words: first.label.toLowerCase().replace(/\(.*\)/, "") });
    check(fm.matches && fm.matches.some(x => x.measure === first.id), `find_measure did not return ${first.id}`);
    const g0 = await pg.evaluate(() => LP.data.glossary_keys[0]);
    const gl = await T("explain", { term: g0 ? g0.replace(/_/g, " ") : "zzzz" });
    check(!!gl.meaning, `explain("${g0}") returned no definition`);
    check((await T("explain", { term: "quantum banana" })).error, "explain should say it has no definition for an unknown term");
    check((await T("get_tract_value", { tract: "99999", measure: first.id })).error, "get_tract_value should refuse an unknown tract");
    check((await T("get_area_values", { measure: "zzzz qqqq" })).error, "get_area_values should refuse an unknown measure");
    const mc = await T("make_chart", { kind: "map", measure: first.id });
    check(mc.drawn && mc.spec.kind === "map", "make_chart map failed");
    const bc = await T("make_chart", { kind: "bar", measure: first.id, areas: ["city", "suburbs"] });
    check(bc.drawn && bc.spec.values.length <= 2, "make_chart bar failed");
    await pg.screenshot({ path: path.join(ROOT, "_screenshots", slug + ".png"), fullPage: true });
    await pg.close();
  }
  await br.close(); srv.close();
  const md = [`# Playwright results`, `Run: ${new Date().toISOString()}`, ``,
    `- Card values: ${cardPass} of ${cardTotal} (card x area) match the Power BI checklists`,
    `- Tool checks: ${toolPass} passed, ${toolFails.length} failed`, ``, `## Checklist mismatches (${mismatches.length})`, ...mismatches.map(x => "- " + x), ``,
    `## Tool failures (${toolFails.length})`, ...toolFails.map(x => "- " + x), ``, `## Notes`, ...notes.map(x => "- " + x), ...out].join("\n");
  fs.writeFileSync(path.join(__dirname, "results_playwright.md"), md);
  console.log(md.split("\n").slice(0, 3 + 4 + mismatches.length + toolFails.length + 6).join("\n"));
  process.exit(0);
})();
