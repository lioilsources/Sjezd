// npm run shots -- [url]: 8 fixed places on the track for every discipline into docs/shots/ (plan ch. 17, M4),
// for comparison with the reference pictures; plus a bob start from the menu and a result card into run/.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:5188/";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const errors: string[] = [];
/** Share of the timed track for the 8 places. */
const PLACES = [0.04, 0.16, 0.28, 0.4, 0.52, 0.64, 0.78, 0.92];
const VIEWS = { landscape: { width: 960, height: 540 }, portrait: { width: 390, height: 844 } };
mkdirSync("docs/shots", { recursive: true });
for (const d of ["sjezd", "bob", "skeleton", "sane"]) {
  for (const [view, viewport] of Object.entries(VIEWS)) {
    const page = await browser.newPage({ viewport });
    page.on("pageerror", (e) => errors.push(`${d}: ${e}`));
    page.on("console", (m) => { if (m.type() === "error") errors.push(`${d}: ${m.text()}`); });
    await page.goto(`${base}?debug&fixedres&lang=cs&d=${d}`);
    await page.waitForFunction("window.sjezdSeek && window.sjezdLength && window.sjezdReady && window.sjezdReady()");
    await page.addStyleTag({ content: ".lil-gui{display:none!important}" });
    const len = (await page.evaluate("window.sjezdLength()")) as number;
    for (const [i, f] of PLACES.entries()) {
      await page.evaluate(`window.sjezdSeek(${Math.round(f * len)})`);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `docs/shots/${d}-${view}-${i + 1}.jpg`, type: "jpeg", quality: 78 });
    }
    if (view === "landscape") console.log(d, "budget:", await page.evaluate("window.sjezdStats()"));
    await page.close();
  }
  console.log(d, "8 places x 2 views");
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
