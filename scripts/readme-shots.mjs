// Takes the README screenshots with demo data (never your own favourites or notes).
// Usage: npm run build && npx vite preview --port 4173   (in another terminal)
//        npm i --no-save playwright-core && node scripts/readme-shots.mjs
// On Windows it drives the installed Microsoft Edge; set PW_CHANNEL="" to use Playwright's Chromium.
import { mkdirSync, readFileSync } from "node:fs";

let pw;
try { pw = await import("playwright-core"); } catch { pw = await import("playwright"); }
const { chromium } = pw;
const URL = process.env.SHOT_URL ?? "http://localhost:4173";
const OUT = "docs/images/raw";
const channel = process.env.PW_CHANNEL ?? (process.platform === "win32" ? "msedge" : undefined);
mkdirSync(OUT, { recursive: true });

const DAY = 86400000;
const main = {
  starred: ["AI/IJCAI", "AI/ICML", "AI/ACL", "AI/AAAI", "DB/SIGKDD", "AI/AAMAS"],
  status: { "AI/IJCAI": "preparing", "AI/ICML": "submitted", "AI/ACL": "rebuttal", "AI/AAAI": "accepted", "DB/SIGKDD": "rejected", "AI/AAMAS": "preparing" },
  rebuttalAt: { "AI/ACL": Date.now() + 9 * DAY + 5 * 3600000 },
  checks: { "AI/IJCAI": { done: [], custom: ["导师过目最后一版"] } },
  notes: { "AI/IJCAI": "实验还差两组 ablation，周五前跑完。" },
  agentOnly: true,
};
const widget = {
  prefs: { preset: "glass", opacity: 0.5, scale: 1, seconds: true, memo: "今天也要好好写论文 ✍", showTodos: true, showMemo: true },
  todos: [
    { id: "1", text: "补 ablation 实验", done: false },
    { id: "2", text: "画 Figure 1（第 8 版）", done: false },
    { id: "3", text: "回复 reviewer #2", done: true },
  ],
};
const WALL = "linear-gradient(120deg,#312e81 0%,#7c3aed 35%,#db2777 70%,#f59e0b 100%)";

const browser = await chromium.launch(channel ? { channel } : {});
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 1360, height: 840 }, deviceScaleFactor: 2 });
await ctx.addInitScript(([m, w]) => {
  if (localStorage.getItem("demo-seeded")) return;
  localStorage.clear();
  localStorage.setItem("demo-seeded", "1");
  localStorage.setItem("duenote.main", JSON.stringify(m));
  localStorage.setItem("duenote.widget", JSON.stringify(w));
}, [main, widget]);

const p = await ctx.newPage();
p.on("pageerror", (e) => errors.push(String(e)));
await p.goto(URL + "/");
await p.waitForTimeout(2600);
await p.screenshot({ path: `${OUT}/shelf.png` });

await p.click("button[title=我的]");
await p.setViewportSize({ width: 1360, height: 1180 });
await p.waitForTimeout(500);
await p.screenshot({ path: `${OUT}/mine.png` });
await p.setViewportSize({ width: 1360, height: 840 });
await p.waitForTimeout(300);

const open = async (name) => {
  await p.locator(".book", { has: p.locator(".book-title", { hasText: new RegExp(`^${name}$`) }) }).first().click();
  await p.waitForTimeout(500);
};
await open("IJCAI");
for (const i of [0, 1, 2]) await p.locator(".check-list li label").nth(i).click();
await p.locator("aside.detail").evaluate((e) => e.scrollTo(0, 0));
await p.waitForTimeout(300);
await p.mouse.move(10, 10);
await p.screenshot({ path: `${OUT}/detail.png` });
await p.locator("aside.detail").evaluate((e) => e.scrollTo(0, e.scrollHeight));
await p.waitForTimeout(300);
await p.screenshot({ path: `${OUT}/checklist.png` });
await p.keyboard.press("Escape");
await p.waitForTimeout(300);
await open("SIGKDD");
await p.locator(".sug-box").first().scrollIntoViewIfNeeded().catch(() => {});
await p.waitForTimeout(300);
await p.screenshot({ path: `${OUT}/resubmit.png` });

// Desktop note in several looks, laid out side by side on a colourful "wallpaper".
const w = await ctx.newPage();
w.on("pageerror", (e) => errors.push(String(e)));
await w.setViewportSize({ width: 280, height: 380 });
await w.goto(URL + "/widget.html");
await w.waitForTimeout(800);
await w.evaluate((bg) => { document.documentElement.style.background = bg; document.documentElement.style.backgroundAttachment = "fixed"; }, WALL);
const shots = [];
for (const [preset, label] of [["glass", "液态玻璃"], ["night", "夜色玻璃"], ["sakura", "樱花"], ["paper", "便签纸"]]) {
  await w.mouse.move(140, 190);
  await w.waitForTimeout(300);
  await w.click("button[title=外观设置]");
  await w.waitForTimeout(200);
  await w.locator(".w-chip", { hasText: label }).click();
  await w.click(".w-x");
  await w.mouse.move(-5, -5);
  await w.waitForTimeout(400);
  shots.push([label, (await w.screenshot()).toString("base64")]);
}
const board = await ctx.newPage();
await board.setViewportSize({ width: 1300, height: 500 });
await board.setContent(`<html><body style="margin:0;height:500px;display:flex;gap:22px;align-items:center;justify-content:center;
  background:${WALL};font-family:system-ui,'Microsoft YaHei',sans-serif">
  ${shots.map(([l, b]) => `<figure style="margin:0;text-align:center"><img src="data:image/png;base64,${b}" style="width:280px;height:380px;border-radius:20px;box-shadow:0 18px 40px rgba(0,0,0,.25)">
  <figcaption style="color:#fff;opacity:.85;font-size:15px;margin-top:10px;letter-spacing:.05em">${l}</figcaption></figure>`).join("")}
</body></html>`);
await board.waitForTimeout(300);
await board.screenshot({ path: `${OUT}/notes.png` });

await browser.close();
console.log(errors.length ? "page errors:\n" + errors.join("\n") : "no page errors");
for (const f of ["shelf", "mine", "detail", "checklist", "resubmit", "notes"]) {
  console.log(f, Math.round(readFileSync(`${OUT}/${f}.png`).length / 1024) + " KB");
}
