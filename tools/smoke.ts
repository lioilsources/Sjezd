// Headless smoke run (desktop keyboard): menu -> ready -> countdown -> gate + pole pushes -> ride -> restart.
// Screenshots go to run/. Usage: npm run smoke -- [url]
import { chromium } from "playwright";

const url = process.argv[2] ?? "http://localhost:5188/";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(`${url}${url.includes("?") ? "&" : "?"}lang=cs&scale=2`);
await page.waitForTimeout(1500);
await page.screenshot({ path: "run/smoke-0-menu.png" });
await page.locator('button[data-act="mode-manual"]').click();
await page.locator('button[data-act="disc-sjezd"]').click();
await page.waitForTimeout(300);
await page.screenshot({ path: "run/smoke-1-ready.png" });
await page.keyboard.press("Space");
await page.waitForSelector(".countdown", { state: "visible" });
await page.screenshot({ path: "run/smoke-2-countdown.png" });
await page.waitForSelector(".start-ui", { state: "visible", timeout: 10000 });
console.log("start:", await page.locator(".start-text").textContent());
await page.keyboard.press("Space");
for (const k of ["ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight"]) {
  await page.waitForTimeout(250);
  await page.keyboard.press(k);
}
await page.screenshot({ path: "run/smoke-3-poles.png" });
await page.keyboard.down("ArrowUp");
await page.waitForTimeout(3000);
await page.screenshot({ path: "run/smoke-4-run.png" });
await page.keyboard.up("ArrowUp");
console.log("hud:", await page.locator(".hud-info").textContent(), "|", await page.locator(".hud-time").textContent());
const t0 = Date.now();
await page.keyboard.press("KeyR");
await page.waitForFunction(`document.querySelector(".overlay h2")?.textContent?.includes("Sjezd")`);
console.log("restart -> ready:", Date.now() - t0, "ms");
console.log("time after restart:", await page.locator(".hud-time").textContent());
await page.keyboard.press("Escape");
await page.waitForSelector(".overlay .tiles");
console.log("back in menu: ok");
console.log("errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
process.exit(errors.length ? 1 : 0);
