// Regenerates static/og-image.png (social share preview) from the running app's hero.
// Usage: BASE_URL=http://127.0.0.1:5055 node scripts/og-image.mjs
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await p.addInitScript(() => localStorage.setItem("if:privacy-ack", "1"));
await p.goto(process.env.BASE_URL + "/", { waitUntil: "networkidle" });
await p.addStyleTag({ content: "aside, header, nav, main > div:first-child { display:none !important } .lg\:pl-60{padding-left:0!important} main{padding-top:40px!important} main section.grid.gap-4{display:none!important}" });
await p.evaluate(() => { document.querySelector("#root > div").style.paddingLeft = "0"; });
await p.waitForTimeout(300);
await p.screenshot({ path: "static/og-image.png" });
await b.close();
