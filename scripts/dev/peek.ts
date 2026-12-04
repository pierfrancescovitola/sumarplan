/** Dev helper: fetch a page (respecting robots.txt) and print the text the pipeline sees. */
import { htmlToText } from "@/lib/ingestion/html";
import { parseRobots, isAllowed } from "@/lib/ingestion/robots";

const UA = "SumarplanBot/0.1 (+university research prototype; respects robots.txt)";
async function main() {
  for (const url of process.argv.slice(2)) {
   try {
    const u = new URL(url);
    const r = await fetch(`${u.origin}/robots.txt`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15000) }).catch(() => null);
    const rules = r && r.ok ? parseRobots(await r.text(), UA) : [];
    if (!isAllowed(rules, u.pathname + u.search)) { console.log(`### ${url}\nROBOTS DISALLOWED`); continue; }
    const res = await fetch(url, { headers: { "user-agent": UA, "accept-language": "is,en" }, signal: AbortSignal.timeout(20000) });
    const ct = res.headers.get("content-type") ?? "";
    console.log(`### ${url}  [HTTP ${res.status} ${ct}]`);
    if (!/html/.test(ct)) { console.log("(non-HTML)"); continue; }
    console.log(htmlToText(await res.text(), url).slice(0, Number(process.env.MAX ?? 6000)));
   } catch (e) { console.log(`### ${url}\nFETCH FAILED: ${(e as Error).message} ${((e as Error).cause as Error)?.message ?? ""}`); }
  }
}
main();
