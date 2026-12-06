/**
 * Dev helper: walk through the parent experience in a real browser (desktop + phone) against a
 * running dev server, using the summer 2026 demo. Prints what it checked; exits 1 on failure.
 *   BASE=http://localhost:3123 SHOTS=/tmp/shots npx tsx scripts/dev/e2e.ts
 */
import { chromium, type Browser, type Page } from "playwright";

const BASE = process.env.BASE ?? "http://localhost:3123";
const SHOTS = process.env.SHOTS;
const errors: string[] = [];
const visited = new Set<string>();
const icelandic: string[] = [];
let failures = 0;

function check(ok: boolean, what: string) {
  console.log(`${ok ? "✓" : "✗"} ${what}`);
  if (!ok) failures++;
}
async function shot(p: Page, name: string) {
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}
/** Lower-case Icelandic words that should not appear in parent-facing UI text (names are capitalised). */
const IS_WORDS = /(?<!\p{L})(vika|ára|kl\.|fyrir|eftir hádegi|júní|júlí|ágúst|hópur|dagar|pláss|skráning|verð|systkinaafsl\p{L}*|gæsla|námskeið)(?!\p{L})/giu;
async function scan(p: Page, label: string) {
  visited.add(new URL(p.url()).pathname + new URL(p.url()).search);
  const text = await p.locator("main").innerText();
  for (const m of text.matchAll(IS_WORDS)) {
    const at = m.index ?? 0;
    const line = text.slice(Math.max(0, text.lastIndexOf("\n", at) + 1), text.indexOf("\n", at) === -1 ? undefined : text.indexOf("\n", at));
    icelandic.push(`${label}: “${m[0]}” in “${line.trim().slice(0, 120)}”`);
  }
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(overflow <= 1, `${label}: no horizontal overflow (${overflow}px)`);
}
/** Wait until streamed content has replaced the loading skeleton. */
async function settled(p: Page) {
  await p.waitForLoadState("networkidle");
  await p.waitForFunction(() => !document.querySelector("main [aria-busy]:not([role=dialog] *)") || [...document.querySelectorAll("main [aria-busy]")].every((e) => !(e as HTMLElement).offsetParent), null, { timeout: 30000 });
}
async function go(p: Page, path: string) {
  await p.goto(BASE + path, { waitUntil: "networkidle" });
  await settled(p);
}

async function desktop(b: Browser) {
  const ctx = await b.newContext({ viewport: { width: 1360, height: 900 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`pageerror ${e.message}`));
  p.on("console", (m) => m.type() === "error" && errors.push(`console ${m.text().slice(0, 200)}`));

  // 1. Home (upcoming season) → switch to the 2026 demo from the header
  await go(p, "/");
  check((await p.locator("h1:visible").innerText()).includes("Your children’s summer, sorted."), "home headline");
  await scan(p, "home 2027");
  await shot(p, "d01-home-2027");
  await p.locator("summary[aria-label='Choose summer']").click();
  await p.getByRole("button", { name: /Summer 2026 demo/ }).click();
  await p.getByText("Summer 2026 demo · real activities from last summer").waitFor();
  check(true, "season switched to the 2026 demo from the header");
  await scan(p, "home 2026");
  await shot(p, "d02-home-2026");

  // 2. Plan wizard: two children, interests, area, a trip, one week off
  await p.getByRole("link", { name: /Plan your summer/ }).first().click();
  await p.waitForURL(/\/plan/);
  await p.getByPlaceholder("e.g. Sóla").first().fill("Sóla");
  await p.locator("select:visible").first().selectOption("2018");
  await p.getByRole("button", { name: "Add another child" }).click();
  await p.getByPlaceholder("e.g. Sóla").nth(1).fill("Kári");
  await p.locator("select:visible").nth(1).selectOption("2019");
  await shot(p, "d03-plan-children");
  await p.getByRole("button", { name: /Continue/ }).click();
  await p.getByRole("button", { name: "Arts & crafts" }).first().click();
  await p.getByRole("button", { name: "Nature & outdoors" }).first().click();
  await p.getByRole("button", { name: "Sports" }).nth(1).click();
  await shot(p, "d04-plan-interests");
  await p.getByRole("button", { name: /Continue/ }).click();
  await p.locator("select:visible").first().selectOption("rvk-107");
  check(await p.getByText("Reykjavík school calendar").isVisible(), "wizard: Reykjavík's published school dates are filled in");
  check((await p.locator("input[type=date]:visible").first().inputValue()) === "2026-06-10", "wizard: last day of school 10 June 2026");
  await p.getByRole("button", { name: "45 min" }).click();
  await p.getByRole("button", { name: "Add a trip" }).click();
  await p.getByPlaceholder("Trip abroad").fill("Spain");
  await p.locator("input[type=date]:visible").nth(2).fill("2026-07-13");
  await p.locator("input[type=date]:visible").nth(3).fill("2026-07-24");
  await p.getByRole("button", { name: /17–21 Aug/ }).click(); // week off
  await shot(p, "d05-plan-summer");
  await p.getByRole("button", { name: /Create my summer plan/ }).click();
  await p.waitForURL(/\/summer\?welcome=1/, { timeout: 60000 });
  await settled(p);
  check(await p.getByText("Your plan is ready").waitFor({ timeout: 15000 }).then(() => true, () => false), "welcome message after creating the plan");
  check((await p.locator("h1:visible").innerText()).includes("Sóla"), "opens on the first child's summer");
  check(await p.getByText(/summer weeks sorted/).first().isVisible(), "season strip shows covered weeks");
  check(await p.getByRole("heading", { name: /Fits Sóla’s open weeks/ }).isVisible(), "suggestions for open weeks (list + map)");
  await shot(p, "d06a-summer-child");
  await go(p, "/summer?child=all");
  check((await p.locator("h1:visible").innerText()).includes("family"), "family calendar heading");
  const suggested = await p.locator("button[title]:visible").count();
  check(suggested > 0, `calendar shows suggested activities (${suggested})`);
  check((await p.getByText("Spain").count()) > 0, "family trip shown in the calendar");
  check(await p.getByText(/Last day of school/).first().isVisible(), "calendar shows the last day of school");
  check(await p.getByText(/School starts/).first().isVisible(), "calendar shows when school starts");
  check(await p.getByText("Estimated total").isVisible() && (await p.getByText("Confirmed cost").isVisible()), "cost overview: confirmed cost and estimated total");
  await scan(p, "summer family");
  await shot(p, "d06-summer-family");

  // 3. One child: confirm a suggestion (simulated registration)
  await p.getByRole("link", { name: /^Sóla/ }).click();
  await p.waitForURL(/child=\d/);
  await settled(p);
  const childId = new URL(p.url()).searchParams.get("child");
  const costCard = () => p.locator("dl > div", { hasText: "Confirmed cost" }).innerText();
  const costBefore = await costCard();
  const firstBar = p.locator("button[title]:visible").first();
  const firstTitle = (await firstBar.getAttribute("title"))!.split(" · ")[0];
  await firstBar.click();
  await p.getByRole("dialog").waitFor();
  await shot(p, "d07-item-panel");
  check(await p.getByRole("link", { name: /View the original 2026 page/ }).isVisible(), "demo item links to the original 2026 page, not 'Register'");
  await p.getByRole("button", { name: /Mark as registered \(demo\)/ }).click();
  await p.getByRole("dialog").waitFor({ state: "detached" });
  await p.waitForTimeout(800);
  const locked = p.locator(`button:visible[title^="${firstTitle.replace(/"/g, '\\"')}"]`).first();
  check((await locked.locator("[aria-label=Confirmed]").count()) > 0, `"${firstTitle}" now shows as confirmed (locked)`);
  const costAfter = await costCard();
  check(costAfter !== costBefore, `confirmed cost updated (${costBefore.replace(/\s+/g, " ")} → ${costAfter.replace(/\s+/g, " ")})`);
  await p.getByRole("button", { name: "Confirmed only" }).click();
  check((await p.locator("button[title]:visible:not(:has([aria-label=Confirmed]))").count()) === 0 && (await p.getByRole("button", { name: "Find activities" }).count()) === 0, "'Confirmed only' hides suggestions and open slots");
  await shot(p, "d07b-confirmed-only");
  await p.getByRole("button", { name: "Everything" }).click();

  // 4. Open week → alternatives → add one
  const find = p.getByRole("button", { name: "Find activities" }).first();
  if (await find.count()) {
    await find.click();
    await p.getByRole("dialog").waitFor();
    await p.locator("[aria-busy]").waitFor({ state: "detached" }).catch(() => {});
    await p.waitForTimeout(500);
    await shot(p, "d08-week-alternatives");
    const add = p.getByRole("button", { name: /Add to Sóla’s summer/ }).first();
    if (await add.count()) {
      await add.click();
      await p.getByRole("dialog").waitFor({ state: "detached" });
      check(await p.getByRole("status").filter({ hasText: /Added to Sóla/ }).isVisible(), "added an alternative for an open week");
    } else {
      console.log("  (no alternatives fit that week – the panel says so)");
      await p.keyboard.press("Escape");
      await p.getByRole("dialog").waitFor({ state: "detached" });
    }
  } else console.log("  (no open weeks for this child)");

  // 5. Replace a suggestion
  const sugg = p.locator("button[title]:visible:not(:has([aria-label=Confirmed]))").first();
  await sugg.click();
  await p.getByRole("button", { name: "Replace" }).click();
  await p.waitForTimeout(1200);
  await shot(p, "d09-replace");
  const instead = p.getByRole("button", { name: /Use this instead/ }).first();
  if (await instead.count()) {
    await instead.click();
    await p.getByRole("dialog").waitFor({ state: "detached" });
    check(await p.getByRole("status").filter({ hasText: "Replaced" }).isVisible(), "replaced a suggestion with an alternative");
  } else {
    console.log("  (nothing else fits that week)");
    await p.keyboard.press("Escape");
  }

  // 6. Remove a suggestion, then fill open weeks
  const before = await p.locator("button[title]:visible").count();
  await p.locator("button[title]:visible:not(:has([aria-label=Confirmed]))").first().click();
  await p.getByRole("button", { name: "Remove" }).click();
  await p.getByRole("dialog").waitFor({ state: "detached" });
  // Attende il refresh del calendario (fino a 5 s) invece di un'attesa fissa.
  let after = before;
  for (let t = 0; t < 25 && after >= before; t++) {
    await p.waitForTimeout(200);
    after = await p.locator("button[title]:visible").count();
  }
  check(after < before, `removed a suggestion (${before} → ${after})`);
  // Edit the child's profile from the calendar
  await p.getByRole("button", { name: /Edit Sóla’s profile/ }).click();
  await p.getByRole("dialog").waitFor();
  await shot(p, "d09b-profile");
  await p.getByRole("dialog").getByRole("button", { name: "Music & drama" }).click();
  await p.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await p.getByRole("dialog").waitFor({ state: "detached", timeout: 30000 });
  const saved = await p.getByRole("status").innerText();
  check(/Saved\./.test(saved), `profile saved from the calendar: “${saved.trim()}”`);
  check((await p.locator(`button:visible[title^="${firstTitle.replace(/"/g, '\\"')}"] [aria-label=Confirmed]`).count()) > 0, "confirmed activity kept after updating suggestions");
  await p.getByRole("button", { name: "Dismiss" }).click();
  const fill = p.getByRole("button", { name: /Fill open weeks/ });
  if (await fill.isEnabled()) {
    await fill.click();
    await p.getByRole("status").waitFor({ timeout: 30000 });
    const msg = await p.getByRole("status").innerText();
    check(/Added \d+ suggestion|No more activities fit/.test(msg), `fill open weeks: “${msg.trim()}”`);
    check((await p.locator(`button:visible[title^="${firstTitle.replace(/"/g, '\\"')}"] [aria-label=Confirmed]`).count()) > 0, "fill open weeks keeps the confirmed activity");
  }
  await shot(p, "d10-summer-child");

  // 7. Export confirmed activities
  const ics = await (await p.request.get(`${BASE}/summer/export?child=${childId}`)).text();
  check(ics.includes("BEGIN:VEVENT") && ics.includes(firstTitle.slice(0, 20)), "calendar export (.ics) contains the confirmed activity");
  await p.getByText("Export").click();
  check(await p.getByRole("link", { name: /Download calendar file/ }).isVisible(), "export menu offers the calendar file");
  await p.keyboard.press("Escape");

  // 8. Compare plans → use another plan; the confirmed course must survive
  await p.getByRole("link", { name: "Compare plans" }).click();
  await p.waitForURL(/options/);
  await settled(p);
  const cards = await p.locator("article:visible").count();
  check(cards >= 3 && cards <= 6, `${cards} distinct plan options to compare (identical plans merged)`);
  await scan(p, "compare plans");
  await shot(p, "d11-compare");
  await p.locator("article:visible").nth(1).getByRole("button", { name: "Use this plan" }).click();
  await p.waitForURL(/applied=/);
  await settled(p);
  check((await p.locator(`button:visible[title^="${firstTitle.replace(/"/g, '\\"')}"] [aria-label=Confirmed]`).count()) > 0, "confirmed activity kept after switching plans");

  // 9. Explore, filter, open an activity, save it, mark registered from the activity page
  await go(p, "/courses");
  await scan(p, "explore 2026");
  await shot(p, "d12-explore");
  await p.getByRole("link", { name: "Arts & crafts" }).click();
  await p.waitForURL(/group=arts/);
  await p.locator("select[aria-label^='Child']").selectOption("8");
  await p.waitForURL(/age=8/);
  await settled(p);
  const n = await p.locator("article:visible").count();
  check(n > 0, `filtered explore: arts & crafts, age 8 → ${n} activities`);
  await p.locator("article:visible").first().getByRole("button", { name: "Save activity" }).click();
  await p.waitForTimeout(500);
  await p.locator("article:visible h3 a").first().click();
  await p.waitForURL(/courses\/\d+/);
  await settled(p);
  await scan(p, "activity page");
  await shot(p, "d13-activity");
  const orig = await p.getByRole("link", { name: /View the original 2026 page/ }).isVisible();
  check(orig || (await p.getByText("The provider hasn’t published a registration link.").isVisible()), orig ? "activity page: demo shows the original page link" : "activity page: says honestly that no registration link is published");
  await p.getByRole("radio", { name: "Sóla" }).click().catch(() => {});
  const activityName = (await p.locator("h1:visible").innerText()).trim();
  await p.getByRole("button", { name: /Sóla is registered|Yes, I registered/ }).click();
  await p.getByText(/Registered \(demo\)/).first().waitFor();
  await p.getByRole("button", { name: "Undo registration" }).click();
  await p.getByRole("button", { name: /Sóla is registered|Yes, I registered/ }).waitFor();
  check(true, "activity page: undo registration works");
  await p.getByRole("button", { name: /Sóla is registered|Yes, I registered/ }).click();
  await p.getByText(/Registered \(demo\)/).first().waitFor();
  await go(p, `/summer?child=${childId}`);
  const inCal = p.locator(`button:visible[title^="${activityName.replace(/"/g, '\\"').slice(0, 30)}"]`);
  const sessionsHaveHours = (await inCal.count()) > 0;
  check(!sessionsHaveHours || (await inCal.first().locator("[aria-label=Confirmed]").count()) > 0, sessionsHaveHours ? `registered "${activityName}" appears confirmed in Sóla's calendar` : `"${activityName}" has no published hours, so the page said it can't be drawn`);
  await go(p, `/courses`);

  // 10. Saved + compare
  await go(p, "/saved?view=compare");
  check((await p.locator("tbody:visible tr").count()) >= 1, "saved activity appears in the comparison");
  await scan(p, "saved compare");
  await shot(p, "d14-saved-compare");

  // 11. Alerts + settings
  await go(p, "/notifications/settings");
  await scan(p, "alert settings");
  await p.locator("input[name=uncovered_weeks]").evaluate((el: HTMLInputElement) => el.click());
  await p.getByRole("button", { name: "Save" }).click();
  await p.waitForURL(/saved=1/);
  check(!(await p.locator("input[name=uncovered_weeks]").isChecked()), "alert setting saved");
  check(await p.locator("input[name=new_match]").isDisabled(), "'new activities' alert is shown as coming soon (disabled)");
  await shot(p, "d15-alert-settings");
  for (const path of ["/notifications", "/friends", "/about"]) {
    await go(p, path);
    await scan(p, path);
    await shot(p, `d16${path.replaceAll("/", "-")}`);
  }

  // 12. Child preferences page
  await go(p, `/children/${childId}`);
  await scan(p, "preferences");
  await shot(p, "d17-preferences");

  // 13. Back to 2027
  await go(p, "/courses");
  await p.locator("summary[aria-label='Choose summer']").click();
  await p.getByRole("button", { name: /Summer 2027/ }).click();
  await p.locator("main p", { hasText: /^Summer 2027$/ }).first().waitFor();
  await settled(p);
  await scan(p, "explore 2027");
  await shot(p, "d18-explore-2027");
  console.log("  2027 explore:", (await p.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 160));

  // Broken links among everything visited
  const hrefs = new Set<string>();
  for (const path of [...visited]) {
    await go(p, path);
    for (const h of await p.locator("a[href^='/']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!))) hrefs.add(h);
  }
  const broken: string[] = [];
  for (const h of hrefs) {
    const r = await p.request.get(BASE + h, { maxRedirects: 5 });
    if (r.status() >= 400) broken.push(`${h} → ${r.status()}`);
  }
  check(!broken.length, `internal links OK (${hrefs.size} checked)${broken.length ? ": " + broken.join(", ") : ""}`);
  await ctx.close();
}

async function mobile(b: Browser) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`mobile pageerror ${e.message}`));
  await go(p, "/");
  await p.locator("summary[aria-label='Choose summer']").click();
  await p.getByRole("button", { name: /Summer 2026 demo/ }).click();
  await settled(p);
  await scan(p, "mobile home");
  await shot(p, "m01-home");
  await go(p, "/courses");
  await scan(p, "mobile explore");
  await shot(p, "m02-explore");
  await p.locator("article:visible h3 a").first().click();
  await p.waitForURL(/courses\/\d+/);
  await settled(p);
  await scan(p, "mobile activity");
  await shot(p, "m03-activity");
  await go(p, "/plan");
  await p.getByPlaceholder("e.g. Sóla").fill("Óli");
  await p.locator("select:visible").first().selectOption("2017");
  await p.getByRole("button", { name: /Continue/ }).click();
  await p.getByRole("button", { name: "Sports" }).click();
  await p.getByRole("button", { name: /Continue/ }).click();
  check(await p.getByRole("button", { name: /Create my summer plan/ }).isDisabled(), "mobile plan: area is required before creating the plan");
  await p.locator("select:visible").first().selectOption("kopavogur");
  await scan(p, "mobile plan");
  await shot(p, "m04-plan");
  await p.getByRole("button", { name: /Create my summer plan/ }).click();
  await p.waitForURL(/\/summer/, { timeout: 60000 });
  await settled(p);
  await scan(p, "mobile summer");
  await shot(p, "m05-summer");
  check((await p.locator("text=/Last day of school|School starts/ >> visible=true").count()) > 0, "mobile agenda shows school milestones");
  await p.locator("button[title]:visible").first().click();
  await p.getByRole("dialog").waitFor();
  await shot(p, "m06-sheet");
  await p.getByRole("button", { name: "Close" }).last().click();
  await p.getByRole("dialog").waitFor({ state: "detached" });
  await p.getByRole("button", { name: "Add trip" }).click();
  await p.locator("input[name=startDate]").fill("2026-07-20");
  await p.locator("input[name=endDate]").fill("2026-07-24");
  await shot(p, "m07-trip-sheet");
  await p.getByRole("button", { name: "Add to calendar" }).click();
  await p.getByRole("dialog").waitFor({ state: "detached" });
  check(await p.getByRole("status").isVisible(), `mobile: trip added – “${(await p.getByRole("status").innerText()).trim()}”`);
  await go(p, "/summer/options?child=" + new URL(p.url()).searchParams.get("child"));
  await scan(p, "mobile compare");
  await shot(p, "m08-compare");
  check(await p.getByRole("navigation", { name: "Main" }).last().isVisible(), "mobile tab bar visible");
  await ctx.close();
}

async function tablet(b: Browser) {
  const ctx = await b.newContext({ viewport: { width: 820, height: 1180 }, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(`tablet pageerror ${e.message}`));
  await go(p, "/");
  await p.locator("summary[aria-label='Choose summer']").click();
  await p.getByRole("button", { name: /Summer 2026 demo/ }).click();
  await settled(p);
  for (const path of ["/", "/courses", "/plan"]) {
    await go(p, path);
    await scan(p, `tablet ${path}`);
  }
  await p.getByPlaceholder("e.g. Sóla").fill("Ari");
  await p.locator("select:visible").first().selectOption("2019");
  await p.getByRole("button", { name: /Continue/ }).click();
  await p.getByRole("button", { name: /Skip|Continue/ }).click();
  await p.locator("select:visible").first().selectOption("hafnarfjordur");
  await p.getByRole("button", { name: /Create my summer plan/ }).click();
  await p.waitForURL(/\/summer/, { timeout: 60000 });
  await settled(p);
  await scan(p, "tablet summer");
  await shot(p, "t01-summer");
  await ctx.close();
}

async function main() {
  const b = await chromium.launch();
  try {
    await desktop(b);
    await tablet(b);
    await mobile(b);
  } finally {
    await b.close();
  }
  console.log("\nIcelandic words found in UI text (review – course and place names may contain them):");
  console.log(icelandic.length ? [...new Set(icelandic)].join("\n") : "  none");
  console.log("\nBrowser errors:", errors.length ? errors : "none");
  if (failures || errors.length) process.exit(1);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
