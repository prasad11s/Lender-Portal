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
      ok(D.m === 5 && D.map !== "none", "tract map present with 5 measures"); ok(D.ch === 3, "three charts (poverty bands, comparison, law offices)");
      ok(D.sec === 2 && (await pg.textContent("#sec2title")) === "Reaching legal help", "Reaching legal help section shows the no-vehicle and distance cards");
      ok(await pg.locator("#msel").inputValue() === "likely_eligible_share_pct", "map defaults to the likely eligible share");
      const rkb = await pg.evaluate(() => Object.fromEntries(LP.data.measures.map(m => [m.id, m.rankable])));
      ok(rkb.likely_eligible_share_pct === true && rkb.disability_pct === true && rkb.limited_english_households_pct === false, "ranking only where reliable (eligible yes, disability yes, limited English no)");
      const mm = fin(dom, "map_measures").filter(x => x.measure === "likely_eligible_share_pct" && x.rank_eligible === "1").sort((a, b) => +a.rank_high - +b.rank_high);
      const tb = await pg.evaluate(() => LP.tools.run("top_bottom", { measure: "likely_eligible_share_pct", n: 10 }));
      ok(tb.rankable === true && tb.highest.length === 10 && tb.lowest.length === 10 && tb.highest[0].tract === mm[0].census_tract.replace("Census Tract ", "") && mm.every(x => x.cv_flag === "ok"), `top 10 and bottom 10 only from ${mm.length} reliable tracts`);
      const links = await pg.$$eval("#resources a", as => as.map(a => a.href)); ok(links.some(h => h.includes("lscny.org")) && links.some(h => h.includes("hiscocklegalaid.org")) && links.length >= 3, `provider list with ${links.length} links: ${links.join(", ")}`);
      const body = await pg.textContent("body"); ok(body.includes("These figures show who is likely to need or qualify for free legal help. They do not count who uses legal services."), "page carries the 'likely to need or qualify' note");
      const kt = await pg.textContent("#kpis"); ok(!/\d\.\d\d%/.test(kt) && /About \d+\.\d out of every 100/.test(kt), "cards show one decimal everywhere");
      const sg = await pg.$$eval("#chart-ratio .seg", els => els.map(e => e.textContent).filter(Boolean)); ok(sg.length > 3 && sg.every(t => /^\d+\.\d%$/.test(t)), `bar labels show one decimal (${sg.slice(0, 3).join(", ")})`);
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
