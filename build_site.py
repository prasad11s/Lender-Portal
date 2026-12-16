"""Build the Lender Center dashboard site.

Reads 3_data_final/<domain>/ (read only) and writes
  site/public/<slug>/index.html, site/public/<slug>/data.json
  site/public/assets/tracts.geojson, glossary.json, summaries/*.docx
Run from anywhere:  python build_site.py
"""
import json, math, re, shutil
from pathlib import Path
import pandas as pd

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent                    # Lender Pipeline/
FINAL = ROOT / "3_data_final"
WORK = ROOT / "_working_files"
SUMM = ROOT / "5_summaries"
OUT = HERE / "public"                        # what Netlify serves
ASSETS = OUT / "assets"

# slug, final-data folder, page title, subtitle, working folder, summary docx
PAGES = [
    ("demographics", "demographics", "Who lives in Onondaga County", "Demographics", "Demographics summary.docx"),
    ("income", "income", "Household Income in Onondaga County", "Income", "Income summary.docx"),
    ("housing", "housing", "Housing in Onondaga County", "Housing", "Housing summary.docx"),
    ("employment", "employment", "Work and getting to work in Onondaga County", "Employment", "Employment summary.docx"),
    ("education", "education", "Education in Onondaga County", "Education", "Education summary.docx"),
    ("disability", "disability", "Disability in Onondaga County", "Disability", "Disability summary.docx"),
    ("health-wellness", "health_wellness", "Health and wellness in Onondaga County", "Health & Wellness", "Health and Wellness summary.docx"),
    ("digital-technology", "digital_technology", "Internet and computers in Onondaga County", "Digital Technology", "Digital Technology summary.docx"),
    ("language", "language", "Languages spoken in Onondaga County", "Language", "Language summary.docx"),
    ("veterans", "veterans", "Veterans in Onondaga County", "Veterans", "Veterans summary.docx"),
    ("labor-entrepreneurship", "labor_entrepreneurship", "Work and business ownership in Onondaga County", "Labor and Entrepreneurship", "Labor and Entrepreneurship summary.docx"),
    ("arts-culture", "arts_culture", "Arts and culture in Onondaga County", "Arts and Culture", "Arts and Culture summary.docx"),
    ("legal-services", "legal_services", "Access to legal help in Onondaga County", "Access to Legal Help", "Access to Legal Help summary.docx"),
]
AREA_ORDER = ["Syracuse City", "Suburban", "County"]
AREA_LABEL = {"Syracuse City": "Syracuse City", "Suburban": "Suburbs", "County": "Whole county"}
AREA_COLOR = {"Syracuse City": "#F76900", "Suburban": "#2B72D7", "County": "#000E54"}
PALETTE = ["#000E54", "#F76900", "#2B72D7", "#FF8E00", "#203299", "#FF431B", "#707780", "#42145F"]


def nn(x):
    """NaN to None, numpy to python."""
    if x is None:
        return None
    try:
        if pd.isna(x):
            return None
    except (TypeError, ValueError):
        pass
    if hasattr(x, "item"):
        x = x.item()
    return x


def r6(x):
    x = nn(x)
    return None if x is None else round(float(x), 6)


def read(domain, name):
    return pd.read_csv(FINAL / domain / f"{domain}_{name}.csv", dtype={"geoid": str})


# ---------------------------------------------------------------- charts
def rec(row, vcol, mcol="moe", ccol="count", bcol="base"):
    return {"v": r6(row.get(vcol)), "m": r6(row.get(mcol)) if mcol in row else None,
            "c": r6(row.get(ccol)) if ccol in row else None, "b": r6(row.get(bcol)) if bcol in row else None}


def stack_by_area(df, vcol="share_pct", cat="category", label=None, topic=None, caption=None, vid=None, order_col="sort_order"):
    """Rows = areas, segments = categories (100% stacked)."""
    if topic is not None:
        df = df[df.topic == topic]
    cats = df.drop_duplicates(cat).sort_values(order_col)[cat].tolist()
    segs = [{"id": c, "label": c, "color": PALETTE[i % len(PALETTE)]} for i, c in enumerate(cats)]
    rows = [{"id": a, "label": AREA_LABEL[a]} for a in AREA_ORDER if a in set(df.area)]
    data = [{"a": "*", "r": r["area"], "s": r[cat], **rec(r, vcol)} for _, r in df.iterrows()]
    return {"id": vid or label, "label": label, "kind": "stack", "fmt": "pct", "byArea": False,
            "rows": rows, "segs": segs, "data": data, "caption": caption}


def group_areas(df, vcol, rowcol, label, fmt="pct", areas=None, caption=None, order_col="sort_order", vid=None, mcol="moe"):
    """Rows = categories, bars = areas (grouped)."""
    areas = areas or [a for a in AREA_ORDER if a in set(df.area)]
    df = df[df.area.isin(areas)]
    cats = df.drop_duplicates(rowcol).sort_values(order_col)[rowcol].tolist()
    rows = [{"id": c, "label": c} for c in cats]
    segs = [{"id": a, "label": AREA_LABEL[a], "color": AREA_COLOR[a]} for a in areas]
    data = [{"a": "*", "r": r[rowcol], "s": r["area"], **rec(r, vcol, mcol)} for _, r in df.iterrows()]
    return {"id": vid or label, "label": label, "kind": "group", "fmt": fmt, "byArea": False,
            "rows": rows, "segs": segs, "data": data, "caption": caption}


def by_area_view(df, vcol, rowcol, segcol, label, kind, fmt="pct", seglabel=None, order_col="sort_order", refcol=None, caption=None, vid=None):
    """Page area buttons choose the area; rows x segs come from the table."""
    cats = df.drop_duplicates(rowcol).sort_values(order_col)[rowcol].tolist()
    rows = [{"id": c, "label": c} for c in cats]
    if segcol:
        sc = df.drop_duplicates(segcol)
        sc = sc.sort_values("sort_order") if segcol == "category" else sc
        segs = [{"id": s, "label": s, "color": PALETTE[i % len(PALETTE)]} for i, s in enumerate(sc[segcol].tolist())]
    else:
        segs = [{"id": "v", "label": seglabel or "Share", "color": "#F76900"}]
    data = []
    for _, r in df.iterrows():
        d = {"a": r["area"], "r": r[rowcol], "s": r[segcol] if segcol else "v", **rec(r, vcol)}
        if refcol:
            d["ref"] = r6(r[refcol])
        data.append(d)
    return {"id": vid or label, "label": label, "kind": kind, "fmt": fmt, "byArea": True,
            "rows": rows, "segs": segs, "data": data, "caption": caption}


def gap_caption(df, vcol, cat, a1="Syracuse City", a2="Suburban", noun="", fmt="pct", label=None):
    try:
        x = df[(df.category == cat) if "category" in df else (df.group == cat)]
        v1 = float(x[x.area == a1][vcol].iloc[0]); v2 = float(x[x.area == a2][vcol].iloc[0])
        return f"{label or cat}: {v1:.1f}% in {AREA_LABEL[a1]} vs {v2:.1f}% in the {AREA_LABEL[a2].lower()}, a gap of {abs(v1 - v2):.1f} percentage points."
    except Exception:
        return None


def charts_for(domain):
    c = []
    if domain == "demographics":
        v = []
        for nm, tbl, cat, lab in [("race", "long_race", "Bachelor", "Race and Hispanic origin"), ("age", "long_age", None, "Age"),
                                  ("edu", "long_education", None, "Education (adults 25 and over)")]:
            df = read(domain, tbl)
            view = stack_by_area(df, label=lab, vid=nm)
            v.append(view)
        ar = read(domain, "areas").set_index("area")
        for vw, col, lab in zip(v, ["people_of_color_pct", "age_65plus_pct", "bachelors_or_higher_25plus_pct"], ["People of color", "Aged 65 and over", "Bachelor's degree or higher (adults 25 and over)"]):
            a1, a2 = float(ar.loc["Syracuse City", col]), float(ar.loc["Suburban", col])
            vw["caption"] = f"{lab}: {a1:.1f}% in Syracuse City vs {a2:.1f}% in the suburbs, a gap of {abs(a1-a2):.1f} percentage points."
        c.append({"id": "mix", "title": "What groups make up each area, 2020 to 2024", "sub": "Each bar adds up to 100%. Hover over a segment for details.",
                  "axes": [{"key": "set", "options": [{"id": x["id"], "label": x["label"]} for x in v]}],
                  "views": [dict(x, sel={"set": x["id"]}) for x in v],
                  "note": "All groups except Hispanic or Latino are non-Hispanic. Hispanic or Latino residents can be of any race."})
    elif domain == "income":
        c.append({"id": "range", "title": "Household income by range, 2020 to 2024", "sub": "Each bar adds up to 100% of households. Hover over a segment for details.",
                  "views": [stack_by_area(read(domain, "long_income_range"), label="Income range")]})
        df = read(domain, "long_median_by_group")
        views = []
        for t, lab in [("Race or ethnicity of householder", "Race or ethnicity"), ("Age of householder", "Age")]:
            views.append(group_areas(df[df.topic == t], "median_usd", "category", lab, fmt="usd", areas=["Syracuse City", "County"], vid=lab))
        c.append({"id": "median", "title": "Median household income by group, 2020 to 2024", "sub": "No suburbs figure: a median can't be added up across tracts.",
                  "axes": [{"key": "set", "options": [{"id": x["id"], "label": x["label"]} for x in views]}],
                  "views": [dict(x, sel={"set": x["id"]}) for x in views]})
    elif domain == "housing":
        cb = read(domain, "long_cost_burden")
        v = by_area_view(cb.assign(sort_order=cb.type_sort * 10 + cb.threshold_sort), "share_pct", "household_type", "threshold", "Housing costs", "group")
        # order segments by threshold_sort
        v["segs"] = [{"id": t, "label": t, "color": col} for t, col in zip(cb.sort_values("threshold_sort").threshold.drop_duplicates(), ["#F76900", "#000E54"])]
        v["rows"] = [{"id": t, "label": t} for t in cb.sort_values("type_sort").household_type.drop_duplicates()]
        c.append({"id": "burden", "title": "Who pays more than 30% of income on housing", "sub": "Share of households in each group. Use the area buttons at the top.", "views": [v],
                  "note": "Households whose share of income can't be worked out are left out. Those paying more than half are also counted in the 30% figure."})
        ho = read(domain, "long_homeownership_race")
        c.append({"id": "own", "title": "Homeownership by race of householder", "sub": "No suburbs bar: suburban groups are too small.",
                  "views": [group_areas(ho, "share_pct", "group", "Homeownership", areas=["Syracuse City", "County"])],
                  "note": "Groups are based on the person who owns or rents the home. Black (any ethnicity) householders may also be Hispanic. White means White alone, not Hispanic."})
        comp = read(domain, "long_composition")
        tops = comp.drop_duplicates("topic").sort_values("sort_order")
        views = []
        for t in comp.topic.drop_duplicates():
            views.append(stack_by_area(comp, topic=t, label=t, vid=t))
        c.append({"id": "mix", "title": "What homes are like", "sub": "Each bar adds up to 100%.",
                  "axes": [{"key": "set", "options": [{"id": x["id"], "label": x["label"]} for x in views]}],
                  "views": [dict(x, sel={"set": x["id"]}) for x in views]})
    elif domain == "employment":
        g = read(domain, "long_groups")
        views = []; sets = []; meas = [{"id": "unemployment_rate_pct", "label": "Unemployment rate"}, {"id": "lfpr_pct", "label": "Working or looking for work"}]
        for t in g.topic.drop_duplicates():
            sets.append({"id": t, "label": t})
            for m in meas:
                sub = g[(g.topic == t) & (g.measure == m["id"])]
                if len(sub):
                    vw = group_areas(sub, "value_pct", "category", t, areas=["Syracuse City", "County"], vid=t + m["id"])
                    vw["sel"] = {"set": t, "meas": m["id"]}
                    vw["care"] = {(r["category"], r["area"]): (r["cv_flag"] == "use with care") for _, r in sub.iterrows()}
                    vw["care"] = [[k[0], k[1]] for k, v in vw["care"].items() if v]
                    views.append(vw)
        c.append({"id": "groups", "title": "Unemployment and work by group, 2020 to 2024", "sub": "No suburbs bar: suburban group margins are wide. Bars marked * are use with care.",
                  "axes": [{"key": "set", "options": sets}, {"key": "meas", "options": meas}], "views": views})
        com = read(domain, "long_commute")
        v = stack_by_area(com, label="How workers get to work")
        v["caption"] = gap_caption(com, "share_pct", "Drove alone", label="Drove alone")
        c.append({"id": "commute", "title": "Getting to work: how workers travel", "sub": "Each bar adds up to 100% of workers 16 and over.", "views": [v]})
    elif domain == "education":
        lv = read(domain, "long_level")
        v = stack_by_area(lv, label="Education level")
        v["caption"] = gap_caption(lv, "share_pct", "No high school diploma", label="Adults without a high school diploma")
        c.append({"id": "level", "title": "Highest education level, adults 25 and over, 2016 to 2020", "sub": "Each bar adds up to 100%.", "views": [v]})
        dr = read(domain, "long_degree_by_race"); ea = read(domain, "long_earnings")
        v1 = group_areas(dr, "share_pct", "group", "College degree by race", vid="deg")
        v2 = group_areas(ea, "median_usd", "category", "Median earnings by education", fmt="usd", areas=["Syracuse City", "County"], vid="earn")
        c.append({"id": "group", "title": "Education by group", "sub": "Hover over a bar for the margin of error.",
                  "axes": [{"key": "set", "options": [{"id": "deg", "label": "College degree by race"}, {"id": "earn", "label": "Median earnings"}]}],
                  "views": [dict(v1, sel={"set": "deg"}), dict(v2, sel={"set": "earn"})],
                  "note": "White (not Hispanic) means White alone and not Hispanic. Black (any ethnicity) may also be Hispanic. Hispanic or Latino adults can be of any race."})
    elif domain == "disability":
        views = []
        va = group_areas(read(domain, "long_age"), "share_pct", "category", "Age group", vid="age")
        sx = read(domain, "long_sex_race")
        vs = group_areas(sx[sx.topic == "Sex"], "share_pct", "category", "Sex", vid="sex")
        vr = group_areas(sx[sx.topic == "Race or ethnicity"], "share_pct", "category", "Race or ethnicity", vid="race")
        views = [va, vs, vr]
        c.append({"id": "group", "title": "People with a disability, by group", "sub": "Share of people in each group. Sex and race show all ages.",
                  "axes": [{"key": "set", "options": [{"id": x["id"], "label": x["label"]} for x in views]}],
                  "views": [dict(x, sel={"set": x["id"]}) for x in views]})
        ty = read(domain, "long_type")
        order = ty[(ty.area == "County") & (ty.age_group == "Working age 18 to 64")].sort_values("share_pct", ascending=False).category.tolist()
        ty = ty.assign(sort_order=ty.category.map({k: i for i, k in enumerate(order)}))
        views = []
        for ag in ["Working age 18 to 64", "Older adults (65 and over)"]:
            v = by_area_view(ty[ty.age_group == ag], "share_pct", "category", None, ag, "bar", seglabel="Per 100 people in this age group", vid=ag)
            views.append(v)
        c.append({"id": "type", "title": "Type of difficulty", "sub": "Per 100 people in the age group. Use the area buttons at the top. No margins of error are available for this chart.",
                  "axes": [{"key": "set", "options": [{"id": x["id"], "label": x["label"]} for x in views]}],
                  "views": [dict(x, sel={"set": x["id"]}) for x in views]})
    elif domain == "health_wellness":
        un = read(domain, "long_uninsured_group")
        views = []
        for t in un.sort_values("topic_order").topic.drop_duplicates():
            sub = un[un.topic == t]
            views.append(by_area_view(sub, "share_pct", "category", None, t, "bar", seglabel="Share without health insurance", refcol="area_all_ages_pct", vid=t))
        c.append({"id": "unins", "title": "Who is without health insurance, 2020 to 2024", "sub": "Use the area buttons at the top. The line shows the area's all-ages share.",
                  "axes": [{"key": "set", "options": [{"id": x["id"], "label": x["label"]} for x in views]}],
                  "views": [dict(x, sel={"set": x["id"]}) for x in views],
                  "note": "Black (any ethnicity) may also be Hispanic; groups overlap. 138% of the poverty line is about 1.4 times the line. No margins of error are available."})
        sn = read(domain, "long_snap_family_type")
        v = group_areas(sn, "share_pct", "category", "SNAP", vid="snap")
        c.append({"id": "snap", "title": "Families receiving SNAP, by family type, 2019 to 2023", "sub": "Share of families in each group.", "views": [v]})
    elif domain == "digital_technology":
        ib = read(domain, "long_internet_by_income")
        v = by_area_view(ib.assign(sort_order=ib.sort_order), "share_pct", "topic", "category", "Internet by income", "stack", vid="inc")
        v["rows"] = [{"id": t, "label": t} for t in ib.sort_values("topic_sort").topic.drop_duplicates()]
        c.append({"id": "income", "title": "Internet subscription by household income, 2020 to 2024", "sub": "Each bar adds up to 100% of households. Use the area buttons at the top.", "views": [v]})
        td = read(domain, "long_type_devices")
        views = []
        for t in ["Internet type", "Devices"]:
            views.append(group_areas(td[td.topic == t], "share_pct", "category", t, vid=t))
        c.append({"id": "type", "title": "Internet type and devices, 2020 to 2024", "sub": "A household can have more than one, so bars do not add to 100.",
                  "axes": [{"key": "set", "options": [{"id": x["id"], "label": x["label"]} for x in views]}],
                  "views": [dict(x, sel={"set": x["id"]}) for x in views]})
    elif domain == "language":
        lh = read(domain, "long_language_at_home")
        c.append({"id": "home", "title": "Language spoken at home, people 5 and over, 2019 to 2023", "sub": "Each bar adds up to 100%.", "views": [stack_by_area(lh, label="Language at home")]})
        ga = read(domain, "long_group_by_age")
        v = by_area_view(ga, "share_pct", "topic", "category", "By age", "stack", vid="age")
        v["rows"] = [{"id": t, "label": t} for t in ga.sort_values("topic_sort").topic.drop_duplicates()]
        c.append({"id": "age", "title": "Speakers of each language group, by age", "sub": "Each bar is 100% of that group's speakers. It is not the share of each age group who speak the language. Use the area buttons at the top.", "views": [v]})
    elif domain == "veterans":
        ba = read(domain, "long_by_area")
        c.append({"id": "by", "title": "Veterans by area, 2020 to 2024", "sub": "Share of veterans in each group.",
                  "views": [group_areas(ba, "share_pct", "category", "Veterans", vid="by")],
                  "caption": gap_caption(ba, "share_pct", "Below the poverty line", label="Veterans below the poverty line")})
        views = []
        for tbl, lab in [("long_age", "Age"), ("long_service_period", "When they served"), ("long_race", "Race and ethnicity")]:
            views.append(group_areas(read(domain, tbl), "share_pct", "category", lab, vid=lab))
        c.append({"id": "who", "title": "Who our veterans are", "sub": "Share of veterans.",
                  "axes": [{"key": "set", "options": [{"id": x["id"], "label": x["label"]} for x in views]}],
                  "views": [dict(x, sel={"set": x["id"]}) for x in views],
                  "note": "A veteran can be in more than one service period. Black (any ethnicity) may also be Hispanic, so race groups overlap and do not add to 100."})
    elif domain == "labor_entrepreneurship":
        lc = read(domain, "long_class")
        v = stack_by_area(lc, label="Who people work for")
        v["caption"] = gap_caption(lc, "share_pct", "Self-employed (own business)", label="Self-employed workers")
        c.append({"id": "class", "title": "Who people work for, 2020 to 2024", "sub": "Each bar adds up to 100% of workers 16 and over.", "views": [v],
                  "note": "Workers are counted where they live, not where their job is. Private for-profit means employees of a company; self-employed owners are counted separately."})
        li = read(domain, "long_industry")
        vw = group_areas(li, "share_pct", "category", "Industry", vid="industry")
        vw["care"] = [[r.category, r.area] for r in li.itertuples() if r.cv_flag == "use with care"]
        c.append({"id": "industry", "title": "What industries people work in, 2020 to 2024", "sub": "Share of workers 16 and over, biggest industry first. Bars marked * are use with care.", "views": [vw],
                  "section": "Private sector"})
    elif domain == "arts_culture":
        cp = read(domain, "compare")
        colors = {"County": AREA_COLOR["County"], "Syracuse City": AREA_COLOR["Syracuse City"], "Suburban": AREA_COLOR["Suburban"], "New York": "#707780", "United States": "#42145F"}
        lab = "Arts, design, entertainment, sports and media workers"
        segs = [{"id": r.place, "label": r.place_label, "color": colors[r.place]} for r in cp.itertuples()]
        data = [{"a": "*", "r": "share", "s": r.place, "v": r6(r.share_pct), "m": r6(r.moe), "c": r6(r.count), "b": r6(r.base)} for r in cp.itertuples()]
        view = {"id": "cmp", "label": lab, "kind": "group", "fmt": "pct", "byArea": False, "rows": [{"id": "share", "label": "Share of workers"}], "segs": segs, "data": data,
                "care": [["share", r.place] for r in cp.itertuples() if r.cv_flag == "use with care"]}
        c.append({"id": "compare", "title": lab + ": how Onondaga County compares", "sub": "Out of every 100 employed residents 16 and over, 2020 to 2024.", "views": [view],
                  "note": "Tract counts are too small to map: most tracts have fewer than 30 such workers. Workers are counted where they live, not where their job is."})
        pl = read(domain, "places")
        segs = [{"id": "Onondaga County NY", "label": "Onondaga County", "color": AREA_COLOR["County"]}, {"id": "United States", "label": "United States", "color": "#42145F"}]
        cats = pl.drop_duplicates("industry").sort_values("sort_order")
        rows = [{"id": r.industry, "label": r.industry} for r in cats.itertuples()]
        data = [{"a": "*", "r": r.industry, "s": r.area, "v": r6(r.establishments_per_100k), "m": None} for r in pl.itertuples()]
        co = pl[pl.area == "Onondaga County NY"].sort_values("sort_order")
        cap = "Onondaga County: " + ", ".join(f"{int(r.establishments)} {r.short}" for r in co.itertuples()) + " (2024)."
        view = {"id": "places", "label": "Arts places", "kind": "group", "fmt": "num", "byArea": False, "rows": rows, "segs": segs, "data": data, "caption": cap}
        c.append({"id": "places", "title": "Arts and culture places per 100,000 residents", "sub": "Business locations with paid staff, 2024 yearly average. County only: these counts are not published for tracts or for the city.", "views": [view],
                  "note": "Source: U.S. Bureau of Labor Statistics, Quarterly Census of Employment and Wages (private, including nonprofits). Places run by government (for example county parks or public libraries) and places with no paid staff are not counted."})
    elif domain == "legal_services":
        NOTE = "These figures show who is likely to need or qualify for free legal help. They do not count who uses legal services."
        areas_ = [("Syracuse City", "Syracuse City"), ("Suburban", "Suburbs"), ("County", "Whole county")]
        asegs = [{"id": a_, "label": l_, "color": AREA_COLOR[a_]} for a_, l_ in areas_]
        # 1. who may need help: two income limits
        li = read(domain, "income_limits")
        rows = [{"id": r.limit_id, "label": f"{r.limit_label} ({r.limit_note})"} for r in li.drop_duplicates("limit_id").itertuples()]
        data = [{"a": "*", "r": r.limit_id, "s": r.area, "v": r6(r.share_pct), "m": r6(r.moe), "c": r6(r.count), "b": r6(r.base)} for r in li.itertuples()]
        view = {"id": "limits", "label": "Income limits", "kind": "group", "fmt": "pct", "byArea": False, "rows": rows, "segs": asegs, "data": data,
                "care": [[r.limit_id, r.area] for r in li.itertuples() if r.cv_flag == "use with care"]}
        cap = " ".join(f"{lab}: " + ", ".join(f"{r.area_label} {r.share_pct:.1f}% (plus or minus {r.moe:.1f}), about {int(round(r.count)):,} of {int(round(r.base)):,} people" for r in li[li.limit_id == lid].sort_values("area_sort").itertuples()) + "." for lid, lab in (("below125", "Below 125%"), ("below200", "Below 200%")))
        c.append({"id": "limits", "title": "How many people could qualify under two income limits, 2020 to 2024", "sub": "Share of people whose poverty status is known. Below 125% is the Legal Services Corporation limit; below 200% is a higher limit some providers use. Hover a bar for the likely range and the counts.", "views": [view],
                  "caption": cap, "note": NOTE})
        # 1b. poverty by race and ethnicity (poverty line itself, not 125%)
        rp = read(domain, "race_poverty")
        rp = rp[rp.place.isin(["Syracuse City", "Suburban", "County"])]
        rows = [{"id": r.group, "label": r.group_label} for r in rp.drop_duplicates("group").sort_values("group_sort").itertuples()]
        data = [{"a": "*", "r": r.group, "s": r.place, "v": r6(r.share_pct), "m": r6(r.moe), "c": r6(r.count), "b": r6(r.base)} for r in rp.itertuples()]
        view = {"id": "race", "label": "Poverty by race and ethnicity", "kind": "group", "fmt": "pct", "byArea": False, "rows": rows, "segs": asegs, "data": data,
                "care": [[r.group, r.place] for r in rp.itertuples() if r.cv_flag == "use with care"]}
        c.append({"id": "race", "title": "Who qualifies for free legal aid on income alone, by race and ethnicity, 2020 to 2024", "caption": "Everyone below the poverty line is also under the 125% limit for free civil legal aid, so these shares are a minimum.", "sub": "This chart uses the poverty line itself (100%), not 125%, because the Census Bureau does not publish 125% by race. Share of people in each group whose poverty status is known. Bars marked * are use with care: small survey sample, so the true value could be well above or below.", "views": [view]})
        # 1c. which languages limited-English households speak (county and city only)
        lh = read(domain, "language_households")
        lh = lh[lh.area.isin(["County", "Syracuse City"])]
        lsegs = [{"id": "County", "label": "Whole county", "color": AREA_COLOR["County"]}, {"id": "Syracuse City", "label": "Syracuse City", "color": AREA_COLOR["Syracuse City"]}]
        rows = [{"id": r.language, "label": r.language_label} for r in lh.drop_duplicates("language").sort_values("language_sort").itertuples()]
        data = [{"a": "*", "r": r.language, "s": r.area, "v": r6(r.share_of_lep_pct), "m": r6(r.share_of_lep_moe), "c": r6(r.count), "b": r6(r.lep_total)} for r in lh.itertuples()]
        view = {"id": "language", "label": "Language spoken", "kind": "group", "fmt": "pct", "byArea": False, "rows": rows, "segs": lsegs, "data": data,
                "care": [[r.language, r.area] for r in lh.itertuples() if r.share_of_lep_cv_flag == "use with care"]}
        cnts = " ".join(f"{lab}: " + "; ".join(f"{r.language_label} {int(round(r.count)):,}" for r in lh[lh.area == ar_].sort_values("language_sort").itertuples()) + f" (total {int(round(lh[lh.area == ar_].lep_total.iloc[0])):,} households)." for ar_, lab in (("County", "Whole county"), ("Syracuse City", "Syracuse City")))
        c.append({"id": "language", "title": "Which languages limited-English households speak, 2020 to 2024", "sub": "Each bar is that language group's share of all limited-English households (hover for the likely range and the number of households). A household is limited English speaking when no one aged 14 or older speaks English only or speaks English very well. Bars marked * are use with care.", "views": [view],
                  "caption": "Shows which languages legal help may need interpreters or translated forms for. " + cnts})
    # captions for views live on view; move chart-level caption to every view
    for ch in c:
        cap = ch.pop("caption", None)
        if cap:
            for v in ch["views"]:
                v["caption"] = v.get("caption") or cap
    return c


# ---------------------------------------------------------------- cards, map
def _num(t):
    return float(re.sub(r"[^0-9.]", "", t))


def _fmt_like(sample, x):
    """Format x the way `sample` is written ($ prefix, % suffix, decimals)."""
    dec = len(sample.split(".")[1].rstrip("%")) if "." in sample else 0
    body = f"{x:,.{dec}f}"
    return ("$" if sample.startswith("$") else "") + body + ("%" if sample.endswith("%") else "")


def _span(sample, v, e):
    lo, hi = v - e, v + e
    lo = max(lo, 0)
    if sample.endswith("%"):
        hi = min(hi, 100)
    return f"{_fmt_like(sample, lo)} and {_fmt_like(sample, hi)}"


def range_text(d, m):
    """'plus or minus 0.9' next to '51.0%' becomes 'probably between 50.1% and 51.9% (survey estimate)'."""
    if not d or not m:
        return None
    ms = re.findall(r"\$?\d[\d,]*(?:\.\d+)?", m)
    if " vs " in d and len(ms) == 2:  # two figures, two margins (education earnings card)
        parts = re.findall(r"(\$\d[\d,]*(?:\.\d+)?) (.+?)(?: vs |$)", d)
        if len(parts) == 2:
            return "; ".join(f"{lab}: probably between {_span(n, _num(n), _num(ms[i]))}" for i, (n, lab) in enumerate(parts)) + " (survey estimate)"
        return None
    first = re.match(r"\$?\d[\d,]*(?:\.\d+)?%?", d)
    if not first or len(ms) != 1:
        return None
    return f"probably between {_span(first.group(0), _num(first.group(0)), _num(ms[0]))} (survey estimate)"


def base_words(tip):
    """'Out of every 100 adults aged 25 and over: how many ...' gives 'adults aged 25 and over'."""
    mt = re.match(r"Out of every 100 (.+?)(?::| \(|, how many)", tip or "")
    if not mt:
        return None
    b = re.split(r" not living in | not counting | who are working| who | whose ", mt.group(1))[0].strip()
    return b if 0 < len(b) <= 50 else None


SOFTEN = [("with a margin of error", "with a likely range"), ("Margins of error at 90% confidence", "Likely ranges at 90% confidence"),
          ("no margins of error", "no likely ranges"), ("No margins of error", "No likely ranges"), ("no margin of error", "no likely range"),
          ("no margins available", "no likely ranges available"), ("Margins of error are at 90% confidence", "Likely ranges are at 90% confidence"),
          ("its margin of error is large compared with the figure", "its likely range is wide compared with the figure"),
          ("Hover over a bar for the margin of error", "Hover over a bar for the likely range"), ("suburban group margins are wide", "suburban group ranges are wide"),
          ("official estimate, no margin", "official estimate, no range"), ("No margins", "No ranges")]


def soften(o):
    """Plain words for readers: 'margin of error' text becomes 'likely range' (numbers are shown as ranges by the page)."""
    if isinstance(o, str):
        for a, b in SOFTEN:
            o = o.replace(a, b)
        return o
    if isinstance(o, list):
        return [soften(x) for x in o]
    if isinstance(o, dict):
        return {k: soften(v) for k, v in o.items()}
    return o


def cards_for(domain):
    k = json.load(open(FINAL / domain / "kpi_spec.json", encoding="utf8"))
    cards = []
    for x in k["kpis"]:
        vals = {}
        for a in AREA_ORDER:
            v = x["values"].get(a) or {}
            cap = v.get("second_line")
            d = v.get("value_display") or "not available"
            vals[a] = {"d": d, "v": r6(v.get("value")), "e": r6(v.get("moe")), "cap": cap, "r": range_text(d, v.get("moe_display"))}
            if d.lower().startswith("no suburbs figure"):
                vals[a]["d"] = "Not published for the suburbs"
                vals[a]["x"] = "The Census publishes a middle value (median) for the county and for Syracuse City. A median cannot be worked out by subtracting one from the other."
        sub = x.get("subline")
        if sub:
            for a in AREA_ORDER:
                sv = (sub.get("values") or {}).get(a) or {}
                if sv.get("value_display"):
                    vals[a]["cap"] = f"{sv['value_display']} {sub['label']}"
        card = {"id": x["id"], "label": re.sub(r"\s*\(ACS[^)]*\)", "", x["label"]), "tip": x.get("tooltip") or "", "year": x.get("year"), "values": vals, "base": base_words(x.get("tooltip")) or ("residents" if x["id"] == "people_of_color_pct" else None)}
        cards.append(card)
    ml = k.get("median_age_line")
    if ml:
        for a in AREA_ORDER:
            d = ml["values"].get(a, {}).get("display")
            d = re.sub(r"\(plus or minus ([\d.]+)\)", lambda mt: "(probably between " + f"{_num(d.split()[0]) - float(mt.group(1)):.1f} and {_num(d.split()[0]) + float(mt.group(1)):.1f})", d) if d else d
            cards[0]["values"][a]["cap"] = f"Median age: {d}" if d else None
    # employment commute cards sit under a second heading; keep order from spec
    notes = {kk: k[kk] for kk in ("note", "map_note", "change_note") if kk in k}
    return cards, k


def measure_unit(mid):
    return "usd" if mid.endswith("_usd") else "min" if mid.endswith("_min") else "mi" if mid.endswith("_mi") else "pct"


def tracts_and_measures(domain):
    mm = read(domain, "map_measures")
    ar = read(domain, "areas")
    tr = pd.read_csv(FINAL / domain / f"{domain}_tracts.csv", dtype={"geoid": str}, usecols=["geoid"])
    ms_df = mm.drop_duplicates("measure").sort_values("sort_order")
    has_rank = "rank_eligible" in mm.columns
    measures = []
    for _, m in ms_df.iterrows():
        mid = m["measure"]
        sub = mm[mm.measure == mid]
        arow = {}
        for a in AREA_ORDER:
            r = ar[ar.area == a]
            if mid in ar.columns and len(r):
                arow[a] = [r6(r.iloc[0][mid]), r6(r.iloc[0][mid + "_moe"]) if mid + "_moe" in ar.columns else None]
        n_rank = int(sub.rank_eligible.sum()) if has_rank else 0
        measures.append({"id": mid, "label": m["label"], "year": m["year"], "unit": measure_unit(mid),
                         "optional": bool(nn(m.get("optional")) or 0), "rankable": n_rank > 0, "n_rank": n_rank,
                         "areas": arow, "has_moe": bool("moe" in mm.columns and sub.moe.notna().any())})
    tracts = {}
    for g, grp in mm.groupby("geoid", sort=False):
        first = grp.iloc[0]
        name = re.sub(r"^Census Tract\s*", "", str(first["census_tract"]))
        t = {"n": name, "a": "city" if first["syracuse_label"] == "Syracuse City" else "sub", "v": {}}
        gq = nn(first.get("gq_footnote_flag"))
        t["gq"] = 1 if gq in (1, 1.0) else 0
        note = nn(first.get("tract_note"))
        if note:
            t["note"] = str(note)
        for _, r in grp.iterrows():
            cv = nn(r.get("cv_flag"))
            t["v"][r["measure"]] = [r6(r["value"]), r6(r.get("moe")) if "moe" in r else None,
                                    1 if cv == "use with care" else 0,
                                    1 if has_rank and nn(r.get("rank_eligible")) == 1 else 0,
                                    r6(r.get("count")) if "count" in r else (r6(r.get("numerator")) if "numerator" in r else None),
                                    r6(r.get("base")) if "base" in r else None]
        tracts[g] = t
    order = sorted(tracts, key=lambda g: (tracts[g]["a"] != "city", float(tracts[g]["n"]) if re.match(r"^[\d.]+$", tracts[g]["n"]) else 1e9))
    default = None
    return measures, tracts, [g for g in tr.geoid if g in tracts]


# ---------------------------------------------------------------- footnotes
def footnotes_for(wdir):
    p = WORK / wdir / "analysis" / "page_spec.md"
    out = []
    if not p.exists():
        return out
    txt = p.read_text(encoding="utf8")
    m = re.search(r"^## Footnotes[^\n]*\n(.*?)(?=^## |\Z)", txt, re.S | re.M)
    if not m:
        return out
    for line in m.group(1).splitlines():
        mm = re.match(r"^\d+\.\s+\*\*(.+?)\*\*:?\s*(.*)$", line.strip())
        if not mm:
            continue
        head, body = mm.group(1).rstrip(":"), mm.group(2).strip().strip('"').strip("“”")
        if body.lower().startswith("as in chart") or "as in chart" in body.lower()[:14]:
            continue
        body = re.sub(r"\s*Tracts marked:.*$", "", body)
        body = body.replace("`", "")
        if len(body) > 330:
            body = body[:330].rsplit(". ", 1)[0] + "."
        out.append({"h": head, "t": body})
    return out


def sub_label(domain):
    return {"Suburban": "Suburbs"}


def build_glossary():
    g = pd.read_csv(FINAL / "glossary.csv")
    rows = []
    for _, r in g.iterrows():
        rows.append({k: (None if pd.isna(v) else str(v)) for k, v in r.items()})
    (ASSETS / "glossary.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf8")
    return rows


# ---------------------------------------------------------------- cross-topic page (public/compare/): data only; the page itself is hand-written
def build_compare():
    cd = FINAL / "cross_topic"
    meta = json.loads((cd / "measures.json").read_text(encoding="utf8"))
    T = pd.read_csv(cd / "cross_topic_tracts.csv", dtype={"geoid": str})
    P = pd.read_csv(cd / "cross_topic_pairs.csv")
    H = pd.read_csv(cd / "cross_topic_harder_on_both.csv", dtype=str)
    code = {"ok": 0, "use with care": 1, "no margin": 2, "no value": 3}
    ms = meta["measures"]
    tracts = {}
    for r in T.to_dict("records"):
        v = {m["id"]: [r6(r[m["id"]]), r6(r[m["id"] + "_moe"]), code[r[m["id"] + "_status"]], int(r[m["id"] + "_usable"])] for m in ms}
        tracts[r["geoid"]] = {"n": re.sub(r"^Census Tract\s*", "", r["census_tract"]), "a": "city" if r["syracuse_label"] == "Syracuse City" else "sub", "gq": int(r["gq_rank_excluded"]), "v": v}
    pairs = {f"{r.x}|{r.y}": [int(r.n), r6(r.spearman_rho), r6(r.pearson_r), r.strength, r.sentence] for r in P.itertuples()}
    harder = {f"{r.x}|{r.y}": (r.geoids.split(";") if isinstance(r.geoids, str) else []) for r in H.itertuples()}
    data = {"slug": "compare", "domain": "Connecting the topics", "year": "mostly ACS 2020 to 2024 (years differ by measure)", "title": "Connecting the topics", "measures": [{"id": m["id"], "label": m["label"], "short": m["short"], "unit": m["unit"], "dir": m["harder_direction"], "page": m["source_page"], "pageName": m["source_page_name"],
                                                       "year": m["year"], "hasMargin": m["has_margin"], "cut": r6(m["hardest_fifth_cutoff"]) if m["hardest_fifth_cutoff"] is not None else None, "usable": m["usable_tracts"]} for m in ms],
            "tracts": tracts, "order": list(T.geoid), "pairs": pairs, "harder": harder, "minTracts": meta["min_tracts"]}
    out = OUT / "compare"
    out.mkdir(exist_ok=True)
    (out / "data.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    print(f"compare: {len(ms)} measures, {len(pairs)} pairs, {len(tracts)} tracts")


def main():
    ASSETS.mkdir(parents=True, exist_ok=True)
    (ASSETS / "summaries").mkdir(exist_ok=True)
    shutil.copyfile(FINAL / "geo" / "onondaga_tracts_wgs84_rfc.geojson", ASSETS / "tracts.geojson")
    gl = build_glossary()
    tpl = (HERE / "template" / "page.template.html").read_text(encoding="utf8")
    for slug, folder, title, dom_label, docx in PAGES:
        cards, k = cards_for(folder)
        charts = charts_for(folder)
        if folder == "labor_entrepreneurship":  # cards 5 and 6 and the industry chart form the "Private sector" section
            for cc in cards:
                if cc["id"] in ("private_sector_share_pct", "education_health_share_pct"):
                    cc["section"] = "Private sector"
        if folder == "legal_services":  # one decimal everywhere on this page
            for cc in cards:
                cc["dec"] = 1
        for sec_name, ids_ in (k.get("sections") or {}).items():  # cards listed in kpi_spec "sections" sit under a second heading
            for cc in cards:
                if cc["id"] in ids_:
                    cc["section"] = sec_name
        if (FINAL / folder / f"{folder}_map_measures.csv").exists():
            measures, tracts, order = tracts_and_measures(folder)
        else:  # small pages: no tract map
            measures, tracts, order = [], {}, []
        md = str(k.get("map_default", "")).split(" ")[0]
        default = (md if any(m["id"] == md for m in measures) else next((m["id"] for m in measures if not m["optional"]), measures[0]["id"])) if measures else None
        kyear = cards[0]["year"] if cards else ""
        has_docx = (SUMM / docx).exists()
        if has_docx:
            shutil.copyfile(SUMM / docx, ASSETS / "summaries" / f"{slug}-summary.docx")
        data = {
            "slug": slug, "domain": dom_label, "title": title, "year": kyear,
            "areas": {a: AREA_LABEL[a] for a in AREA_ORDER},
            "cards": cards, "charts": charts,
            "measures": measures, "default": default, "tracts": tracts, "order": order,
            "notes": {kk: k[kk] for kk in ("note", "map_note") if kk in k},
            "footnotes": footnotes_for(folder),
            "summary": f"../assets/summaries/{slug}-summary.docx" if has_docx else None,
            "glossary_keys": [g["metric"] for g in gl if g["domain"] == dom_label],
        }
        pp = FINAL / folder / f"{folder}_points.csv"  # optional map pins (only the legal page has this file)
        if pp.exists():
            pdf = pd.read_csv(pp)
            data["points"] = [{"name": r.name, "address": r.address, "lat": float(r.lat), "lon": float(r.lon)} for r in pdf.itertuples()]
            data["heads"] = {"top": "Who may need free legal help?"}
        rp = FINAL / folder / f"{folder}_resources.json"
        if rp.exists():
            data["resources"] = json.loads(rp.read_text(encoding="utf8"))
        outdir = OUT / slug
        outdir.mkdir(exist_ok=True)
        (outdir / "data.json").write_text(json.dumps(soften(data), ensure_ascii=False, separators=(",", ":")), encoding="utf8")
        html = tpl.replace("{{TITLE}}", title).replace("{{DOMAIN}}", dom_label).replace("{{SLUG}}", slug)
        (outdir / "index.html").write_text(html, encoding="utf8")
        print(f"{slug}: {len(cards)} cards, {len(data['charts'])} charts, {len(measures)} map measures, {len(tracts)} tracts")
    build_compare()


if __name__ == "__main__":
    main()
