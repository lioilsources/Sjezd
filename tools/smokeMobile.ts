// Headless phone smoke run: landscape, touch layout, tap to start, stick drag. Screenshots to run/.
import { chromium } from "playwright";

const url = process.argv[2] ?? "http://localhost:5188/";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(url);
await page.waitForTimeout(1500);
await page.screenshot({ path: "run/mobile-0-ready.png" });
await page.locator('button[data-act="ctl-touch"]').tap();
await page.waitForTimeout(400);
await page.screenshot({ path: "run/mobile-1-touch.png" });
await page.touchscreen.tap(600, 250);
await page.waitForTimeout(1500);
// drag the stick from the left half via synthetic pointer events
// a string keeps the bundler's helper names out of the page context
await page.evaluate(`(() => {
  const ev = (type, x, y) =>
    window.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: "touch", clientX: x, clientY: y, bubbles: true }));
  ev("pointerdown", 200, 250);
  ev("pointermove", 250, 230);
})()`);
await page.waitForTimeout(800);
await page.screenshot({ path: "run/mobile-2-stick.png" });
console.log("hud:", await page.locator(".hud-info").textContent());
console.log("errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
