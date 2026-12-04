/** Dev helper: render a JS page in headless Chromium and print visible text + same-origin links. */
import { chromium } from "playwright";
async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ userAgent: "SumarplanBot/0.1 (+university research prototype; respects robots.txt)", locale: "is-IS" });
  for (const url of process.argv.slice(2)) {
    const page = await ctx.newPage();
    try {
      await page.goto(url, { waitUntil: "networkidle", timeout: 45000 });
      await page.waitForTimeout(1500);
      const text = await page.evaluate(() => document.body.innerText);
      const links = await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => (a as HTMLAnchorElement).href).filter((h) => h.includes("/shop/")));
      console.log(`### ${url}\n${text.slice(0, Number(process.env.MAX ?? 4000))}\n--- links (${links.length})\n${[...new Set(links)].slice(0, 40).join("\n")}`);
    } catch (e) { console.log(`### ${url}\nFAILED ${(e as Error).message}`); }
    await page.close();
  }
  await browser.close();
}
main();
