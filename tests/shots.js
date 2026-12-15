// Screenshot every page at 725 px into site/_screenshots/ (gitignored) and report console errors.
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "public");
const SLUGS = ["demographics","income","housing","employment","education","disability","health-wellness","digital-technology","language","veterans"];
const MIME = { ".html":"text/html", ".js":"text/javascript", ".css":"text/css", ".json":"application/json", ".geojson":"application/json", ".docx":"application/octet-stream" };
function serve() {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { "content-type": MIME[path.extname(f)] || "text/plain" }); fs.createReadStream(f).pipe(r);
    }).listen(0, () => res(s));
  });
}
(async () => {
  const srv = await serve(), base = "http://localhost:" + srv.address().port;
  const b = await chromium.launch(); const only = process.argv[2];
  for (const slug of SLUGS) {
    if (only && only !== slug) continue;
    const pg = await b.newPage({ viewport: { width: 725, height: 900 } }); const errs = [];
    pg.on("console", m => { if (m.type() === "error") errs.push(m.text()); }); pg.on("pageerror", e => errs.push(String(e)));
    await pg.goto(`${base}/${slug}/`); await pg.waitForSelector(".card"); await pg.waitForTimeout(300);
    await pg.screenshot({ path: path.join(__dirname, "..", "_screenshots", slug + ".png"), fullPage: true });
    console.log(slug, errs.length ? "ERRORS " + errs.join(" | ") : "ok"); await pg.close();
  }
  await b.close(); srv.close();
})();
