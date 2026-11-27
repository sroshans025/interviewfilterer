// Renders static/icons/mark.svg to PNG icons and a favicon.ico (PNG-in-ICO).
// Usage: node scripts/icons.mjs
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";

const svg = readFileSync("static/icons/mark.svg", "utf8");
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage();
async function render(size, pad = 0, bg = "transparent") {
  await p.setViewportSize({ width: size, height: size });
  const inner = size - pad * 2;
  await p.setContent(`<html><body style="margin:0;background:${bg}"><div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">${svg.replace("<svg ", `<svg width="${inner}" height="${inner}" `)}</div></body></html>`);
  return p.screenshot({ omitBackground: bg === "transparent", type: "png" });
}
const png32 = await render(32);
const png48 = await render(48);
writeFileSync("static/icons/favicon-32.png", png32);
writeFileSync("static/icons/apple-touch-icon.png", await render(180, 18, "#f6f4ef"));
writeFileSync("static/icons/icon-512.png", await render(512, 48, "#f6f4ef"));
await b.close();

// favicon.ico containing 32px and 48px PNG images
const images = [[32, png32], [48, png48]];
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
let offset = 6 + 16 * images.length;
const dirs = images.map(([size, data]) => {
  const d = Buffer.alloc(16);
  d.writeUInt8(size, 0); d.writeUInt8(size, 1); d.writeUInt16LE(1, 4); d.writeUInt16LE(32, 6);
  d.writeUInt32LE(data.length, 8); d.writeUInt32LE(offset, 12);
  offset += data.length;
  return d;
});
writeFileSync("static/icons/favicon.ico", Buffer.concat([header, ...dirs, ...images.map(([, d]) => d)]));
console.log("icons written");
