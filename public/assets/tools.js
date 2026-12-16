/* Assistant tools. They run in the browser (and in Node for tests) over one page's data.json and glossary.json.
   The model only picks a tool and its arguments; it never writes code or chart code. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.LPTools = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const AREAS = ["County", "Syracuse City", "Suburban"];
  const AREA_LABEL = { County: "Whole county", "Syracuse City": "Syracuse City", Suburban: "Suburbs" };
  const AREA_KEY = { County: "county", "Syracuse City": "city", Suburban: "sub" };
  const STOP = new Set("the a an of in on for to and or is are was what how many much who which with by at percent percentage rate share people persons households county onondaga syracuse suburb suburbs city whole tell me about show give".split(" "));
  const num = x => Math.round(x).toLocaleString("en-US");
  function fmt(v, unit) {
    if (v == null) return null;
    if (unit === "usd") return "$" + num(v);
    if (unit === "min") return v.toFixed(1) + " minutes";
    if (unit === "count") return num(v);
    if (unit === "mi") return v.toFixed(1) + " miles";
    if (unit === "num") return v.toFixed(1);
    return v.toFixed(1) + "%";
  }
  // A margin of error as a likely range (same wording as the page hovers).
  function rangeTxt(v, m, unit) {
    if (v == null || m == null) return null;
    const lo = Math.max(0, v - m), hi = unit === "pct" ? Math.min(100, v + m) : v + m;
    return "probably between " + fmt(lo, unit) + " and " + fmt(hi, unit) + " (survey estimate)";
  }
  const words = s => String(s || "").toLowerCase().replace(/[^a-z0-9$ ]+/g, " ").split(/\s+/).filter(w => w && !STOP.has(w));
  const stem = w => w.replace(/(ing|ed|es|s)$/, "");

  function areaYear(y) { return y || null; }

  function buildCatalog(D) {
    const cat = [], byId = {};
    const add = e => { cat.push(e); if (!byId[e.id]) byId[e.id] = e; return e; };
    D.measures.forEach(m => {
      const values = {};
      AREAS.forEach(a => {
        const x = (m.areas || {})[a];
        if (x && x[0] != null) values[a] = { v: x[0], moe: x[1], text: fmt(x[0], m.unit), moe_text: rangeTxt(x[0], x[1], m.unit) };
      });
      add({ id: m.id, label: m.label, year: m.year, unit: m.unit, map: true, rankable: m.rankable, has_moe: m.has_moe, source: "map", values });
    });
    D.cards.forEach(c => {
      const unit = /\$/.test(c.values.County.d) ? "usd" : /%/.test(c.values.County.d) ? "pct" : /minute/.test(c.values.County.d) ? "min" : /miles/.test(c.values.County.d) ? "mi" : "count";
      const values = {};
      AREAS.forEach(a => {
        const x = c.values[a];
        if (x && x.v != null) values[a] = { v: x.v, moe: x.e, text: x.d, moe_text: x.r || null, extra: x.cap || null };
      });
      const ex = byId[c.id];
      if (ex) { ex.values = Object.assign({}, ex.values, values); ex.card = true; return; }
      add({ id: c.id, label: c.label, year: c.year, unit, map: false, source: "card", values });
    });
    // chart rows: one measure per category (values by area)
    D.charts.forEach(ch => ch.views.forEach(v => {
      const measLabel = v.sel && v.sel.meas ? ((ch.axes || []).find(x => x.key === "meas") || { options: [] }).options.find(o => o.id === v.sel.meas) : null;
      const prefix = (measLabel ? measLabel.label + ", " : "") + v.label;
      const unit = v.fmt === "usd" ? "usd" : v.fmt === "num" ? "num" : "pct";
      const mk = (name, getter) => {
        const values = {};
        AREAS.forEach(a => { const d = getter(a); if (d && d.v != null) values[a] = { v: d.v, moe: d.m, text: fmt(d.v, unit), moe_text: rangeTxt(d.v, d.m, unit), extra: d.c != null && unit === "pct" && d.b != null ? num(d.c) + " of " + num(d.b) : null }; });
        if (Object.keys(values).length) add({ id: "chart:" + ch.id + ":" + (v.id || v.label) + ":" + name, label: prefix + ": " + name, year: D.year, unit, map: false, source: "chart", chart_title: ch.title, values });
      };
      if (v.kind === "stack" && !v.byArea) {
        v.segs.forEach(s => mk(s.label, a => v.data.find(d => d.r === a && d.s === s.id)));
      } else if (!v.byArea) {
        v.rows.forEach(r => mk(r.label, a => v.data.find(d => d.r === r.id && d.s === a)));
      } else {
        v.rows.forEach(r => {
          if (v.segs.length > 1) v.segs.forEach(s => mk(r.label + " (" + s.label + ")", a => v.data.find(d => d.a === a && d.r === r.id && d.s === s.id)));
          else mk(r.label, a => v.data.find(d => d.a === a && d.r === r.id));
        });
      }
    }));
    return { list: cat, byId };
  }

  function score(e, qw) {
    const lw = new Set(words(e.label + " " + e.id.replace(/[_:]/g, " ")).map(stem));
    let s = 0;
    let hit = 0;
    qw.forEach(w => { if (lw.has(stem(w))) { s += 2; hit++; } else if ([...lw].some(x => x.length > 3 && (x.startsWith(stem(w)) || stem(w).startsWith(x)))) { s += 1; hit += 0.5; } });
    if (s > 0) s += 3 * Math.min(1, hit / Math.max(1, lw.size)); // prefer labels the question covers fully
    if (s > 0) { if (e.source === "card") s += 0.5; if (e.source === "map") s += 0.4; }
    return s;
  }

  /* ---------------- "Connecting the topics" page (slug compare): its own seven tools ---------------- */
  function createCompare(D, glossary) {
    const MS = {}; D.measures.forEach(m => MS[m.id] = m);
    const yr = y => String(y || "").replace(/^ACS 5-year \d{4} \((.*)\)$/, "$1");
    const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
    const tractByNum = {}; D.order.forEach(g => { tractByNum[D.tracts[g].n] = g; });
    const dirTxt = m => m.dir ? "harder end is " + m.dir + " values" : "none: it describes who lives in a tract, not a hardship";
    const resolveM = q => {
      if (!q) return null; const low = String(q).toLowerCase().trim();
      if (MS[q]) return MS[q];
      const ex = D.measures.find(m => m.label.toLowerCase() === low || m.short.toLowerCase() === low); if (ex) return ex;
      const qw = words(q).map(stem); if (!qw.length) return null;
      let best = null, bs = 0;
      D.measures.forEach(m => {
        const lw = new Set(words(m.short + " " + m.label + " " + m.id.replace(/_/g, " ")).map(stem));
        let sc = 0; qw.forEach(w => { if (lw.has(w)) sc += 2; else if ([...lw].some(x => x.length > 3 && (x.startsWith(w) || w.startsWith(x)))) sc += 1; });
        if (sc > bs) { bs = sc; best = m; }
      });
      return bs >= 2 ? best : null;
    };
    const unknown = q => ({ error: "I don't have that measure on this page.", tried: q, hint: "Call list_measures to see the 12 measures." });
    const pairInfo = (X, Y) => {
      const p = D.pairs[X.id + "|" + Y.id];
      const years = X.year === Y.year ? null : { [X.short]: yr(X.year), [Y.short]: yr(Y.year) };
      return { p, years };
    };
    const rangeOf = (v, m) => rangeTxt(v[0], v[1], m.unit);
    const status = v => v[2] === 1 ? "yes, this figure comes from a small sample" : "no";
    const extras = [
      { k: "spearman rho correlation strength link move together", term: "Spearman rank correlation (rho)", meaning: "A number from -1 to +1 that says whether tracts that rank higher on one measure also rank higher (positive) or lower (negative) on the other. 0.6 or more is strong, 0.4 to 0.6 moderate, 0.2 to 0.4 weak, under 0.2 little or none.", caveat: "Moving together does not mean one causes the other." },
      { k: "harder hardest fifth both", term: "Harder on both", meaning: "Tracts in the hardest fifth (the 20% of reliable tracts at the harder end) of both measures, for example the lowest income and the highest poverty. Measures that describe who lives in a tract (people of color, other language at home) have no harder end.", caveat: "Only tracts that are reliable on both measures are listed." },
      { k: "use care small sample reliable margin hollow", term: "Use with care", meaning: "The survey margin of error is more than 30% of the value, or the value is 0. Such tracts are drawn hollow and left out of every statistic.", caveat: "Three measures (uninsured, no internet, other language at home) have no tract margins, so no tract could be flagged for them." },
      { k: "group housing excluded dorms prisons", term: "Group housing tracts", meaning: "Tracts 43.01, 43.02 and 56.02, where half or more of residents live in group housing such as dorms or prisons, are left out of every statistic.", caveat: "" }
    ];
    const T = {
      list_measures() {
        return { page: "Connecting the topics", measures: D.measures.map(m => ({ id: m.id, label: m.label, unit: m.unit, harder_direction: dirTxt(m), source_page: m.pageName, year: yr(m.year), has_tract_margins: m.hasMargin, reliable_tracts: m.usable })), note: "Years differ: most measures are 2020 to 2024. Tracts that are use with care or mostly group housing are left out of statistics." };
      },
      get_link({ x, y }) {
        const X = resolveM(x), Y = resolveM(y); if (!X) return unknown(x); if (!Y) return unknown(y);
        if (X.id === Y.id) return { error: "Please pick two different measures." };
        const { p, years } = pairInfo(X, Y);
        const nm = [X, Y].filter(m => !m.hasMargin).map(m => m.short);
        return { x: X.label, y: Y.label, years: { [X.short]: yr(X.year), [Y.short]: yr(Y.year) }, different_years: years ? "yes: the two measures come from different years" : "no", n_tracts: p[0], based_on_fewer_than_50_tracts: p[0] < 50, spearman_rho: p[1], pearson_r: p[2], strength: p[3], page_sentence: p[4],
          no_tract_margins_for: nm.length ? nm : undefined, note: "Only tracts reliable on both measures are used. The measures move together; this does not show that one causes the other." };
      },
      tract_values({ tract, x, y }) {
        const X = resolveM(x), Y = resolveM(y); if (!X) return unknown(x); if (!Y) return unknown(y);
        const g = tractByNum[String(tract).trim().replace(/^(census\s+)?tract\s*/i, "")]; if (!g) return { error: "There is no census tract with that number on this page.", tract };
        const t = D.tracts[g];
        const one = m => { const v = t.v[m.id]; if (!v || v[0] == null) return { measure: m.label, year: yr(m.year), value: "no figure for this tract" }; return { measure: m.label, year: yr(m.year), value: fmt(v[0], m.unit), likely_range: rangeOf(v, m) || (v[2] === 2 ? "no tract margin is published for this measure" : "none published"), use_with_care: status(v), left_out_of_statistics: v[3] === 1 ? "no" : "yes" }; };
        return { tract: t.n, area: t.a === "city" ? "Syracuse City" : "Suburbs", first: one(X), second: one(Y), group_housing: t.gq ? "Half or more of residents live in group housing; this tract is left out of every statistic." : undefined, note: "A use with care value is not used in any comparison on this page." };
      },
      harder_on_both({ x, y }) {
        const X = resolveM(x), Y = resolveM(y); if (!X) return unknown(x); if (!Y) return unknown(y);
        if (X.id === Y.id) return { error: "Please pick two different measures." };
        if (!X.dir || !Y.dir) return { available: false, reason: "The " + [X, Y].filter(m => !m.dir).map(m => m.short).join(" and the ") + " describes who lives in a tract, not a hardship, so it has no harder end and there is no harder-on-both list." };
        const g = D.harder[X.id + "|" + Y.id] || [], p = D.pairs[X.id + "|" + Y.id];
        const ct = m => (m.dir === "lower" ? "at or below " : "at or above ") + fmt(m.cut, m.unit);
        return { x: X.label, y: Y.label, years: { [X.short]: yr(X.year), [Y.short]: yr(Y.year) }, different_years: X.year === Y.year ? "no" : "yes", tracts_in_hardest_fifth_on_both: g.length, tracts: g.map(k => D.tracts[k].n), hardest_fifth_means: { [X.short]: ct(X), [Y.short]: ct(Y) }, tracts_reliable_on_both: p[0], based_on_fewer_than_50_tracts: p[0] < 50, note: "Only tracts reliable on both measures are listed." };
      },
      top_bottom({ measure, k }) {
        const m = resolveM(measure); if (!m) return unknown(measure);
        const kk = Math.max(1, Math.min(10, parseInt(k, 10) || 5));
        const el = D.order.filter(g => { const v = D.tracts[g].v[m.id]; return v && v[3] === 1 && v[0] != null; }).sort((a, b) => D.tracts[b].v[m.id][0] - D.tracts[a].v[m.id][0]);
        const row = g => { const t = D.tracts[g], v = t.v[m.id]; return { tract: t.n, area: t.a === "city" ? "Syracuse City" : "Suburbs", value: fmt(v[0], m.unit), likely_range: rangeOf(v, m) || undefined }; };
        return { measure: m.label, year: yr(m.year), reliable_tracts_ranked: el.length, highest: el.slice(0, kk).map(row), lowest: el.slice(-kk).reverse().map(row), note: "Only tracts that are reliable (not use with care, not mostly group housing) are ranked." + (m.hasMargin ? "" : " This measure has no tract margins, so tracts are used as published.") };
      },
      show_pair({ x, y }) {
        const X = resolveM(x), Y = resolveM(y); if (!X) return unknown(x); if (!Y) return unknown(y);
        if (X.id === Y.id) return { error: "Please pick two different measures." };
        const p = D.pairs[X.id + "|" + Y.id];
        return { action: "show_pair", x: X.id, y: Y.id, shown: X.label + " (across the bottom) and " + Y.label + " (up the side)", n_tracts: p[0], note: "The dropdowns, chart, sentence and map above the chat now show this pair. Tell the visitor to look at the chart above." };
      },
      explain_term({ term }) {
        const qw = words(term).map(stem); if (!qw.length) return { error: "No term given." };
        let best = null, bs = 0;
        extras.forEach(e => { const hay = new Set(words(e.k + " " + e.term).map(stem)); let sc = 0; qw.forEach(w => { if (hay.has(w)) sc += 2; }); if (sc > bs) { bs = sc; best = { term: e.term, meaning: e.meaning, caveat: e.caveat }; } });
        (glossary || []).forEach(g => { const hay = new Set(words(g.plain_name + " " + g.metric.replace(/_/g, " ")).map(stem)); let sc = 0; qw.forEach(w => { if (hay.has(w)) sc += 2; }); if (sc > bs) { bs = sc; best = { term: g.plain_name, meaning: g.one_line_meaning, how_to_read: g.how_to_read, caveat: g.caveat, source_year: g.source_year, page: g.domain }; } });
        if (!best || bs < 2) return { error: "I don't have a definition for that term." };
        return best;
      }
    };
    return { catalog: { list: D.measures, byId: MS }, run(name, args) { if (!T[name]) return { error: "Unknown tool." }; try { return T[name](args || {}); } catch (err) { return { error: "That lookup failed." }; } }, names: Object.keys(T) };
  }

  function create(D, glossary) {
    if (D && D.slug === "compare") return createCompare(D, glossary);
    const C = buildCatalog(D);
    const tractByNum = {};
    D.order.forEach(g => { tractByNum[D.tracts[g].n] = g; });
    const findIn = (text, limit) => {
      const qw = words(text).map(stem);
      if (!qw.length) return [];
      return C.list.map(e => [score(e, qw), e]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, limit).map(x => x[1]);
    };
    const resolve = m => {
      if (!m) return null;
      if (C.byId[m]) return C.byId[m];
      const low = String(m).toLowerCase();
      const exact = C.list.find(e => e.label.toLowerCase() === low);
      if (exact) return exact;
      const f = findIn(m, 1);
      return f[0] || null;
    };
    const unknownMeasure = m => ({ error: "I don't have that measure on this page.", tried: m, hint: "Call find_measure with a few key words." });
    const areaOf = a => {
      if (!a) return "County";
      const s = String(a).toLowerCase();
      if (/syracuse|city/.test(s)) return "Syracuse City";
      if (/sub/.test(s)) return "Suburban";
      return "County";
    };

    const tools = {
      find_measure({ words: w }) {
        const r = findIn(w, 6);
        if (!r.length) return { matches: [], note: "Nothing on this page matches. Say \"I don't have that\"." };
        return { matches: r.map(e => ({ measure: e.id, label: e.label, year: e.year, has_tract_values: e.map })) };
      },
      get_area_values({ measure }) {
        const e = resolve(measure); if (!e) return unknownMeasure(measure);
        const out = {};
        AREAS.forEach(a => {
          const x = e.values[a];
          out[AREA_LABEL[a]] = x ? { value: x.text, likely_range: x.moe_text || (a === "County" && e.source === "card" ? "official estimate, no range or none published" : "none published"), detail: x.extra || undefined } : "no figure for this area";
        });
        return { measure: e.id, label: e.label, year: e.year, values: out };
      },
      get_tract_value({ tract, measure }) {
        const e = resolve(measure); if (!e) return unknownMeasure(measure);
        if (!e.map) return { error: "I don't have tract figures for this measure.", label: e.label };
        const g = tractByNum[String(tract).trim().replace(/^(census\s+)?tract\s*/i, "")];
        if (!g) return { error: "There is no census tract with that number on this page.", tract };
        const t = D.tracts[g], v = t.v[e.id];
        if (!v || v[0] == null) return { tract: t.n, label: e.label, year: e.year, value: "no figure for this tract", note: t.note || undefined };
        return {
          tract: t.n, area: t.a === "city" ? "Syracuse City" : "Suburbs", measure: e.id, label: e.label, year: e.year,
          value: fmt(v[0], e.unit), likely_range: rangeTxt(v[0], v[1], e.unit) || "none published",
          use_with_care: v[2] === 1 ? "yes, this figure comes from a small sample" : "no",
          counts: v[4] != null && v[5] != null && e.unit === "pct" ? num(v[4]) + " of " + num(v[5]) : undefined,
          group_housing: t.gq ? "10% or more of residents live in group housing" : undefined, tract_note: t.note || undefined
        };
      },
      top_bottom({ measure, n, area }) {
        const e = resolve(measure); if (!e) return unknownMeasure(measure);
        if (!e.map) return { error: "I don't have tract figures for this measure.", label: e.label };
        const k = Math.max(1, Math.min(10, parseInt(n, 10) || 5)), a = areaOf(area);
        if (!e.rankable) return { rankable: false, label: e.label, year: e.year, reason: e.has_moe ? "Too few tracts have a reliable figure for this measure, so tracts are not ranked fairly." : "No likely range is published for this measure, so tracts are not ranked." };
        const el = D.order.filter(g => (a === "County" || D.tracts[g].a === AREA_KEY[a]) && (D.tracts[g].v[e.id] || [])[3] === 1 && D.tracts[g].v[e.id][0] != null)
          .sort((x, y) => D.tracts[y].v[e.id][0] - D.tracts[x].v[e.id][0]);
        const row = g => { const t = D.tracts[g], v = t.v[e.id]; return { tract: t.n, value: fmt(v[0], e.unit), likely_range: rangeTxt(v[0], v[1], e.unit) || undefined, group_housing: t.gq ? "yes" : undefined }; };
        return { rankable: true, label: e.label, year: e.year, area: AREA_LABEL[a], reliable_tracts_ranked: el.length, highest: el.slice(0, k).map(row), lowest: el.slice(-k).reverse().map(row), note: "Only tracts with reliable figures are ranked; group-housing-dominated tracts are left out." };
      },
      explain({ term }) {
        const qw = words(term).map(stem); if (!qw.length) return { error: "No term given." };
        let best = null, bs = 0;
        (glossary || []).forEach(g => {
          const hay = new Set(words(g.plain_name + " " + g.metric.replace(/_/g, " ")).map(stem));
          let s = 0; qw.forEach(w => { if (hay.has(w)) s += 2; });
          if (g.domain === D.domain) s += 0.5;
          if (s > bs) { bs = s; best = g; }
        });
        if (!best || bs < 2) return { error: "I don't have a definition for that term." };
        return { term: best.plain_name, meaning: best.one_line_meaning, how_to_read: best.how_to_read, caveat: best.caveat, source_year: best.source_year, page: best.domain };
      },
      make_chart({ kind, measure, areas }) {
        const e = resolve(measure); if (!e) return unknownMeasure(measure);
        const k = kind === "map" ? "map" : "bar";
        if (k === "map") {
          if (!e.map) return { error: "I can only draw a map for measures that have tract figures.", label: e.label };
          return { drawn: true, spec: { kind: "map", measure: e.id, label: e.label, year: e.year, unit: e.unit }, note: "The map is now shown above the chat." };
        }
        const as = (Array.isArray(areas) && areas.length ? areas : AREAS).map(areaOf).filter((a, i, arr) => arr.indexOf(a) === i);
        const vals = as.filter(a => e.values[a]).map(a => ({ area: a, label: AREA_LABEL[a], v: e.values[a].v, text: e.values[a].text, margin: e.values[a].moe_text || null }));
        if (!vals.length) return { error: "I don't have figures for those areas for this measure.", label: e.label };
        return { drawn: true, spec: { kind: "bar", measure: e.id, label: e.label, year: e.year, unit: e.unit, values: vals }, note: "The chart is now shown above the chat." };
      }
    };
    return {
      catalog: C, run(name, args) { if (!tools[name]) return { error: "Unknown tool." }; try { return tools[name](args || {}); } catch (err) { return { error: "That lookup failed." }; } },
      names: Object.keys(tools)
    };
  }
  return { create, fmt, rangeTxt };
});
