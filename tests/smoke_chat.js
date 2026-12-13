// Quick end-to-end check of the chat loop with the fake model (no key needed).
const { chromium } = require("playwright"); const { start } = require("./dev_server");
(async () => {
  const s = await start(); const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 725, height: 900 } });
  const errs = []; pg.on("pageerror", e => errs.push(String(e))); pg.on("console", m => m.type() === "error" && errs.push(m.text()));
  await pg.goto(s.base + "/demographics/"); await pg.waitForSelector("#askq");
  await pg.fill("#askq", "people of color"); await pg.click("#askbtn");
  await pg.waitForFunction(() => document.querySelectorAll(".msg.a").length && !/Looking/.test(document.querySelector(".msg.a").textContent), null, { timeout: 15000 });
  console.log("answer:", await pg.textContent(".msg.a"));
  await pg.fill("#askq", "draw a map of people of color"); await pg.click("#askbtn");
  await pg.waitForSelector(".chartarea .amap svg path", { timeout: 15000 });
  console.log("map paths:", await pg.locator(".chartarea .amap path").count(), "errors:", errs);
  await pg.screenshot({ path: __dirname + "/../_screenshots/chat_demo.png", fullPage: true });
  await b.close(); s.close();
})();
