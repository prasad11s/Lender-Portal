// Runs the golden runner against the fake model (checks the runner itself, NOT model quality).
const { start } = require("./dev_server");
(async () => { const s = await start({ dailyLimit: 100 }); process.argv.push("--url", s.base, "--model", "mock-model"); require("./run_golden.js"); setTimeout(() => { s.close(); process.exit(0); }, 4000); })();
