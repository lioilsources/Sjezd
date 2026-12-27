// Headless phone smoke run: menu, settings, touch layout, skeleton push start with taps, stick drag, portrait. Screenshots to run/.
import { chromium } from "playwright";

// ?scale=2 renders coarser: the software renderer is too slow for the sim to keep real time at full size
const arg = process.argv[2] ?? "http://localhost:5188/";
const url = `${arg}${arg.includes("?") ? "&" : "?"}scale=2`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(url);
await page.waitForTimeout(1500);
await page.screenshot({ path: "run/mobile-0-menu.png" });
await page.locator('button[data-act="settings"]').tap();
await page.waitForTimeout(300);
await page.screenshot({ path: "run/mobile-1-settings.png" });
await page.locator('button[data-act="ctl-touch"]').tap();
await page.locator('button[data-act="back"]').tap();
await page.locator('button[data-act="disc-skeleton"]').tap();
await page.waitForTimeout(400);
await page.screenshot({ path: "run/mobile-2-ready.png" });
await page.touchscreen.tap(600, 200);
await page.waitForSelector(".start-ui", { state: "visible", timeout: 30000 });
// push run: alternate the halves, tap the start button (bottom centre) once the prompt says so
const tap = (id: number, x: number, y: number) => page.evaluate(`(() => {
  const ev = (type) => window.dispatchEvent(new PointerEvent(type, { pointerId: ${id}, pointerType: "touch", clientX: ${x}, clientY: ${y}, bubbles: true }));
  ev("pointerdown"); setTimeout(() => ev("pointerup"), 60);
})()`);
let shot = false;
for (let i = 0; i < 80; i++) {
  if (!(await page.locator(".start-ui").isVisible())) break;
  if (!shot && i === 6) { await page.screenshot({ path: "run/mobile-3-push.png" }); shot = true; }
  const hot = await page.locator(".start-ui.hot").count();
  if (hot) await tap(30, 422, 312);
  else await tap(20 + (i % 2), i % 2 ? 650 : 200, 150);
  await page.waitForTimeout(280);
}
console.log("start done:", !(await page.locator(".start-ui").isVisible()));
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
await page.screenshot({ path: "run/mobile-4-stick.png" });
console.log("hud:", await page.locator(".hud-info").textContent(), "|", await page.locator(".hud-speed").textContent());
// portrait phone held upright: the game stays in portrait (Ol1n 25. 12.)
const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const pp = await pctx.newPage();
pp.on("pageerror", (e) => errors.push(String(e)));
await pp.goto(url);
await pp.waitForTimeout(1500);
console.log("portrait stage:", await pp.evaluate(`(() => { const s = document.getElementById("stage"); const c = document.getElementById("c"); return s.className + " canvas " + c.width + "x" + c.height; })()`));
await pp.screenshot({ path: "run/mobile-5-portrait-menu.png" });
await pp.locator('button[data-act="settings"]').tap();
await pp.waitForTimeout(300);
await pp.screenshot({ path: "run/mobile-6-portrait-settings.png" });
await pp.locator('button[data-act="ctl-touch"]').tap();
await pp.locator('button[data-act="back"]').tap();
await pp.locator('button[data-act="disc-sjezd"]').tap();
await pp.waitForTimeout(300);
await pp.screenshot({ path: "run/mobile-7-portrait-ready.png" });
await pp.touchscreen.tap(195, 300);
await pp.waitForSelector(".start-ui", { state: "visible", timeout: 30000 });
const ptap = (id: number, x: number, y: number) => pp.evaluate(`(() => {
  const ev = (type) => window.dispatchEvent(new PointerEvent(type, { pointerId: ${id}, pointerType: "touch", clientX: ${x}, clientY: ${y}, bubbles: true }));
  ev("pointerdown"); setTimeout(() => ev("pointerup"), 60);
})()`);
await pp.screenshot({ path: "run/mobile-8-portrait-gate.png" });
await ptap(40, 195, 844 - 78);
for (let i = 0; i < 4; i++) {
  await pp.waitForTimeout(400);
  await ptap(41 + i, i % 2 ? 300 : 90, 400);
}
console.log("portrait start done:", !(await pp.locator(".start-ui").isVisible()));
await pp.waitForTimeout(1500);
await pp.evaluate(`(() => {
  const ev = (type, x, y) =>
    window.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: "touch", clientX: x, clientY: y, bubbles: true }));
  ev("pointerdown", 100, 600);
  ev("pointermove", 140, 580);
})()`);
await pp.waitForTimeout(800);
console.log("portrait stick:", await pp.evaluate(`(() => { const k = document.querySelector(".stick-base"); return k ? getComputedStyle(k).display + " " + k.style.left + "," + k.style.top : "none"; })()`));
console.log("portrait hud:", await pp.locator(".hud-time").textContent(), "|", await pp.locator(".hud-speed").textContent());
await pp.screenshot({ path: "run/mobile-9-portrait-run.png" });
console.log("errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
