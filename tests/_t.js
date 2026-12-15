const {chromium}=require("playwright");const {start}=require("./dev_server");
(async()=>{const s=await start();const b=await chromium.launch();const pg=await b.newPage();
await pg.goto(s.base+"/employment/");await pg.waitForSelector("#chart-groups .tiles");
const st=async()=>console.log(await pg.evaluate(()=>[...document.querySelectorAll("#chart-groups .tiles")].map(t=>[...t.querySelectorAll("button")].map(b=>b.textContent+":"+b.getAttribute("aria-pressed")).join(" | ")).join("  //  ")), await pg.evaluate(()=>[...document.querySelectorAll("#chart-groups .gv")].map(x=>x.textContent).join(",")));
await st();await pg.click('#chart-groups .tiles[data-ax="meas"] button:nth-child(2)');await st();
await pg.click('#chart-groups .tiles[data-ax="set"] button:nth-child(2)');await st();
await b.close();s.close();})();
