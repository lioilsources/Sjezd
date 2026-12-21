// npm run shots -- [url]: every trough discipline frozen at fixed places, plus a bob start from the menu.
// Screenshots go to run/.
import { chromium } from "playwright";

const base = process.argv[2] ?? "http://localhost:5188/";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors: string[] = [];
const PLACES: Record<string, number[]> = { bob: [60, 160, 290, 660], skeleton: [290, 660], sane: [290, 660] };
for (const [d, places] of Object.entries(PLACES)) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on("pageerror", (e) => errors.push(`${d}: ${e}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${d}: ${m.text()}`); });
  await page.goto(`${base}?debug&lang=cs&d=${d}`);
  await page.waitForFunction("window.sjezdSeek");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `run/shot-${d}-ready.png` });
  for (const s of places) {
    await page.evaluate(`window.sjezdSeek(${s})`);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `run/shot-${d}-${s}.png` });
  }
  await page.close();
}
// pick bobsleigh from the menu, push off with alternating keys, jump in, ride
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on("pageerror", (e) => errors.push(`menu: ${e}`));
await page.goto(`${base}?lang=cs`);
await page.waitForTimeout(800);
await page.screenshot({ path: "run/shot-menu.png" });
await page.locator('button[data-act="disc-bob"]').click();
await page.keyboard.press("Space");
await page.waitForSelector(".start-ui", { state: "visible", timeout: 10000 });
for (let i = 0; i < 80 && (await page.locator(".start-ui").isVisible()); i++) {
  if (await page.locator(".start-ui.hot").count()) await page.keyboard.press("Space");
  else await page.keyboard.press(i % 2 ? "ArrowRight" : "ArrowLeft");
  await page.waitForTimeout(250);
}
await page.waitForTimeout(2000);
console.log("bob hud:", await page.locator(".hud-info").textContent(), "|", await page.locator(".hud-speed").textContent(), "|", await page.locator(".hud-flags").textContent());
await page.screenshot({ path: "run/shot-menu-run.png" });
await page.close();
// result card: the reference rider takes the luge close to the finish, the player rolls through it
const fin = await browser.newPage({ viewport: { width: 960, height: 540 } });
fin.on("pageerror", (e) => errors.push(`finish: ${e}`));
await fin.goto(`${base}?debug&lang=cs&d=sane`);
await fin.waitForFunction("window.sjezdSeek");
await fin.evaluate("window.sjezdSeek(1030, false)");
await fin.waitForSelector(".overlay.card", { timeout: 15000 });
await fin.waitForTimeout(500);
console.log("result:", (await fin.locator(".overlay").textContent())?.replace(/\s+/g, " "));
await fin.screenshot({ path: "run/shot-result.png" });
console.log("errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
process.exit(errors.length ? 1 : 0);
