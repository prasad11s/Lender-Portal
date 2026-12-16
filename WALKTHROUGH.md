# Walkthrough, in plain words

## What this is
Thirteen topic pages (Demographics, Income, Housing and so on) and a Volunteering note page. Each page looks like the Power BI page: four number cards, one or two charts, a map of the 142 census tracts, a "Find a tract" box, the highest and lowest 10 tracts, and short notes. At the bottom is a chat box, "Ask about this page".

## The files, one by one
- **build_site.py**: reads the final data in `3_data_final/` and writes everything the site needs. Run it again whenever the data changes. It only reads the data; it never changes it.
- **template/page.template.html**: the one page layout. All thirteen topic pages come from it.
- **public/** is the folder Netlify serves; everything below marked `assets/` or a page folder lives inside it.
- **assets/page.js and page.css**: draw the cards, charts, map, tract search and ranking. The same code runs on every page; only each page's `data.json` differs.
- **`<slug>/data.json`**: that page's numbers (cards, chart values, every tract's value and margin of error). **`<slug>/index.html`** is the small page that loads it.
- **assets/tracts.geojson**: the tract outlines for the map. **glossary.json**: the plain-word definitions. **summaries/**: the Word summaries linked at the bottom of each page.
- **assets/tools.js**: six small lookups the assistant can use (below).
- **assets/assistant.js**: the chat box. It sends the question out, runs the lookups the model asks for, and draws any chart.
- **netlify/functions/chat.js**: the one piece of server code. It holds the secret key and talks to the AI service.
- **tests/**: automatic checks and the 20 test questions.
- **.env.example, netlify.toml**: settings templates. **DEPLOY.md, EMBED.md**: how to publish and embed.

## Why tools instead of letting the AI write database queries
If the AI wrote free SQL it could ask for the wrong table, mix years, divide the wrong numbers, or return a raw figure without its margin of error. Here the AI can only pick from six fixed lookups (find a measure, area values, one tract, top and bottom, explain a term, draw a chart). Each lookup was written and tested by us, always returns the year and the margin of error, and refuses things the project already refuses (for example, ranking a measure where most tracts are unreliable). The AI only turns the result into a short sentence. For charts it names a measure and a chart type; the page draws it, so there is no AI-written chart code to go wrong.

## How the key is protected
The key lives only in Netlify's environment variables. The browser never sees it: it sends the question to our own address (`/.netlify/functions/chat`), and only that function adds the key when it calls the AI service. The repository has no key (`.env` is ignored; `.env.example` has placeholders). The function also checks the website address, caps each visitor's questions per day, and limits the length of every answer. Set a spending limit at the AI provider as a last safety net.

## Guardrails
- The assistant answers only from lookup results, gives the data year and the margin of error, and says "use with care" when a figure is flagged.
- No advice, opinions or causes. Off-topic questions get a polite refusal. Missing data gets "I don't have that."
- Answers stay under 120 words. The system rules are in the function, not in the browser, so a visitor can't change them from the page.
- Limits: a visitor's daily count is kept per internet address; if Netlify's storage isn't available it falls back to memory, which resets when the function restarts. A language model can still make mistakes, which is why we test it with the 20 golden questions and compare models before choosing one.

## Three interview questions
**1. How do you stop the assistant from making up numbers?**
It never reads the data itself. It must call a lookup, and the lookup returns the exact figure, year and margin from our final files. The rules tell it to answer only from those results, and the golden test checks 20 sample questions against known numbers.

**2. Why a Netlify function instead of calling the AI from the browser?**
A key placed in browser code can be copied by anyone and run up the bill. The function keeps the key on the server, enforces the daily limit, and lets us change model or provider by changing settings, without changing the website.

**3. How do you know the pages show the same numbers as Power BI?**
A Playwright test opens every page, clicks each area button and compares every card with the Power BI check lists. 120 of 120 card values match. It also checks the tools against the final CSV files and lists the few tract rows where a check list and the final file disagree.
