/**
 * AI-assisted discovery of new Icelandic summer-course providers using Claude's web search tool.
 * Only URLs that actually came back from the search tool are returned (never model-written URLs),
 * and every candidate goes to the admin review queue before it becomes a source.
 */
import { getAnthropic, fallbackOptions } from "./client";
import { config } from "@/lib/config";

export type DiscoveredCandidate = { url: string; title: string; via: string };

export async function discoverWithWebSearch(season: number, knownHosts: string[]): Promise<DiscoveredCandidate[]> {
  const client = getAnthropic();
  const res = await client.beta.messages.create({
    model: config.ai.model,
    max_tokens: 8000,
    tools: [{ type: "web_search_20260209", name: "web_search", max_uses: 6, user_location: { type: "approximate", country: "IS" } }],
    output_config: { effort: "low" },
    messages: [
      {
        role: "user",
        content:
          `Find official web pages of Icelandic organisations (sports clubs, municipalities, museums, scouts, riding schools, music and art schools) ` +
          `that publish children's summer courses ("sumarnámskeið", "leikjanámskeið", "reiðnámskeið", "siglinganámskeið") for summer ${season} or ${season - 1}. ` +
          `Search in Icelandic. Prefer pages that list concrete dates and prices. Skip these already-known sites: ${knownHosts.join(", ")}.`,
      },
    ],
    ...fallbackOptions(),
  });
  const out = new Map<string, DiscoveredCandidate>();
  for (const block of res.content) {
    if (block.type !== "web_search_tool_result") continue;
    if (!Array.isArray(block.content)) continue; // error object
    for (const r of block.content) {
      if (r.type !== "web_search_result") continue;
      try {
        const host = new URL(r.url).host;
        if (knownHosts.some((h) => host.endsWith(h))) continue;
        out.set(r.url, { url: r.url, title: r.title, via: "AI web search" });
      } catch {
        /* skip malformed */
      }
    }
  }
  return [...out.values()].slice(0, 30);
}
