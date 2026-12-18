// Headless smoke run: load the page, start a run, hold keys, save screenshots to run/.
// Usage: npm run smoke -- [url]
import { chromium } from "playwright";

const url = process.argv[2] ?? "http://localhost:5188/";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(url);
await page.waitForTimeout(1500);
await page.screenshot({ path: "run/smoke-0-ready.png" });
await page.keyboard.press("Space");
await page.keyboard.down("ArrowUp");
await page.waitForTimeout(3000);
await page.screenshot({ path: "run/smoke-1-run.png" });
await page.keyboard.down("ArrowLeft");
await page.waitForTimeout(1200);
await page.screenshot({ path: "run/smoke-2-left.png" });
await page.keyboard.up("ArrowLeft");
await page.waitForTimeout(4000);
await page.screenshot({ path: "run/smoke-3-later.png" });
const hud = await page.locator(".hud-info").textContent();
console.log("hud:", hud);
console.log("errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
