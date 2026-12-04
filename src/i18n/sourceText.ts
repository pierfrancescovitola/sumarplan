/**
 * English display text for information that providers publish in Icelandic (LOC-1, LOC-3).
 *
 *  - The original Icelandic text is never changed: it stays in the database and in the field
 *    evidence, and the course page shows it under "Original information".
 *  - Exact-match entries below are hand translations of text that is actually in the database.
 *    They translate only what the provider wrote – nothing is added.
 *  - Short structured labels (dates, "Vika 1", "Námskeið 2", …) are translated by rules.
 *  - Anything that cannot be translated is returned unchanged with `translated: false`, so the UI
 *    can label it "In Icelandic" instead of guessing.
 */

const EXACT: Record<string, string> = {
  // ---- course descriptions
  "Útivera, ævintýri, þrautir og handverk, í kringum Búðardal og á Eiríksstöðum.":
    "Outdoor play, adventures, challenges and crafts around Búðardalur and at Eiríksstaðir.",
  "Frístundamiðstöðvar borgarinnar bjóða upp á sumarnámskeið, á frístundaheimilum fyrir börn á aldrinum 6–9 ára yfir sumartímann. Einnig bjóða þær upp á smiðjur fyrir 10–12 ára börn og félagsmiðstöðvaopnun fyrir 13–16 ára unglinga.":
    "The city's leisure centres run summer courses at after-school centres for children aged 6–9. They also offer workshops for 10–12-year-olds and youth-club opening hours for teenagers aged 13–16.",
  "Dýranámskeið fyrir 10–12 ára krakka. Á námskeiðinu vinna krakkarnir með dýr garðsins og námskeiðið því upplagt fyrir krakka sem áhuga hafa á dýrum almennt.":
    "An animal course for 10–12-year-olds. The children work with the park's animals, which makes it ideal for children who are interested in animals.",
  "Borgarbókasafnið býður börnum og unglingum á aldrinum 9-16 ára upp á sumarsmiðjur. Leitast er við að breikka úrvalið af námskeiðum sem er í boði fyrir börn og unglinga, svo öll finni eitthvað við sitt hæfi.":
    "The City Library offers summer workshops for children and teenagers aged 9–16, with a broad range of courses so that everyone can find something that suits them.",
  "Almennt sumarnámskeið með áherslu á íþróttir og hreyfingu; hvert námskeið er vika í senn.":
    "A general summer course focused on sports and being active. Each course lasts one week.",
  "Útivera, skátastarf, leikir í náttúrunni og hópefli.": "Outdoor time, scouting, games in nature and team building.",
  "Siglunes er í raun ævintýramiðstöð við sjóinn þar sem hressum og kjörkuðum krökkum gefst kostur á að finna kröftum sínum og ævintýraþrá farveg. Á sumrin er boðið uppá siglinganámskeið fyrir börn og unglinga á aldrinum 9–16 ára.":
    "Siglunes is an adventure centre by the sea where lively, brave kids can put their energy and love of adventure to use. In summer it runs sailing courses for children and teenagers aged 9–16.",
  "Borgarsögusafn Reykjavíkur og Listasafn Reykjavíkur bjóða upp á fjögurra daga námskeiðið Viðey - Friðey fyrir 8 og 9 ára börn í sumar.":
    "Reykjavík City Museum and Reykjavík Art Museum offer the four-day course Viðey – Friðey for 8- and 9-year-olds this summer.",

  // ---- price notes
  "Annað barn fær 10% systkinaafslátt.": "10% sibling discount for a second child.",
  "15% systkinaafsláttur. Föstudaga kl. 09:00–12:00. Vika fellur niður ef færri en 10 skrá sig.":
    "15% sibling discount. Fridays 09:00–12:00. A week is cancelled if fewer than 10 children sign up.",
  "Stök vika: 21.900 kr hálfan dag / 33.900 kr heilan dag. 10% systkinaafsláttur.":
    "Single week: 21.900 kr. half day / 33.900 kr. full day. 10% sibling discount.",
  "4- eða 5-daga verð (17. júní fellur í vikuna) – síðan tilgreinir ekki hvort gildir.":
    "4- or 5-day price (17 June falls in this week) – the provider's page doesn't say which applies.",
  "4- eða 5-daga verð – síðan tilgreinir ekki hvort gildir.": "4- or 5-day price – the provider's page doesn't say which applies.",
  "Öll námskeiðin: 40.000 kr. Gæsla kl. 8–9 og 12–13.": "All courses: 40.000 kr. Supervision 8–9 and 12–13.",
  "Verð fyrir 2- og 4-daga námskeið er ekki birt.": "Prices for the 2- and 4-day courses are not published.",
  "Hálfur dagur: 11.900 kr. Gæsla frá 08:30.": "Half day: 11.900 kr. Supervision from 08:30.",
  "50% systkinaafsláttur fyrir systkini skráð sömu vikuna.": "50% discount for siblings registered for the same week.",
  "Gæsla 08:00–09:00 og 16:00–17:00: 620 kr. á klst.": "Supervision 08:00–09:00 and 16:00–17:00: 620 kr. per hour.",

  "Weekly enrolment, 5 days (dates set per frístundaheimili)": "Weekly enrolment, 5 days (dates set by each after-school centre)",

  // ---- eligibility as published
  "Námskeið fyrir krakka á grunnskólaaldri": "For children of primary-school age",

  // ---- weekly themes (Húnabyggð)
  "Gaman saman": "Fun together",
  "Leik og sprell": "Play and games",
  "Listavika": "Art week",
  "Heilsu og íþróttavika": "Health and sports week",
  "Menningin okkar": "Our culture",
  "Viðbragðsaðilarnir okkar": "Our emergency services",
};

/** English subtitles for course names that have no English name in the data. Names stay Icelandic. */
const NAME_EN: Record<string, string> = {
  "Félagsmiðstöðvar og frístundaheimili": "Youth clubs & after-school centres",
  "Fjölskyldu- og húsdýragarðurinn": "Reykjavík Family Park & Zoo",
  "Sumarsmiðjur Borgarbókasafnsins": "City Library summer workshops",
  "Sumarnámskeið Borgarsögusafns Reykjavíkur": "Reykjavík City Museum summer course",
  Siglunes: "Sailing courses",
};

const MONTHS: Record<string, string> = {
  janúar: "January", febrúar: "February", mars: "March", apríl: "April", maí: "May", júní: "June",
  júlí: "July", ágúst: "August", september: "September", október: "October", nóvember: "November", desember: "December",
  "jan.": "Jan", "feb.": "Feb", "mar.": "Mar", "apr.": "Apr", "jún.": "Jun", "júl.": "Jul", "ágú.": "Aug", "ág.": "Aug", "sep.": "Sep", "okt.": "Oct", "nóv.": "Nov", "des.": "Dec",
};
const M = Object.keys(MONTHS).map((k) => k.replace(".", "\\.")).join("|");

const RULES: [RegExp, string | ((...a: string[]) => string)][] = [
  // "29. júní – 3. júlí" / "6. júlí - 10. júlí"
  [new RegExp(`(\\d{1,2})\\.\\s*(${M})\\s*[–-]\\s*(\\d{1,2})\\.\\s*(${M})`, "g"), (_, a, m1, b, m2) => `${a} ${MONTHS[m1]} – ${b} ${MONTHS[m2]}`],
  // "13.–17. júlí"
  [new RegExp(`(\\d{1,2})\\.\\s*[–-]\\s*(\\d{1,2})\\.\\s*(${M})`, "g"), (_, a, b, m) => `${a}–${b} ${MONTHS[m]}`],
  // "15. júní"
  [new RegExp(`(\\d{1,2})\\.\\s*(${M})`, "g"), (_, a, m) => `${a} ${MONTHS[m]}`],
  // "15., 16., 18. og 19. June"
  [/(\d{1,2})\.(?=,| og )/g, "$1"],
  [/Námskeiðsvika (\d+)/g, "Course week $1"],
  [/(\d+)\. námskeið/g, "Course $1"],
  [/Námskeið (\d+)/g, "Course $1"],
  [/Vika (\d+)/g, "Week $1"],
  [/Hópur (\d+)/g, "Group $1"],
  [/\((\d+) vikur\)/g, "($1 weeks)"],
  [/\((\d+) dagar\)/g, "($1 days)"],
  [/\((\d+) pláss\)/g, "($1 places)"],
  [/\(lengra komnir\)/g, "(advanced)"],
  [/fyrir hádegi/g, "mornings"],
  [/eftir hádegi/g, "afternoons"],
  [/^Fyrir börn fædd (\d+)\s*[-–]\s*(\d+)$/i, "For children born $1–$2"],
  [/^Börn fædd (\d+)\s*[-–]\s*(\d+)$/i, "Children born $1–$2"],
  [/^(\d+)\s*[-–]\s*(\d+) ára \(f\. (\d+)\s*[-–]\s*(\d+)\)$/, "Ages $1–$2 (born $3–$4)"],
  [/^(\d+)\s*[-–]\s*(\d+) ára$/, "Ages $1–$2"],
  [/^(\d+) og (\d+) ára$/, "Ages $1 and $2"],
  [/ og /g, " and "],
];

/** Common Icelandic words; if any remain after translating, the text is treated as untranslated. */
const ICELANDIC_WORDS = /(?<!\p{L})(og|fyrir|eftir|með|börn|barna|krakka|ára|vika|vikur|námskeið\p{L}*|skráning\p{L}*|verð|kl\.|dagar|daga|hjá|til|frá|sem|er|eru|ekki|á|í|um|við)(?!\p{L})/iu;

export type DisplayText = { text: string; original: string; translated: boolean };

/** English display text for a published value. Returns null for empty input. */
export function en(original: string | null | undefined): DisplayText | null {
  if (!original || !original.trim()) return null;
  const src = original.trim();
  const exact = EXACT[src];
  if (exact) return { text: exact, original: src, translated: true };
  let out = src;
  // Theme names inside a label: "6. júlí - 10. júlí - Gaman saman"
  for (const [is, english] of Object.entries(EXACT)) if (is.length < 40 && out.endsWith(` - ${is}`)) out = out.slice(0, -is.length) + english;
  for (const [re, rep] of RULES) out = out.replace(re, rep as never);
  out = out.replace(/\s+-\s+/g, " – ");
  // Capitalised words are names (places, venues, themes) and may stay Icelandic.
  const untouchedIcelandic = ICELANDIC_WORDS.test(out.replace(/\p{Lu}[\p{L}-]*/gu, " "));
  return { text: out, original: src, translated: !untouchedIcelandic };
}

/** Plain string helper: the English text when available, otherwise the original. */
export function enText(original: string | null | undefined): string | null {
  return en(original)?.text ?? null;
}

/** English subtitle for a course: the stored English name, or a hand-made subtitle for a few names. */
export function englishName(c: { name: string; nameEn: string | null }): string | null {
  const n = c.nameEn ?? NAME_EN[c.name] ?? null;
  return n && n !== c.name ? n : null;
}
