// Checks for the three topic pages added on 15 Dec 2026 (labor-entrepreneurship, arts-culture, legal-services)
// plus the stories and volunteering pages. Run: node tests/run_playwright_new.js   (writes tests/results_playwright_new.md)
// The expected card numbers are recomputed here from the final CSVs, not read from the page data.
const { chromium } = require("playwright"); const fs = require("fs"), path = require("path"); const { start } = require("./dev_server");
const ROOT = path.join(__dirname, ".."), PIPE = path.join(ROOT, "..", "..");
function csv(file) { const t = fs.readFileSync(file, "utf8").replace(/^\ufeff/, ""); const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n") { row.push(f.replace(/\r$/, "")); rows.push(row); row = []; f = ""; } else f += c; }
  if (f || row.length) { row.push(f); rows.push(row); } const h = rows.shift(); return rows.filter(r => r.length === h.length).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); }
const fin = (d, n) => csv(path.join(PIPE, "3_data_final", d, `${d}_${n}.csv`));
const pct = (x, nd) => (Math.round((+x + 1e-9) * 10 ** nd) / 10 ** nd).toFixed(nd) + "%";
const AREAS = [["County", "Whole county"], ["Syracuse City", "Syracuse City"], ["Suburban", "Suburbs"]];
const out = [], fails = []; let pass = 0;
const ok = (c, label) => { if (c) pass++; else { fails.push(label); } out.push(`- ${c ? "Pass" : "FAIL"} | ${label}`); };
(async () => {
  const srv = await start(); const br = await chromium.launch(); fs.mkdirSync(path.join(ROOT, "_screenshots"), { recursive: true });
  const pages = [["labor-entrepreneurship", "labor_entrepreneurship"], ["arts-culture", "arts_culture"], ["legal-services", "legal_services"]];
  for (const [slug, dom] of pages) {
    const pg = await br.newPage({ viewport: { width: 725, height: 900 } }); const errs = [];
    pg.on("console", m => m.type() === "error" && errs.push(m.text())); pg.on("pageerror", e => errs.push(String(e)));
    await pg.goto(`${srv.base}/${slug}/`); await pg.waitForSelector(".card"); await pg.waitForFunction(() => window.LP && LP.tools);
    out.push(`\n## ${slug}`); ok(errs.length === 0, `opens with no console errors ${errs.join("; ")}`);
    const ar = Object.fromEntries(fin(dom, "areas").map(r => [r.area, r]));
    // expected card numbers from the CSVs
    const exp = {};
    if (dom === "labor_entrepreneurship") {
      const li = fin(dom, "long_industry");
      for (const [a] of AREAS) exp[a] = [pct(ar[a].self_employed_share_pct, 1), pct(ar[a].private_company_share_pct, 1), pct(ar[a].nonprofit_share_pct, 1), pct(ar[a].government_share_pct, 1), pct(ar[a].private_sector_share_pct, 1), pct(li.find(r => r.area === a && r.category.startsWith("Education"))?.share_pct, 1)];
    } else if (dom === "legal_services") {
      for (const [a] of AREAS) exp[a] = [pct(ar[a].likely_eligible_share_pct, 1), pct(ar[a].limited_english_households_pct, 1), pct(ar[a].disability_pct, 1), pct(ar[a].no_vehicle_households_pct, 1), (+ar[a].miles_to_legal_aid_mi).toFixed(1) + " miles"];
    } else {
      const cp = Object.fromEntries(fin(dom, "compare").map(r => [r.place, r])); const nd = x => (+x >= 1 ? 1 : 2);
      for (const [a] of AREAS) exp[a] = [pct(cp[a].share_pct, nd(cp[a].share_pct)), Math.round(+cp[a].count).toLocaleString("en-US"), pct(cp["New York"].share_pct, nd(cp["New York"].share_pct)), pct(cp["United States"].share_pct, nd(cp["United States"].share_pct))];
    }
    for (let ai = 0; ai < 3; ai++) {
      await pg.click(`#areabtns button >> nth=${ai}`);
      const nums = await pg.$$eval(".card", els => els.map(e => e.querySelector(".num").textContent.trim()));
      ok(JSON.stringify(nums) === JSON.stringify(exp[AREAS[ai][0]]), `${AREAS[ai][1]}: card numbers ${nums.join(" | ")} = CSV ${exp[AREAS[ai][0]].join(" | ")}`);
    }
    const D = await pg.evaluate(() => ({ m: LP.data.measures.length, ch: LP.data.charts.length, c: LP.data.cards.length, sec: LP.data.cards.filter(x => x.section).length, map: getComputedStyle(document.getElementById("mapsec")).display }));
    if (dom === "labor_entrepreneurship") {
      ok(D.m === 4 && D.map !== "none", "tract map present with 4 measures"); ok(D.sec === 2 && await pg.isVisible("#sec2title"), "Private sector section shows 2 cards and the industry chart");
      ok((await pg.textContent("#sec2title")) === "Private sector", "section is titled Private sector");
      ok(await pg.locator("#msel").inputValue() === "self_employed_share_pct", "map defaults to self-employed share");
      const care = await pg.evaluate(() => LP.data.measures.find(m => m.id === "self_employed_share_pct").rankable);
      ok(care === false, "self-employed share is not ranked (too few reliable tracts)");
      const mm = fin(dom, "map_measures"); const rk = r => mm.filter(x => x.measure === r && x.rank_eligible === "1").sort((a, b) => +a.rank_high - +b.rank_high);
      for (const m of ["private_company_share_pct", "government_share_pct", "nonprofit_share_pct"]) {
        const r = await pg.evaluate(id => LP.tools.run("top_bottom", { measure: id, n: 10 }), m); const want = rk(m);
        ok(r.rankable === true && r.highest.length === 10 && r.highest[0].tract === want[0].census_tract.replace("Census Tract ", "") && r.lowest.length === 10, `top 10 and bottom 10 for ${m} (reliable tracts only: ${want.length})`);
        ok(want.every(x => x.cv_flag === "ok"), `${m}: every ranked tract has a reliable figure`);
      }
      const r1 = await pg.evaluate(() => LP.tools.run("top_bottom", { measure: "self_employed_share_pct", n: 10 })); ok(r1.rankable === false, "assistant is told self-employed share cannot be ranked");
      const t1 = fin(dom, "tracts").find(r => r.census_tract === "Census Tract 52"); const tv = await pg.evaluate(() => LP.tools.run("get_tract_value", { tract: "52", measure: "self_employed_share_pct" }));
      ok(tv && JSON.stringify(tv).includes(pct(t1.self_employed_share_pct, 1)), `tract 52 self-employed share ${pct(t1.self_employed_share_pct, 1)} matches CSV`);
    } else if (dom === "legal_services") {
      const dis = Object.fromEntries(csv(path.join(PIPE, "3_data_final", "disability", "disability_areas.csv")).map(r => [r.area, r]));
      for (const [a] of AREAS) ok(pct(dis[a].disability_pct, 1) === pct(ar[a].disability_pct, 1), `${a}: disability card ${pct(ar[a].disability_pct, 1)} equals the Disability page figure`);
      ok(D.m === 5 && D.map !== "none", "tract map present with 5 measures"); ok(D.ch === 3, "three charts (two income limits, poverty by race, limited English by language)");
      ok(D.sec === 2 && (await pg.textContent("#sec2title")) === "Can people reach free legal help?", "reaching-help section shows the no-vehicle and distance cards");
      ok(await pg.locator("#msel").inputValue() === "likely_eligible_share_pct", "map defaults to the likely eligible share");
      const rkb = await pg.evaluate(() => Object.fromEntries(LP.data.measures.map(m => [m.id, m.rankable])));
      ok(rkb.likely_eligible_share_pct === true && rkb.disability_pct === true && rkb.limited_english_households_pct === false, "ranking only where reliable (eligible yes, disability yes, limited English no)");
      const mm = fin(dom, "map_measures").filter(x => x.measure === "likely_eligible_share_pct" && x.rank_eligible === "1").sort((a, b) => +a.rank_high - +b.rank_high);
      const tb = await pg.evaluate(() => LP.tools.run("top_bottom", { measure: "likely_eligible_share_pct", n: 10 }));
      ok(tb.rankable === true && tb.highest.length === 10 && tb.lowest.length === 10 && tb.highest[0].tract === mm[0].census_tract.replace("Census Tract ", "") && mm.every(x => x.cv_flag === "ok"), `top 10 and bottom 10 only from ${mm.length} reliable tracts`);
      const links = await pg.$$eval("#resources a", as => as.map(a => a.href)); ok(links.some(h => h.includes("lscny.org")) && links.some(h => h.includes("hlalaw.org")) && links.length >= 3, `provider list with ${links.length} links: ${links.join(", ")}`);
      const body = await pg.textContent("body"); ok(body.includes("These figures show who is likely to need or qualify for free legal help. They do not count who uses legal services."), "page carries the 'likely to need or qualify' note");
      const kt = await pg.textContent("#kpis"); ok(!/\d\.\d\d%/.test(kt) && /About \d+\.\d out of every 100/.test(kt), "cards show one decimal everywhere");
      const order = await pg.$$eval("#kpis, #sec2, #mapsec, #resources", els => els.map(e => e.id)); ok(JSON.stringify(order) === JSON.stringify(["kpis", "sec2", "mapsec", "resources"]), `page order: who may need help, reaching help, map, where to go (${order.join(" > ")})`);
      const cids = await pg.evaluate(() => LP.data.charts.map(c => c.id)); ok(JSON.stringify(cids) === JSON.stringify(["limits", "race", "language"]), `charts: ${cids.join(", ")} (no compare chart, no law-office chart)`);
      const lim = fin(dom, "income_limits"), vals = await pg.evaluate(() => Object.fromEntries(LP.data.charts[0].views[0].data.map(d => [d.r + "|" + d.s, d.v])));
      ok(lim.every(r => Math.abs(vals[r.limit_id + "|" + r.area] - +r.share_pct) < 1e-4), "income-limit bars equal the CSV (6 values)");
      const rcs = fin(dom, "race_poverty").filter(r => ["County", "Syracuse City", "Suburban"].includes(r.place)), rv = await pg.evaluate(() => LP.data.charts[1].views[0].data.map(d => [d.r, d.s, d.v]));
      ok(rv.length === 9 && rcs.every(r => Math.abs(rv.find(x => x[0] === r.group && x[1] === r.place)[2] - +r.share_pct) < 1e-4), "race bars equal the CSV (3 groups x city, suburbs, county; no state or U.S. bars)");
      const rtxt = await pg.textContent("#chart-race"); ok(rtxt.includes("poverty line itself (100%), not 125%") && rtxt.includes("White (not Hispanic)") && rtxt.includes("Black (any ethnicity)") && rtxt.includes("Hispanic or Latino") && (await pg.$$eval("#chart-race .gv", e => e.filter(x => x.textContent.includes("*")).length)) === 2, "race chart names the 100% line, uses the agreed labels and flags 2 use-with-care bars");
      const rt = await pg.textContent("#chart-race"); ok(rt.includes("Who qualifies for free legal aid on income alone, by race and ethnicity, 2020 to 2024") && rt.indexOf("so these shares are a minimum.") > -1 && rt.indexOf("so these shares are a minimum.") < rt.indexOf("poverty line itself (100%)"), "race chart: new title, minimum caption first, then the 100% vs 125% note");
      const lg = fin(dom, "language_households").filter(r => r.area !== "Suburban"), lv = await pg.evaluate(() => LP.data.charts[2].views[0]);
      ok(lv.rows.length === 4 && lv.segs.map(x => x.id).join() === "County,Syracuse City" && lg.every(r => Math.abs(lv.data.find(d => d.r === r.language && d.s === r.area).v - +r.share_of_lep_pct) < 1e-4), "language chart: 4 groups, county and city only, bars = share of limited English households (CSV)");
      const lt = await pg.textContent("#chart-language"); ok(lt.includes("Which languages limited-English households speak, 2020 to 2024") && lt.includes("Shows which languages legal help may need interpreters or translated forms for.") && !lt.includes("Suburbs") && lt.includes("1,352") && lt.includes("(total 4,968 households)"), "language chart: new title, interpreter caption, counts, no Suburbs");
      const pins = await pg.$$eval("#mapsvg .pin", els => els.map(e => [+e.getAttribute("cx"), +e.getAttribute("cy")])); ok(pins.length === 2 && pins.every(p => p[0] > 0 && p[0] < 369 && p[1] > 0 && p[1] < 400), `2 pins inside the map (${pins.map(p => p.map(v => v.toFixed(0)).join(",")).join(" | ")})`);
      ok(((await pg.textContent("#mlegend")).includes("Free legal aid office")), "map legend has 'Free legal aid office'");
      await pg.hover("#mapsvg .pin >> nth=0", { force: true }); const ptx = await pg.textContent("#tip"); ok(ptx.includes("Legal Services of Central New York") && ptx.includes("221 South Warren Street"), `pin hover shows name and address (${ptx.slice(0, 80)})`);
      const ctip = await pg.$$eval(".card", els => els.slice(0, 4).map(e => e.title)); ok(ctip.every(t => t.includes("New York State: ") && t.includes("United States: ")), "first 4 cards' hover text has the New York and U.S. figures");
      const rtxt2 = await pg.textContent("#resources"); ok(["221 South Warren Street", "351 South Warren Street", "(315) 703-6500", "(315) 422-8191", "Could not verify", "266 private law offices with about 1,886 staff (BLS, 2024); most serve paying clients."].every(t => rtxt2.includes(t)), "resources list shows both offices with address, phone, unverified notes and the private law office sentence");
      ok(!(await pg.textContent("body")).includes("law offices per 10,000"), "no law-offices-per-10,000 chart");
      const gj = await pg.evaluate(() => LP.data.points.length); ok(gj === 2, "data.json has 2 points");
    } else {
      ok(D.m === 0 && D.map === "none", "no tract map (section hidden)"); ok(D.ch === 2, "two charts (comparison, arts places)");
      ok((await pg.textContent("#charts")).includes("too small to map"), "page says tract counts are too small to map");
    }
    const av = await pg.evaluate(() => { const c = LP.data.cards[0]; return LP.tools.run("get_area_values", { measure: c.id }); });
    ok(av && av.values && Object.keys(av.values).length >= 3 && av.error === undefined, "assistant tool get_area_values reads the first card from data.json");
    const g = await pg.evaluate(() => LP.data.glossary_keys.length); ok(g >= 2, `glossary has ${g} entries for this page`);
    await pg.screenshot({ path: path.join(ROOT, "_screenshots", slug + ".png"), fullPage: true });
    // chat loop with the fake model
    await pg.fill("#askq", dom === "labor_entrepreneurship" ? "self employed workers" : dom === "arts_culture" ? "arts workers" : "people below 125% of the poverty line"); await pg.click("#askbtn");
    await pg.waitForFunction(() => document.querySelectorAll(".msg.a").length && !/Looking/.test(document.querySelector(".msg.a").textContent), null, { timeout: 20000 });
    const ans = await pg.textContent(".msg.a"); ok(/county/i.test(ans) && /\d/.test(ans), `assistant answer uses the page data: "${ans.slice(0, 110)}"`);
    await pg.close();
  }
  for (const slug of ["volunteerism"]) {
    const pg = await br.newPage({ viewport: { width: 725, height: 900 } }); const errs = []; pg.on("console", m => m.type() === "error" && errs.push(m.text())); pg.on("pageerror", e => errs.push(String(e)));
    await pg.goto(`${srv.base}/${slug}/`); await pg.waitForTimeout(400); out.push(`\n## ${slug}`); ok(errs.length === 0, "opens with no console errors");
    ok(await pg.locator(".card").count() === 2 && (await pg.textContent("body")).includes("No local figures are published"), "2 U.S. cards and the 'No local figures are published' note");
    await pg.close();
  }
  await br.close(); srv.close();
  fs.writeFileSync(path.join(__dirname, "results_playwright_new.md"), `# Playwright checks: new topic pages (15 Dec 2026)\n\n${pass} passed, ${fails.length} failed.\n${out.join("\n")}\n`);
  console.log(`${pass} passed, ${fails.length} failed`); fails.forEach(f => console.log("FAIL:", f)); process.exit(fails.length ? 1 : 0);
})();
