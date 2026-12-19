// npm run shots -- [url]: every trough discipline frozen at fixed places, plus a real start from the menu.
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
// switch discipline from the menu and ride
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on("pageerror", (e) => errors.push(`menu: ${e}`));
await page.goto(`${base}?lang=cs&d=sjezd`);
await page.waitForTimeout(800);
for (const d of ["sane", "sjezd", "skeleton", "bob"]) {
  await page.locator(`button[data-act="disc-${d}"]`).click();
  await page.waitForFunction(`document.querySelector('button.on[data-act="disc-${d}"]')`);
}
await page.keyboard.press("Space");
await page.waitForTimeout(3000);
console.log("bob hud:", await page.locator(".hud-info").textContent(), "|", await page.locator(".hud-speed").textContent(), "|", await page.locator(".hud-flags").textContent());
await page.screenshot({ path: "run/shot-menu-run.png" });
console.log("errors:", errors.length ? errors.join("\n") : "none");
await browser.close();
process.exit(errors.length ? 1 : 0);
