// Puts the raw README screenshots (docs/images/raw, from readme-shots.mjs) into a soft window frame.
// Usage: npm i --no-save playwright-core && node scripts/frame-shots.mjs
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

let pw;
try { pw = await import("playwright-core"); } catch { pw = await import("playwright"); }
const RAW = "docs/images/raw", OUT = "docs/images";
const channel = process.env.PW_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined);

// background per shot, so a row of two images reads as a pair
const BG = {
  shelf: ["#d9f7e6", "#fff7d6"],
  mine: ["#e0f2fe", "#ecfdf5"],
  detail: ["#fef3c7", "#ecfdf5"],
  checklist: ["#dcfce7", "#e0f2fe"],
  resubmit: ["#ede9fe", "#fce7f3"],
  notes: ["#fde68a", "#fbcfe8"],
};

// shots that only need the detail drawer: crop to its right-hand part (fraction of the raw width)
const CROP = { detail: 0.664, checklist: 0.664, resubmit: 0.664 };

const browser = await pw.chromium.launch(channel ? { channel } : {});
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const file of readdirSync(RAW).filter((f) => f.endsWith(".png"))) {
  const name = path.basename(file, ".png");
  const data = readFileSync(path.join(RAW, file)).toString("base64");
  const [a, b] = BG[name] ?? ["#ecfdf5", "#fef9c3"];
  const chrome = name !== "notes";
  const crop = CROP[name];
  const width = crop ? 560 : 1440; // image width in the output, px
  const img = crop
    ? `<div style="width:${width}px;overflow:hidden"><img src="data:image/png;base64,${data}" style="display:block;width:${width / (1 - crop)}px;margin-left:${-width * crop / (1 - crop)}px"></div>`
    : `<img src="data:image/png;base64,${data}" style="display:block;width:${width}px">`;
  const pad = crop ? "40px 44px" : "64px 80px";
  await page.setViewportSize({ width: width + 160, height: 400 });
  await page.setContent(`<!doctype html><html><body style="margin:0">
    <div id="f" style="display:inline-block;padding:${pad};background:linear-gradient(135deg,${a},${b})">
      <div style="border-radius:18px;overflow:hidden;background:#fff;box-shadow:0 24px 60px -12px rgba(30,41,59,.35),0 0 0 1px rgba(30,41,59,.08)">
        ${chrome ? `<div style="height:40px;background:#f6f5f8;border-bottom:1px solid #e7e4ec;display:flex;align-items:center;gap:9px;padding:0 18px">
          <i style="width:13px;height:13px;border-radius:50%;background:#ff5f57"></i>
          <i style="width:13px;height:13px;border-radius:50%;background:#febc2e"></i>
          <i style="width:13px;height:13px;border-radius:50%;background:#28c840"></i></div>` : ""}
        ${img}
      </div>
    </div></body></html>`);
  await page.waitForFunction(() => document.images[0].complete);
  await page.locator("#f").screenshot({ path: path.join(OUT, file) });
  console.log("framed", file);
}
await browser.close();
