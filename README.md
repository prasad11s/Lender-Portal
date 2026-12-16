# Lender Center dashboard site

Thirteen topic dashboard pages for Onondaga County, each with an "Ask about this page" assistant, plus one Volunteering note page. Plain HTML, CSS and JavaScript, hosted on Netlify. Staff guide: "Lender Portal Handover Guide.docx" in the handover folder.

```
site/
  build_site.py            reads 3_data_final/ and writes every page
  template/page.template.html   the one page template
  public/                       everything Netlify serves (publish folder)
  public/index.html             list of the 14 pages, so "/" works
  public/assets/page.js, page.css   the page: cards, charts, map, ranking
  public/assets/tools.js, assistant.js   the assistant's tools and chat panel
  public/assets/tracts.geojson, glossary.json, summaries/*.docx   copied by build_site.py
  public/<slug>/index.html, data.json   one folder per page (13 built by build_site.py; volunteerism/ is written by hand)
  netlify/functions/chat.js     the only server code (holds the API key)
  netlify.toml, .env.example, DEPLOY.md, EMBED.md, WALKTHROUGH.md
  tests/                        Playwright checks, golden questions, runner
```

## Rebuild the pages

You need Python 3 with pandas. After any change in `3_data_final/` (or to the template):

```
cd 6_app/site
python build_site.py
```

This rewrites `public/<slug>/index.html`, `public/<slug>/data.json` and the files in `public/assets/` that it copies (map, glossary, Word summaries). It never changes `1_data_raw/` or `3_data_final/`.

## Preview on your computer

```
cd 6_app/site
python -m http.server 8080
```

Open http://localhost:8080/demographics/ (or any other slug). The pages, charts and map work. The assistant box needs the Netlify function, so it will say it is not available here. To try the assistant locally, copy `.env.example` to `.env`, fill it in, and run `npx netlify dev` (opens on http://localhost:8888).

## Tests

```
npm install
npx playwright install chromium
node tests/run_playwright.js      the first 10 pages: area buttons vs the checklists, every tool; screenshots to _screenshots/
node tests/run_playwright_new.js  Labor and Entrepreneurship, Arts and Culture, Access to legal help, Volunteering
node tests/run_golden.js          20 questions through the function (needs netlify dev, a key and DAILY_LIMIT=100)
```

Results are written to `tests/results_playwright.md` and `tests/results_<model>.md`. See DEPLOY.md for the full order.
