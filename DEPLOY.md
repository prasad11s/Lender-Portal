# Deploy: step by step

Repository: `6_app/site`; Netlify publishes its `public/` folder (it is its own git repository already, with the first commits made).

## 1. Check the pages build and pass
```
cd 6_app/site
python build_site.py
npm install
npx playwright install chromium
node tests/run_playwright.js
```
Open `tests/results_playwright.md`. Read the "Checklist mismatches" list before you publish.

## 2. Put it on GitHub
1. On github.com click **New repository**. Name it, for example, `lender-center-dashboards`. Keep it **Private**. Do not add a README.
2. In a terminal inside `6_app/site`:
```
git remote add origin https://github.com/<your-account>/lender-center-dashboards.git
git push -u origin main
```
`.env`, `node_modules/` and `_screenshots/` are in `.gitignore`, so no key and no screenshots are uploaded. Check on GitHub that there is no `.env` file.

## 3. Connect Netlify
1. At app.netlify.com choose **Add new site > Import an existing project > GitHub** and pick the repository.
2. Build command: leave empty. Publish directory: `public`. Netlify reads `netlify.toml` for the publish and function folders (`public`, `netlify/functions`). `ALLOWED_ORIGIN` does not depend on these paths.
3. Click **Deploy**. The first deploy will work for the pages; the assistant needs step 4.

## 4. Set the environment variables
Site configuration > Environment variables > Add a variable. Names are exact:

| Name | Value |
|---|---|
| LLM_BASE_URL | the provider's OpenAI-compatible address, e.g. `https://api.openai.com/v1` |
| LLM_MODEL | the main model name |
| LLM_API_KEY | your key (tick **Contains secret values**) |
| LLM_FALLBACK_MODEL | optional second model used when the first fails or is rate limited |
| ALLOWED_ORIGIN | your Netlify address, e.g. `https://lender-dashboards.netlify.app` (add your custom domain after a comma if you have one). Use the Netlify address, not the WordPress address: the page runs inside the iframe and calls the function from the Netlify address. |
| DAILY_LIMIT | `15` (questions per visitor per day) |
| MAX_TOKENS | `400` |

Then **Deploys > Trigger deploy > Deploy site** so the function picks them up.

## 5. Set a spending cap at the provider (do this before sharing the link)
In the provider's billing page set a **monthly hard limit** (for example $10) and an email alert at half of it. A hard limit stops spending even if someone abuses the assistant. If the provider offers per-key limits, use a key made only for this site.

## 6. Run the golden tests: paid model first, then a free one
Do this on your computer, not on Netlify.
1. `cp .env.example .env` and fill in the paid model. Also set `DAILY_LIMIT=100` (20 questions are more than the normal limit).
2. Terminal A: `npx netlify dev` (waits on http://localhost:8888).
3. Terminal B: `node tests/run_golden.js`. This writes `tests/results_<model>.md`.
4. Stop netlify dev. Change `LLM_MODEL` (and `LLM_BASE_URL` / key if the free model is at another provider) in `.env`. Start netlify dev again and run step 3 again.
5. Open both result files. Compare the score, the failed checks and the answers. Choose the model, then put it in Netlify's `LLM_MODEL`.

The golden test uses the real model, so it costs a few cents on a paid model.

## 7. Add the pages to WordPress
For each page open the WordPress page, add a **Custom HTML** block and paste the snippet for that page from `EMBED.md` (replace `<site>` with your Netlify address). Preview the page and ask the assistant one question.

## After the data changes
Run `python build_site.py`, `node tests/run_playwright.js`, then `git add -A`, `git commit`, `git push`. Netlify redeploys by itself.
