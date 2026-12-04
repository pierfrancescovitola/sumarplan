/**
 * Natural-language → structured preferences. PLAN-2, PLAN-3
 * The result is always shown to the parent for review before it is saved.
 * Without an API key, a transparent rule-based parser is used instead (and labelled as such).
 */
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { getAnthropic, aiAvailable, fallbackOptions, describeAiError } from "./client";
import { config } from "@/lib/config";
import { CATEGORIES, CATEGORY_KEYS, type Category } from "@/lib/domain/taxonomy";
import { AREAS, AREA_KEYS } from "@/lib/domain/areas";
import { BLOCK_KINDS } from "@/lib/domain/status";
import type { Preferences } from "@/lib/domain/preferences";

export type SuggestedBlock = { title: string; kind: keyof typeof BLOCK_KINDS; startDate: string; endDate: string };

export type Interpretation = {
  by: "ai" | "rules";
  changes: Partial<Preferences>;
  blocks: SuggestedBlock[];
  notes: string[];
  error?: string;
};

const AiPrefs = z.object({
  interests: z.array(z.enum(CATEGORY_KEYS as [string, ...string[]])),
  avoid: z.array(z.enum(CATEGORY_KEYS as [string, ...string[]])),
  homeArea: z.enum(AREA_KEYS as [string, ...string[]]).nullable(),
  summerStart: z.string().nullable().describe("YYYY-MM-DD, only if stated"),
  summerEnd: z.string().nullable().describe("YYYY-MM-DD, only if stated"),
  careStart: z.string().nullable().describe("HH:MM"),
  careEnd: z.string().nullable().describe("HH:MM"),
  budgetIsk: z.number().int().nullable(),
  maxTravelMinutes: z.number().int().nullable(),
  intensity: z.enum(["full", "some", "light"]).nullable(),
  blockedPeriods: z.array(
    z.object({
      title: z.string(),
      kind: z.enum(Object.keys(BLOCK_KINDS) as [string, ...string[]]),
      startDate: z.string().describe("YYYY-MM-DD"),
      endDate: z.string().describe("YYYY-MM-DD"),
    }),
  ),
  notes: z.array(z.string()).describe("Things you could not map, or assumptions the parent should check"),
});

export async function interpretPreferences(text: string, season: number): Promise<Interpretation> {
  if (!aiAvailable()) return interpretWithRules(text, season);
  try {
    const client = getAnthropic();
    const areaList = AREA_KEYS.map((k) => `${k} = ${AREAS[k].label}`).join("; ");
    const catList = CATEGORY_KEYS.map((k) => `${k} = ${CATEGORIES[k].label}`).join("; ");
    const res = await client.beta.messages.parse({
      model: config.ai.model,
      max_tokens: 4000,
      system:
        `You convert a parent's description of their child's summer (English or Icelandic) into scheduling preferences for summer ${season}. ` +
        `Only fill a field when the text clearly supports it; otherwise use null or an empty list. Do not invent dates. ` +
        `Category keys: ${catList}. Area keys: ${areaList}. ` +
        `Dates without a year are in ${season}. Budget is total ISK for the summer ("100 þúsund" = 100000). ` +
        `Periods when the child is away or has other arrangements become blockedPeriods.`,
      messages: [{ role: "user", content: text }],
      output_config: { format: betaZodOutputFormat(AiPrefs), effort: "low" },
      ...fallbackOptions(),
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) throw new Error("Could not interpret the description.");
    const o = res.parsed_output;
    const changes: Partial<Preferences> = {};
    if (o.interests.length) changes.interests = o.interests;
    if (o.avoid.length) changes.avoid = o.avoid;
    if (o.homeArea) changes.homeArea = o.homeArea;
    if (o.summerStart && /^\d{4}-\d{2}-\d{2}$/.test(o.summerStart)) changes.summerStart = o.summerStart;
    if (o.summerEnd && /^\d{4}-\d{2}-\d{2}$/.test(o.summerEnd)) changes.summerEnd = o.summerEnd;
    if (o.careStart && /^\d{2}:\d{2}$/.test(o.careStart)) changes.careStart = o.careStart;
    if (o.careEnd && /^\d{2}:\d{2}$/.test(o.careEnd)) changes.careEnd = o.careEnd;
    if (o.budgetIsk != null && o.budgetIsk >= 0) changes.budgetIsk = o.budgetIsk;
    if (o.maxTravelMinutes != null && o.maxTravelMinutes > 0) changes.maxTravelMinutes = o.maxTravelMinutes;
    if (o.intensity) changes.intensity = o.intensity;
    const blocks = o.blockedPeriods
      .filter((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.startDate) && /^\d{4}-\d{2}-\d{2}$/.test(b.endDate) && b.endDate >= b.startDate)
      .map((b) => ({ ...b, kind: b.kind as SuggestedBlock["kind"] }));
    return { by: "ai", changes, blocks, notes: o.notes };
  } catch (e) {
    const fallback = interpretWithRules(text, season);
    return { ...fallback, error: `${describeAiError(e)} Used the rule-based interpreter instead.` };
  }
}

// ------------------------------------------------------------------ rule-based fallback

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, janúar: 1, feb: 2, february: 2, febrúar: 2, mar: 3, march: 3, mars: 3,
  apr: 4, april: 4, apríl: 4, may: 5, maí: 5, jun: 6, june: 6, júní: 6, jul: 7, july: 7, júlí: 7,
  aug: 8, august: 8, ágúst: 8, sep: 9, september: 9, oct: 10, october: 10, október: 10,
};

const pad = (n: number) => String(n).padStart(2, "0");

export function interpretWithRules(text: string, season: number): Interpretation {
  const t = text.toLowerCase();
  const notes: string[] = ["Interpreted with simple keyword rules (AI not configured). Please review carefully."];
  const changes: Partial<Preferences> = {};
  const blocks: SuggestedBlock[] = [];

  // interests / avoid
  const interests = new Set<Category>();
  const avoid = new Set<Category>();
  for (const key of CATEGORY_KEYS) {
    if (key === "other" || key === "day_camp") continue;
    for (const kw of CATEGORIES[key].keywords) {
      const i = t.indexOf(kw);
      if (i < 0) continue;
      const before = t.slice(Math.max(0, i - 25), i);
      if (/(not|no|hates|dislikes|doesn't like|ekki|engan|enga)\s+\S*\s*$/.test(before)) avoid.add(key);
      else interests.add(key);
      break;
    }
  }
  if (interests.size) changes.interests = [...interests];
  if (avoid.size) changes.avoid = [...avoid];

  // budget: "budget 100,000", "100 þúsund", "150k"
  const budget = /(\d{1,3}(?:[.,\s]\d{3})+|\d+)\s*(k\b|þús(?:und)?|thousand)?\s*(kr|isk|krónur)?/i;
  const bm = /(budget|max|hámark|kostnað|spend)[^\d]{0,20}/.exec(t);
  if (bm) {
    const m = budget.exec(t.slice(bm.index));
    if (m) {
      let n = Number(m[1].replace(/[.,\s]/g, ""));
      if (m[2]) n *= 1000;
      if (n > 0) changes.budgetIsk = n;
    }
  }

  // care hours: "until 16:00", "8:30-16", "til kl. 16"
  const range = [...t.matchAll(/(\d{1,2})[:.]?(\d{2})?\s*[-–]\s*(\d{1,2})[:.]?(\d{2})?/g)].find(
    (m) => Number(m[1]) >= 6 && Number(m[1]) <= 10 && Number(m[3]) >= 12 && Number(m[3]) <= 19 && !((/^\.?\s*([a-zúáé]+)/.exec(t.slice(m.index! + m[0].length))?.[1] ?? "") in MONTHS),
  );
  if (range) {
    changes.careStart = `${pad(Number(range[1]))}:${range[2] ?? "00"}`;
    changes.careEnd = `${pad(Number(range[3]))}:${range[4] ?? "00"}`;
  } else {
    const until = /(until|til kl\.?|to)\s*(\d{1,2})[:.]?(\d{2})?/.exec(t);
    if (until && Number(until[2]) >= 12 && Number(until[2]) <= 19) changes.careEnd = `${pad(Number(until[2]))}:${until[3] ?? "00"}`;
  }

  // away periods: "away 10-24 July", "abroad from 3. júlí to 17. júlí"
  const away = /(away|abroad|vacation|holiday|travel|trip|grandparents|erlendis|frí|sumarfrí|ömmu)[^.]*?(\d{1,2})\.?\s*(?:([a-zúáé]+)\s*)?(?:-|–|to|til)\s*(\d{1,2})\.?\s*([a-zúáé]+)/i.exec(t);
  if (away) {
    const m2 = MONTHS[away[5]];
    const m1 = away[3] ? MONTHS[away[3]] ?? m2 : m2;
    if (m1 && m2) {
      const kind: SuggestedBlock["kind"] = /grandparent|ömmu/.test(away[1]) ? "grandparents" : /abroad|erlendis|travel|trip/.test(away[1]) ? "travel" : "vacation";
      blocks.push({ title: BLOCK_KINDS[kind], kind, startDate: `${season}-${pad(m1)}-${pad(Number(away[2]))}`, endDate: `${season}-${pad(m2)}-${pad(Number(away[4]))}` });
    }
  }

  if (/(only a few|some weeks|nokkrar vikur|not every week)/.test(t)) changes.intensity = "some";
  if (/(full[- ]time|every week|all summer|allt sumarið|full day)/.test(t)) changes.intensity = "full";
  for (const k of AREA_KEYS) {
    const name = AREAS[k].label.toLowerCase().split(/[–\s]+/).filter((w) => w.length > 4);
    if (name.some((w) => t.includes(w))) { changes.homeArea = k; break; }
  }
  if (!Object.keys(changes).length && !blocks.length) notes.push("No preferences could be recognised from the text.");
  return { by: "rules", changes, blocks, notes };
}
