// Regenerates static/og-image.png (social share preview) from the landing page hero.
// Usage: BASE_URL=http://127.0.0.1:5056 node scripts/og-image.mjs
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await p.addInitScript(() => localStorage.setItem("if:theme", "light"));
await p.goto(process.env.BASE_URL + "/", { waitUntil: "networkidle" });
await p.addStyleTag({ content: "header{display:none!important} main>section:first-child{padding-top:56px!important}" });
await p.waitForTimeout(2000); // let the highlighter and pen animations finish
await p.screenshot({ path: "static/og-image.png" });
await b.close();
