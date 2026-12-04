/** Normalised activity categories and Icelandic keyword hints used by parsers. */

export const CATEGORIES = {
  day_camp: { label: "General day camp", group: "general", keywords: ["sumarnámskeið", "leikjanámskeið", "frístundaheimili", "day camp", "summer camp", "ævintýranámskeið"] },
  football: { label: "Football", group: "sports", keywords: ["fótbolt", "knattspyrn", "football", "soccer"] },
  handball: { label: "Handball", group: "sports", keywords: ["handbolt", "handball"] },
  basketball: { label: "Basketball", group: "sports", keywords: ["körfubolt", "basketball"] },
  swimming: { label: "Swimming", group: "sports", keywords: ["sund", "swim"] },
  gymnastics: { label: "Gymnastics", group: "sports", keywords: ["fimleik", "gymnastic"] },
  multisport: { label: "Multi-sport", group: "sports", keywords: ["íþróttaskól", "íþróttanámskeið", "multi-sport", "íþrótta- og leikjanámskeið"] },
  golf: { label: "Golf", group: "sports", keywords: ["golf"] },
  tennis: { label: "Tennis & racket sports", group: "sports", keywords: ["tennis", "padel", "badminton", "borðtennis"] },
  chess: { label: "Chess & games", group: "stem", keywords: ["skák", "chess", "spil"] },
  horse_riding: { label: "Horse riding", group: "nature", keywords: ["reiðnámskeið", "hest", "horse", "riding"] },
  sailing: { label: "Sailing & water", group: "nature", keywords: ["sigling", "siglunes", "kajak", "sailing", "kayak"] },
  nature: { label: "Nature & outdoors", group: "nature", keywords: ["náttúr", "útivist", "outdoor", "nature", "skáta", "scout", "dýranámskeið", "húsdýr", "dýr", "animal"] },
  arts: { label: "Visual arts", group: "creative", keywords: ["myndlist", "list", "art", "teikn", "drawing", "painting"] },
  music: { label: "Music", group: "creative", keywords: ["tónlist", "söng", "music", "song", "hljómsveit"] },
  theatre: { label: "Theatre & dance", group: "creative", keywords: ["leiklist", "dans", "theatre", "theater", "dance", "sirkus", "circus"] },
  crafts: { label: "Crafts & making", group: "creative", keywords: ["smiðj", "handverk", "craft", "maker", "lego"] },
  science_tech: { label: "Science & tech", group: "stem", keywords: ["forritun", "vísind", "tækni", "coding", "science", "robot", "tölvu"] },
  reading_writing: { label: "Reading & writing", group: "creative", keywords: ["bók", "ritlist", "sögu", "reading", "writing", "library", "bókasafn"] },
  other: { label: "Other", group: "general", keywords: [] },
} as const;

export type Category = keyof typeof CATEGORIES;
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as Category[];

export function isCategory(x: unknown): x is Category {
  return typeof x === "string" && x in CATEGORIES;
}

export function categoryLabel(c: string | null | undefined): string {
  return c && isCategory(c) ? CATEGORIES[c].label : "Uncategorised";
}

export function categoryGroup(c: string | null | undefined): string {
  return c && isCategory(c) ? CATEGORIES[c].group : "general";
}

/** Keyword classifier for structured sources (AI extraction returns a category directly). */
export function guessCategory(text: string): Category | null {
  const t = text.toLowerCase();
  let best: Category | null = null;
  let bestLen = 0;
  for (const key of CATEGORY_KEYS) {
    for (const kw of CATEGORIES[key].keywords) {
      if (t.includes(kw) && kw.length > bestLen) {
        best = key;
        bestLen = kw.length;
      }
    }
  }
  return best;
}
