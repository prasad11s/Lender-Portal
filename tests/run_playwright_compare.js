// Checks for the "Connecting the topics" page (public/compare). Expected values are recomputed here from the final
// cross_topic CSVs, not read from the page data. Run: node tests/run_playwright_compare.js (writes tests/results_playwright_compare.md)
const { chromium } = require("playwright"); const fs = require("fs"), path = require("path"); const { start } = require("./dev_server");
const ROOT = path.join(__dirname, ".."), PIPE = path.join(ROOT, "..", "..");
function csv(file) { const t = fs.readFileSync(file, "utf8").replace(/^\ufeff/, ""); const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; } else if (c !== "\r") f += c; }
  if (f || row.length) { row.push(f); rows.push(row); } const h = rows.shift(); return rows.filter(r => r.length === h.length).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); }
const CT = p => path.join(PIPE, "3_data_final", "cross_topic", p);
const out = [], fails = []; let pass = 0;
const ok = (c, label) => { if (c) pass++; else fails.push(label); out.push(`- ${c ? "Pass" : "FAIL"} | ${label}`); };
(async () => {
  const srv = await start(); const br = await chromium.launch();
  const T = csv(CT("cross_topic_tracts.csv")), P = csv(CT("cross_topic_pairs.csv")), H = csv(CT("cross_topic_harder_on_both.csv")), M = JSON.parse(fs.readFileSync(CT("measures.json"), "utf8")).measures;
  const pg = await br.newPage({ viewport: { width: 725, height: 900 } }); const errs = [];
  pg.on("console", m => m.type() === "error" && errs.push(m.text())); pg.on("pageerror", e => errs.push(String(e)));
  await pg.goto(`${srv.base}/compare/`); await pg.waitForSelector("circle.dot");
  ok(errs.length === 0, `opens with no console errors ${errs.join("; ")}`);
  ok(M.length === 12 && (await pg.$$eval("#xsel option", o => o.length)) === 12 && (await pg.$$eval("#ysel option", o => o.length)) === 12, "two dropdowns with the 12 measures");
  ok(await pg.inputValue("#xsel") === "median_household_income_usd" && await pg.inputValue("#ysel") === "bachelors_or_higher_pct", "default pair: median household income vs bachelor's degree or higher");
  ok(await pg.$("#assistant") === null && !(await pg.content()).includes("assistant.js"), "no assistant on this page");
  const sent = (x, y) => P.find(r => r.x === x && r.y === y);
  // default pair, recomputed from CSV
  const x = "median_household_income_usd", y = "bachelors_or_higher_pct", pr = sent(x, y);
  const claim = await pg.textContent("#claim");
  ok(claim.includes(pr.sentence) && claim.includes("Moving together does not mean one causes the other.") && /rho \+0\.\d\d, \d+ tracts/.test(claim), `sentence for the default pair: ${claim.slice(0, 120)}`);
  const both = T.filter(r => r[x] !== "" && r[y] !== ""), use = both.filter(r => r[x + "_usable"] === "1" && r[y + "_usable"] === "1");
  ok(use.length === +pr.n, `n in the sentence (${pr.n}) = tracts usable on both in the CSV (${use.length})`);
  const dots = await pg.$$eval("circle.dot", e => e.map(c => [c.getAttribute("fill"), c.getAttribute("stroke")]));
  ok(dots.length === both.length, `${dots.length} dots = tracts with both values (${both.length})`);
  ok(dots.filter(d => d[0] !== "#fff").length === use.length && dots.filter(d => d[0] === "#fff").length === both.length - use.length, `${use.length} filled dots (used) and ${both.length - use.length} hollow dots (left out)`);
  const city = use.filter(r => r.syracuse_label === "Syracuse City").length;
  ok(dots.filter(d => d[0] === "#F76900").length === city && dots.filter(d => d[0] === "#2B72D7").length === use.length - city, `filled dots: ${city} orange Syracuse City, ${use.length - city} blue suburbs`);
  ok(T.filter(r => r[x + "_status"] === "use with care" || r[y + "_status"] === "use with care").every(r => r[x + "_usable"] !== "1" || r[y + "_usable"] !== "1"), "no use-with-care tract is counted as used");
  const hr = H.find(r => r.x === x && r.y === y), hl = hr.tracts.split(";");
  const hlist = await pg.textContent("#hardlist"); ok(hl.every(t => hlist.includes(t)) && (await pg.textContent("#hardtitle")).includes(`${hr.n_tracts} tracts`), `harder on both list shows the ${hr.n_tracts} CSV tracts: ${hr.tracts}`);
  const fills = await pg.$$eval("#mapsvg .tp", e => e.filter(p => p.style.fill === "rgb(0, 14, 84)").length); ok(fills === +hr.n_tracts, `map highlights ${fills} tracts (CSV ${hr.n_tracts})`);
  ok(await pg.$$eval("circle[stroke-width='2'][r='7.5']", e => e.length) === +hr.n_tracts, "each harder-on-both tract has a ring on the dot chart");
  // hover
  await pg.hover("circle.dot >> nth=3", { force: true }); const tip = await pg.textContent("#dtip"); ok(/Tract/.test(tip) && /Median household income: \$/.test(tip) && /Share of adults/.test(tip) && /probably between/.test(tip), `hover shows tract, both values and likely ranges (${tip.slice(0, 90)})`);
  // all 132 pairs: sentence and counts
  let bad = [];
  for (const r of P) {
    await pg.selectOption("#xsel", r.x); await pg.selectOption("#ysel", r.y);
    const c = await pg.textContent("#claim"); const mx = M.find(m => m.id === r.x), my = M.find(m => m.id === r.y);
    const u = T.filter(t => t[r.x] !== "" && t[r.y] !== "" && t[r.x + "_usable"] === "1" && t[r.y + "_usable"] === "1").length;
    const filled = await pg.$$eval("circle.dot", e => e.filter(c => c.getAttribute("fill") !== "#fff").length);
    const hh = H.find(h => h.x === r.x && h.y === r.y), listed = await pg.textContent("#hardlist");
    const dirOk = hh ? (await pg.textContent("#hardtitle")).includes(`${hh.n_tracts} tract`) : listed.startsWith("Not shown for this pair");
    if (!c.includes(r.sentence) || +r.n !== u || filled !== u || !dirOk) bad.push(r.x + "|" + r.y);
  }
  ok(bad.length === 0, `all 132 ordered pairs: sentence = CSV, n = usable tracts = filled dots, harder list or 'not shown' note ${bad.slice(0, 3).join(", ")}`);
  // no-direction pair
  await pg.selectOption("#xsel", "people_of_color_pct"); await pg.selectOption("#ysel", "median_household_income_usd");
  ok(await pg.isHidden("#mapwrap") && (await pg.textContent("#hardlist")).includes("describes who lives in a tract, not a hardship"), "a measure with no harder end: no harder-on-both list and no map highlight");
  // same measure chosen twice is avoided
  await pg.selectOption("#xsel", "median_household_income_usd"); ok(await pg.inputValue("#xsel") !== await pg.inputValue("#ysel"), "choosing the same measure twice moves the other dropdown");
  // no margin note
  await pg.selectOption("#xsel", "uninsured_pct"); await pg.selectOption("#ysel", "no_internet_hh_pct"); ok((await pg.textContent("#margnote")).includes("No tract margins of error are published"), "pair with no tract margins says so");
  const ft = await pg.textContent("#foot"); ok(ft.includes("Years differ by page") && ft.includes("2019 to 2023") && ft.includes("43.01") && ft.includes("90% confidence") && ft.includes("gives no advice"), "footnotes: years differ, survey margins, group housing, method");
  const body = await pg.textContent("body"); ok(!/\b(causes?d?|because|leads to)\b/i.test(body.replace(/does not mean one causes the other/g, "").replace(/not why they exist/g, "").replace(/does not show what causes what/g, "")), "no causal wording on the page");
  // index and size
  const idx = fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8"); ok(idx.includes('href="/compare/"'), "listed on the index page");
  const meas = await pg.evaluate(() => Math.max(document.documentElement.scrollHeight)); ok(meas < 2000, `page height ${meas}px fits the 2000 px iframe`);
  await pg.close(); await br.close(); srv.close();
  fs.writeFileSync(path.join(__dirname, "results_playwright_compare.md"), `# Playwright checks: Connecting the topics (17 Dec 2026)\n\n${pass} passed, ${fails.length} failed.\n${out.join("\n")}\n`);
  console.log(`${pass} passed, ${fails.length} failed`); fails.forEach(f => console.log("FAIL:", f)); process.exit(fails.length ? 1 : 0);
})();
