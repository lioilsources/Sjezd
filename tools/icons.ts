// npm run icons: renders public/icon.svg into the PNG icons the page and the store need.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const svg = readFileSync("public/icon.svg", "utf8");
const OUT: [string, number][] = [["public/icon-512.png", 512], ["public/icon-192.png", 192], ["public/apple-touch-icon.png", 180]];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
for (const [path, size] of OUT) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{width:${size}px;height:${size}px;display:block}</style>${svg}`);
  await page.screenshot({ path, omitBackground: false });
  await page.close();
  console.log(path);
}
await browser.close();
