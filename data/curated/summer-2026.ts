/**
 * Summer 2026 – manually curated from public provider pages (captured 2026-11-24, after the season).
 *
 * Rules followed:
 *  - Every value has a verbatim quote (`q`) from the page; the pipeline re-checks every quote.
 *  - Values that are ambiguous or not stated are left out (and explained in `notes`).
 *  - Locations are approximate area centroids chosen by the curator (no addresses are geocoded).
 *  - These pages are from summer 2026: the data is HISTORICAL and is never shown as bookable.
 */
import type { CuratedPage } from "@/lib/curated/types";

const d = (a: string, b: string): [string, string] => [`2026-${a}`, `2026-${b}`];

export const CURATED_2026: CuratedPage[] = [
  // ------------------------------------------------------------------ Víkingur (Reykjavík 108)
  {
    url: "https://vikingur.is/sumarnamskeid/",
    provider: "Knattspyrnufélagið Víkingur",
    providerWebsite: "https://vikingur.is",
    municipality: "Reykjavík",
    area: "rvk-103-108",
    season: { v: 2026, q: "Skráning í sumarnámskeið Víkings fyrir sumarið 2026 opnar mánudaginn 20. apríl klukkan 12:00." },
    courses: [
      {
        key: "sumarnamskeid",
        name: "Sumarnámskeið Víkings",
        nameEn: "Víkingur summer sports camp",
        category: "multisport",
        description: "Almennt sumarnámskeið með áherslu á íþróttir og hreyfingu; hvert námskeið er vika í senn.",
        venue: { v: "Víkin (Traðarland) og Virkið (Safamýri)", q: "félagssvæðum Víkings í Víkinni (Traðarlandi) og Virkinu (Safamýri)" },
        ages: { v: [7, 10], q: "Námskeiðin eru fyrir börn á aldrinum 7-10 ára (f. 2019-2016)" },
        birthYears: { v: [2016, 2019], q: "Námskeiðin eru fyrir börn á aldrinum 7-10 ára (f. 2019-2016)" },
        eligibilityText: "7-10 ára (f. 2019-2016)",
        registrationUrl: { v: "https://www.abler.io/shop/vikingur/ithrottaskoli", q: "Skráning á sumarnámskeið [https://www.abler.io/shop/vikingur/ithrottaskoli]", kind: "provider" },
        sessions: [
          { key: "v1", label: "Vika 1 (2 dagar)", dates: { v: d("06-11", "06-12"), q: "Vika 1 11. -12. júní (2 dagar) 6.000 kr." }, times: { v: ["08:45", "15:15"], q: "Húsið opnar 8:45 og lokar 15:15." }, price: { v: 6000, q: "Vika 1 11. -12. júní (2 dagar) 6.000 kr." }, registrationOpensAt: { v: "2026-04-20T12:00:00+00:00", q: "opnar mánudaginn 20. apríl klukkan 12:00" } },
          { key: "v2", label: "Vika 2 (4 dagar)", dates: { v: d("06-15", "06-19"), q: "Vika 2 15. -19. júní (4 dagar) 12.000 kr." }, times: { v: ["08:45", "15:15"], q: "Húsið opnar 8:45 og lokar 15:15." }, price: { v: 12000, q: "Vika 2 15. -19. júní (4 dagar) 12.000 kr." }, registrationOpensAt: { v: "2026-04-20T12:00:00+00:00", q: "opnar mánudaginn 20. apríl klukkan 12:00" } },
          { key: "v3", label: "Vika 3", dates: { v: d("06-22", "06-26"), q: "Vika 3 22. - 26. Júní 15.000 kr." }, times: { v: ["08:45", "15:15"], q: "Húsið opnar 8:45 og lokar 15:15." }, price: { v: 15000, q: "Vika 3 22. - 26. Júní 15.000 kr." }, registrationOpensAt: { v: "2026-04-20T12:00:00+00:00", q: "opnar mánudaginn 20. apríl klukkan 12:00" } },
          { key: "v4", label: "Vika 4", dates: { v: d("06-29", "07-03"), q: "Vika 4 29. Júní – 3. júlí 15.000 kr." }, times: { v: ["08:45", "15:15"], q: "Húsið opnar 8:45 og lokar 15:15." }, price: { v: 15000, q: "Vika 4 29. Júní – 3. júlí 15.000 kr." }, registrationOpensAt: { v: "2026-04-20T12:00:00+00:00", q: "opnar mánudaginn 20. apríl klukkan 12:00" } },
          { key: "v5", label: "Vika 5", dates: { v: d("07-06", "07-10"), q: "Vika 5 6. – 10. júlí 15.000 kr." }, times: { v: ["08:45", "15:15"], q: "Húsið opnar 8:45 og lokar 15:15." }, price: { v: 15000, q: "Vika 5 6. – 10. júlí 15.000 kr." }, registrationOpensAt: { v: "2026-04-20T12:00:00+00:00", q: "opnar mánudaginn 20. apríl klukkan 12:00" } },
        ],
        notes: ["Capacity 60 per course is published (\"Pláss60\") but remaining places are not, so availability stays unknown."],
      },
    ],
  },

  // ------------------------------------------------------------------ Hafnarborg (Hafnarfjörður)
  {
    url: "https://hafnarborg.is/en/summer-workshops-2026-arts-and-music/",
    provider: "Hafnarborg",
    providerWebsite: "https://hafnarborg.is",
    municipality: "Hafnarfjörður",
    area: "hafnarfjordur",
    season: { v: 2026, q: "Summer Workshops 2026 – Arts and Music" },
    courses: (["6-9", "10-12"] as const).map((g) => {
      const young = g === "6-9";
      const timeQ = young ? "6–9 years old: 9 a.m.–12 p.m." : "10–12 years old: 1–4 p.m.";
      const times: [string, string] = young ? ["09:00", "12:00"] : ["13:00", "16:00"];
      return {
        key: `workshops-${g}`,
        group: { key: "workshops", name: "Summer Workshops 2026 – Arts and Music" },
        name: `Summer Workshops 2026 – Arts and Music (${young ? "6–9" : "10–12"} years old)`,
        category: "arts",
        description: "Creative art workshops at the museum: drawing, painting and sculpture; the 22–26 June workshop includes music and singing.",
        ages: { v: young ? [6, 9] : [10, 12], q: timeQ },
        registrationUrl: { v: "https://sumar.vala.is/#/login", q: "Registration is open via the registration network Vala [https://sumar.vala.is/#/login]", kind: "provider" as const },
        sessions: [
          { key: `${g}-jun15`, label: "15–19 June (4 days), visual art", dates: { v: d("06-15", "06-19"), q: "June 15th–June 19th (4 days), visual art" }, times: { v: times, q: timeQ }, price: { v: 14962, q: "14,962 ISK for the 4-day workshop" } },
          { key: `${g}-jun22`, label: "22–26 June (5 days), visual art and music", dates: { v: d("06-22", "06-26"), q: "June 22nd–June 26th (5 days), visual art and music" }, times: { v: times, q: timeQ }, price: { v: 18702, q: "The fee is 18,702 ISK for the 5-day workshops" } },
          { key: `${g}-aug10`, label: "10–14 August (5 days)", dates: { v: d("08-10", "08-14"), q: "August 10th–August 14th (5 days)" }, times: { v: times, q: timeQ }, price: { v: 18702, q: "The fee is 18,702 ISK for the 5-day workshops" } },
        ],
        notes: ["Page states \"limited availability\" for all workshops in general; not mapped to a per-session status."],
      };
    }),
  },

  // ------------------------------------------------------------------ Gerðarsafn (Kópavogur)
  {
    url: "https://menning.kopavogur.is/2026/05/29/sumarnamskeid-menningarkrakkar-6-9-ara-2/",
    provider: "Gerðarsafn",
    providerWebsite: "https://gerdarsafn.kopavogur.is",
    municipality: "Kópavogur",
    area: "kopavogur",
    season: { v: 2026, q: "29. maí 2026" },
    courses: [
      {
        key: "myndlist",
        name: "Menningarkrakkar: Myndlistarnámskeið",
        nameEn: "Art course (6–9)",
        category: "arts",
        ages: { v: [6, 9], q: "Gerðarsafn býður upp á tvö námskeið í sumar fyrir 6-9 ára börn." },
        registrationUrl: { v: "https://www.abler.io/shop?country=IS&mode=programs", q: "https://www.abler.io/shop?country=IS&mode=programs", kind: "provider" },
        sessions: [{ key: "jul6", label: "6.–10. júlí (20 pláss)", dates: { v: d("07-06", "07-10"), q: "Myndlistarnámskeið 6. – 10. júlí, 20 pláss" }, times: { v: ["09:00", "13:00"], q: "Námskeiðið stendur í fjóra tíma, frá 9:00 – 13:00" } }],
        notes: ["Price not published on this page."],
      },
      {
        key: "bokagerd",
        name: "Menningarkrakkar: Bókagerð",
        nameEn: "Book-making course (6–9)",
        category: "crafts",
        ages: { v: [6, 9], q: "Gerðarsafn býður upp á tvö námskeið í sumar fyrir 6-9 ára börn." },
        registrationUrl: { v: "https://www.abler.io/shop?country=IS&mode=programs", q: "https://www.abler.io/shop?country=IS&mode=programs", kind: "provider" },
        sessions: [{ key: "jul13", label: "13.–17. júlí (20 pláss)", dates: { v: d("07-13", "07-17"), q: "Bókagerð: 13. – 17. júli, 20 pláss" }, times: { v: ["09:00", "13:00"], q: "Námskeiðið stendur í fjóra tíma, frá 9:00 – 13:00" } }],
        notes: ["Source spells the month \"júli\" (typo) – interpreted as July."],
      },
    ],
  },

  // ------------------------------------------------------------------ Garðabær municipal listing (many providers)
  {
    url: "https://www.gardabaer.is/ithrottir-og-tomstundir/sumarnamskeid",
    provider: "Garðabær",
    providerWebsite: "https://www.gardabaer.is",
    municipality: "Garðabær",
    area: "gardabaer",
    season: { v: 2026, q: "Mikið úrval sumarnámskeiða fyrir börn verður í boði sumarið 2026 í Garðabæ." },
    courses: [
      {
        key: "svanir",
        provider: "Skátafélagið Svanir",
        name: "Útilífsnámskeið Svana 2026",
        nameEn: "Scouts outdoor camp",
        category: "nature",
        area: "alftanes",
        description: "Útivera, skátastarf, leikir í náttúrunni og hópefli.",
        venue: { v: "Skátaheimili Svana, Bjarnastöðum, Álftanesi", q: "skátaheimili Svana á Álftanesi á Bjarnastöðum" },
        ages: { v: [6, 12], q: "krakka á aldrinum 6–12 ára (fædd 2014–2020)" },
        birthYears: { v: [2014, 2020], q: "krakka á aldrinum 6–12 ára (fædd 2014–2020)" },
        registrationUrl: { v: "https://www.abler.io/shop/svanir", q: "Skráningarsíðan okkar er https://www.abler.io/shop/svanir", kind: "provider" },
        sessions: [
          ["v1", "Vika 1", "06-15", "06-19", "Vika 1: 15.–19. júní"],
          ["v2", "Vika 2", "06-22", "06-26", "Vika 2: 22.–26. júní"],
          ["v3", "Vika 3", "06-29", "07-03", "Vika 3: 29. júní – 3. júlí"],
          ["v4", "Vika 4", "07-06", "07-10", "Vika 4: 6.–10. júlí"],
          ["v5", "Vika 5", "07-13", "07-17", "Vika 5: 13.–17. júlí"],
          ["v6", "Vika 6", "07-27", "07-31", "Vika 6: 27.–31. júlí"],
        ].map(([key, label, a, b, q]) => ({ key, label, dates: { v: d(a, b), q }, times: { v: ["09:00", "15:00"] as [string, string], q: "mánudaga til föstudaga kl. 09:00–15:00" } })),
        notes: ["Price not published on the municipal page.", "August weeks announced as \"kynntar síðar\" – not included."],
      },
      {
        key: "tafl",
        provider: "Taflfélag Garðabæjar",
        name: "Skáknámskeið fyrir börn í 1.–4. bekk",
        nameEn: "Chess camp (grades 1–4)",
        category: "chess",
        venue: { v: "Miðgarður", q: "skáknámskeið fyrir börn í 1-4 bekk í Miðgarði" },
        grades: { v: [1, 4], q: "(opið fyrir börn í 1. til 4. bekk.)" },
        registrationUrl: { v: "https://www.abler.io/shop/tg", q: "https://www.abler.io/shop/tg", kind: "provider" },
        sessions: [
          { key: "w26", label: "Vika 26", dates: { v: d("06-22", "06-26"), q: "Vika 26: 22.-26. júní - frá kl. 13 til 16." }, times: { v: ["13:00", "16:00"], q: "Vika 26: 22.-26. júní - frá kl. 13 til 16." } },
          { key: "w27", label: "Vika 27", dates: { v: d("06-29", "07-03"), q: "Vika 27: 29. júní-3. júlí - frá kl. 13 til 16." }, times: { v: ["13:00", "16:00"], q: "Vika 27: 29. júní-3. júlí - frá kl. 13 til 16." } },
        ],
        notes: ["Price not published on the municipal page."],
      },
      {
        key: "tafl-advanced",
        provider: "Taflfélag Garðabæjar",
        name: "Skáknámskeið fyrir lengra komna",
        nameEn: "Chess camp – advanced (grades 3–7)",
        category: "chess",
        venue: { v: "Miðgarður", q: "skáknámskeið fyrir börn í 1-4 bekk í Miðgarði" },
        grades: { v: [3, 7], q: "(Aðeins fyrir lengra komna skákkrakka, þ.e. ekki byrjendur í 3-7 bekk)" },
        registrationUrl: { v: "https://www.abler.io/shop/tg", q: "https://www.abler.io/shop/tg", kind: "provider" },
        sessions: [{ key: "w28", label: "Vika 28 (lengra komnir)", dates: { v: d("07-06", "07-10"), q: "Vika 28: 6.-10. júlí - frá kl. 13 til 16." }, times: { v: ["13:00", "16:00"], q: "Vika 28: 6.-10. júlí - frá kl. 13 til 16." } }],
        notes: ["Week 28 has a different eligibility (advanced, grades 3–7) from weeks 26–27, so it is a separate course."],
      },
      {
        key: "honnunarsafn-heimurinn",
        provider: "Hönnunarsafn Íslands",
        name: "Heimurinn heima - innanhússarkitektúr fyrir krakka!",
        nameEn: "Interior architecture for kids",
        category: "crafts",
        ages: { v: [9, 12], q: "Hönnunarsafnið býður upp á skapandi sumarnámskeið fyrir 9-12 ára" },
        registrationUrl: { v: "https://www.abler.io/shop/hnnunarsafn_slands", q: "https://www.abler.io/shop/hnnunarsafn_slands", kind: "provider" },
        sessions: [{ key: "jun23", label: "23.–26. júní", dates: { v: d("06-23", "06-26"), q: "Dagsetningar: 23.júní - 26.júní" }, times: { v: ["13:00", "16:00"], q: "Tími dags: kl 13:00-16:00" } }],
      },
      {
        key: "honnunarsafn-barbie",
        provider: "Hönnunarsafn Íslands",
        name: "Barbífatahönnun",
        nameEn: "Doll fashion design",
        category: "crafts",
        ages: { v: [9, 12], q: "Hönnunarsafnið býður upp á skapandi sumarnámskeið fyrir 9-12 ára" },
        registrationUrl: { v: "https://www.abler.io/shop/hnnunarsafn_slands", q: "https://www.abler.io/shop/hnnunarsafn_slands", kind: "provider" },
        sessions: [
          { key: "jun30", label: "30. júní – 3. júlí", dates: { v: d("06-30", "07-03"), q: "Dagsetningar: 30.júní til 3. júlí og 4. ágúst til 7 ágúst" }, times: { v: ["13:00", "16:00"], q: "Tími dags: kl 13:00-16:00" } },
          { key: "aug4", label: "4.–7. ágúst", dates: { v: d("08-04", "08-07"), q: "Dagsetningar: 30.júní til 3. júlí og 4. ágúst til 7 ágúst" }, times: { v: ["13:00", "16:00"], q: "Tími dags: kl 13:00-16:00" } },
        ],
      },
      ...(["6-9", "10-13"] as const).map((g) => ({
        key: `dbb-${g}`,
        group: { key: "dbb", name: "Skapandi sumarskóli DBB", nameEn: "Creative dance summer school" },
        provider: "Dansskóli Birnu Björns",
        name: `Skapandi sumarskóli DBB (${g} ára)`,
        nameEn: `Creative dance summer school (${g})`,
        category: "theatre",
        venue: { v: "Ásgarður", q: "Námskeiðin fara fram í Ásgarði frá 29 júní til 3 júlí" },
        ages: { v: (g === "6-9" ? [6, 9] : [10, 13]) as [number, number], q: "Frá kl. 9-12 fyrir 6-9 ára og frá 12.30 til 15:30 fyrir 10-13 ára" },
        registrationUrl: { v: "https://dansskolibb.is", q: "Skráning og nánari upplýsingar á dansskolibb.is", kind: "provider" as const },
        sessions: [{ key: "jun29", label: "29. júní – 3. júlí", dates: { v: d("06-29", "07-03"), q: "Námskeiðin fara fram í Ásgarði frá 29 júní til 3 júlí" }, times: { v: (g === "6-9" ? ["09:00", "12:00"] : ["12:30", "15:30"]) as [string, string], q: "Frá kl. 9-12 fyrir 6-9 ára og frá 12.30 til 15:30 fyrir 10-13 ára" } }],
      })),
      {
        key: "listasmidja",
        provider: "Listasmiðja Álftanesi – Nada Borosak",
        name: "Sumarnámskeið Listasmiðja á Álftanesi",
        nameEn: "Art workshop (two weeks)",
        category: "arts",
        area: "alftanes",
        venue: { v: "Álftanesskóli", q: "Námskeiðin verða með aðsetur í Álftanesskóla." },
        eligibilityText: "Námskeið fyrir krakka á grunnskólaaldri",
        sessions: [
          { key: "am", label: "15.–26. júní, fyrir hádegi", dates: { v: d("06-15", "06-26"), q: "15. júní - 26. Júní" }, times: { v: ["09:00", "12:00"], q: "kl. 9-12 eða kl.13-16" }, price: { v: 26500, q: "Verð fyrir 2 vikur: 26 500" }, priceNotes: "Annað barn fær 10% systkinaafslátt." },
          { key: "pm", label: "15.–26. júní, eftir hádegi", dates: { v: d("06-15", "06-26"), q: "15. júní - 26. Júní" }, times: { v: ["13:00", "16:00"], q: "kl. 9-12 eða kl.13-16" }, price: { v: 26500, q: "Verð fyrir 2 vikur: 26 500" }, priceNotes: "Annað barn fær 10% systkinaafslátt." },
        ],
        notes: ["Eligibility is only \"grunnskólaaldur\" (school age) – no numeric age range is published, so the planner treats eligibility as unknown."],
      },
      {
        key: "leikogsprell",
        provider: "Leik og Sprell",
        providerWebsite: "https://leikogsprell.is",
        name: "Leik og Sprell – söng- og leiklistarnámskeið",
        nameEn: "Singing & acting course",
        category: "theatre",
        ages: { v: [6, 13], q: "opið fyrir börn og unglinga á aldrinum 6-13 ára" },
        sessions: [
          { key: "alftanes", label: "Álftanes, 15.–20. júní", dates: { v: d("06-15", "06-20"), q: "Leik og Sprell verður á Álftanesi 15.-20. júní kl. 13:00-16:00" }, times: { v: ["13:00", "16:00"], q: "Leik og Sprell verður á Álftanesi 15.-20. júní kl. 13:00-16:00" } },
          { key: "urridaholt", label: "Urriðaholt, 20.–24. júlí", dates: { v: d("07-20", "07-24"), q: "Urriðaholti 20.-24. júlí, kl. 9:00-12:00" }, times: { v: ["09:00", "12:00"], q: "Urriðaholti 20.-24. júlí, kl. 9:00-12:00" } },
        ],
        notes: ["\"Fimm dagar\" but the Álftanes dates 15.–20. júní include a Saturday and the 17 June holiday – dates kept as published."],
      },
      {
        key: "myndasogur",
        provider: "Bókasafn Garðabæjar",
        name: "Teiknum myndasögublað",
        nameEn: "Comics & character design workshop",
        category: "arts",
        venue: { v: "Bókasafn Garðabæjar", q: "námskeið í myndasögugerð og karakterhönnun á Bókasafni Garðabæjar" },
        ages: { v: [8, 12], q: "Námskeiðið er ætlað börnum á aldrinum 8-12 ára." },
        sessions: [{ key: "jun15", label: "15., 16., 18. og 19. júní", dates: { v: d("06-15", "06-19"), q: "daganna 15., 16., 18. og 19. júní frá kl. 9-12" }, weekdays: [1, 2, 4, 5], times: { v: ["09:00", "12:00"], q: "daganna 15., 16., 18. og 19. júní frá kl. 9-12" }, price: { v: 7000, q: "Þátttökugjald er 7.000.- krónur á hvert barn" } }],
      },
      // Providers listed with 2026 information but without dated sessions (directory only, not schedulable)
      { key: "vifill", provider: "Skátafélagið Vífill", name: "Útilífsskóli Vífils", nameEn: "Scouts outdoor school", category: "nature", ages: { v: [7, 12], q: "Námskeiðin eru ætluð börnum á aldrinum 7 til 12 ára, fædd árin 2013 til 2018." }, birthYears: { v: [2013, 2018], q: "Námskeiðin eru ætluð börnum á aldrinum 7 til 12 ára, fædd árin 2013 til 2018." }, registrationUrl: { v: "https://www.abler.io/shop/vifill", q: "https://www.abler.io/shop/vifill", kind: "provider" }, sessions: [], notes: ["Hours (09:15–16:00) are published but no session dates."] },
      { key: "soti", provider: "Hestamannafélagið Sóti", name: "Pollanámskeið og ævintýranámskeið", nameEn: "Pony & adventure riding courses", category: "horse_riding", area: "alftanes", ages: { v: [5, 10], q: "Námskeiðin eru fyrir 5-10 ára." }, sessions: [], notes: ["Only the overall period \"frá 15 júní til og með 14 ágúst\" is published – no session dates or times."] },
      { key: "stjarnan-karfa", provider: "Ungmennafélagið Stjarnan", name: "Körfuboltaskóli Stjörnunnar", nameEn: "Basketball school", category: "basketball", birthYears: { v: [2016, 2019], q: "fyrir krakka í 1.-4.bekk (f.2016-2019)" }, grades: { v: [1, 4], q: "fyrir krakka í 1.-4.bekk (f.2016-2019)" }, registrationUrl: { v: "https://www.abler.io/shop/Stjarnan?program=Q2x1YlNlcnZpY2U6Mjg2MDc=", q: "https://www.abler.io/shop/Stjarnan?program=Q2x1YlNlcnZpY2U6Mjg2MDc=", kind: "course" }, sessions: [], notes: ["\"frá 9-12 á virkum dögum\" but no session dates are published on this page."] },
      { key: "hestalif", provider: "Reiðskólinn Hestalíf", name: "Hestanámskeið Hestalífs", nameEn: "Riding courses", category: "horse_riding", ages: { v: [5, 16], q: "Námskeið fyrir börn frá 5-16 ára" }, venue: { v: "Dreyravellir 1 (Hestamannafélagið Sprettur)", q: "Dreyravöllum 1 (Hestamannafélagið Sprettur)" }, sessions: [], notes: ["No dates, times or prices published on this page."] },
      { key: "vogur", provider: "Siglingaklúbburinn Vogur", providerWebsite: "https://seglbatur.is", name: "Sjósportnámskeið Vogs", nameEn: "Sailing & watersports week", category: "sailing", ages: { v: [10, 18], q: "fyrir börn og ungmenni á aldrinum 10-18 ára" }, sessions: [], notes: ["\"Vikulöng námskeið frá kl. 9-12 eða 13-16 í júní og júlí\" – no specific weeks published here."] },
      { key: "dyroglist", provider: "Dýr og list", name: "Dýr og list", nameEn: "Animals & art", category: "nature", ages: { v: [5, 11], q: "Dýr og list - 5-11 ára" }, sessions: [], notes: ["\"Kl. 9-12 eða 13-16 daglega (í júní og júlí)\" – no session dates; booking by e-mail."] },
    ],
  },

  // ------------------------------------------------------------------ Eiríksstaðir / Dalabyggð
  {
    url: "https://dalir.is/frettir/vertu-vikingur-sumarnamskeid-2026/",
    provider: "Eiríksstaðir",
    municipality: "Dalabyggð",
    area: "dalabyggd",
    season: { v: 2026, q: "Vertu víkingur! - Sumarnámskeið 2026" },
    courses: [
      {
        key: "vertu-vikingur",
        name: "Vertu víkingur!",
        nameEn: "Be a Viking! outdoor camp",
        category: "nature",
        description: "Útivera, ævintýri, þrautir og handverk, í kringum Búðardal og á Eiríksstöðum.",
        birthYears: { v: [2014, 2019], q: "Námskeiðið er fyrir börn fædd 2014 – 2019." },
        registrationUrl: { v: "https://www.abler.io/shop/dalabyggd/1", q: "Skráning á námskeið [https://www.abler.io/shop/dalabyggd/1]", kind: "provider" },
        sessions: [
          ["v1", "Vika 1", "06-08", "06-12", "Vika 1: 8. – 12. júní"],
          ["v2", "Vika 2", "06-15", "06-19", "Vika 2: 15. – 19. júní"],
          ["v3", "Vika 3", "06-22", "06-26", "Vika 3: 22. – 26. júní"],
        ].map(([key, label, a, b, q]) => ({
          key,
          label,
          dates: { v: d(a, b), q },
          times: { v: ["09:00", "15:00"] as [string, string], q: "Mánudaga til fimmtudaga frá kl. 09.00-15.00" },
          price: { v: 19500, q: "Gjald fyrir hverja viku er 19.500 krónur" },
          priceNotes: "15% systkinaafsláttur. Föstudaga kl. 09:00–12:00. Vika fellur niður ef færri en 10 skrá sig.",
        })),
        notes: ["Fridays end at 12:00; the session times (09:00–15:00) are those of Monday–Thursday."],
      },
    ],
  },

  // ------------------------------------------------------------------ Tennishöllin (Kópavogur)
  {
    url: "https://tfk.is/tennisskolinn-i-sumar/",
    provider: "Tennishöllin",
    providerWebsite: "https://tfk.is",
    municipality: "Kópavogur",
    area: "kopavogur",
    season: { v: 2026, q: "Tennis- og leikjaskólinn sumar 2026" },
    courses: (
      [
        ["am", "fyrir hádegi", ["09:00", "12:00"], 37900],
        ["pm", "eftir hádegi", ["13:00", "16:00"], 37900],
        ["full", "allan daginn", ["09:00", "16:00"], 56900],
      ] as const
    ).map(([k, label, times, price]) => ({
      key: `tennis-${k}`,
      group: { key: "tennis", name: "Tennis- og leikjaskólinn", nameEn: "Tennis & games school" },
      name: `Tennis- og leikjaskólinn (${label})`,
      nameEn: `Tennis & games school (${k === "full" ? "full day" : k === "am" ? "mornings" : "afternoons"})`,
      category: "tennis",
      ages: { v: [5, 13] as [number, number], q: "námskeið fyrir alla krakka á aldrinum 5-13 ára" },
      sessions: (
        [
          ["n1", "1. námskeið", "06-09", "06-19", "1. námskeið 9. júní – 19. júní", "https://www.abler.io/shop/tennishollin/1/product/Q2x1YlNlcnZpY2U6NTM3OTk="],
          ["n2", "2. námskeið", "06-22", "07-03", "2. námskeið 22. júní – 3. júlí", "https://www.abler.io/shop/tennishollin/1/product/Q2x1YlNlcnZpY2U6NTQ0NDc="],
          ["n3", "3. námskeið", "07-06", "07-17", "3. námskeið 6. júlí – 17. júlí", "https://www.abler.io/shop/tennishollin/1/product/Q2x1YlNlcnZpY2U6NTQ0NTE="],
          ["n4", "4. námskeið", "07-20", "07-31", "4. námskeið 20.júlí – 31. júlí", "https://www.abler.io/shop/tennishollin/1/product/Q2x1YlNlcnZpY2U6NTQ0NTI="],
          ["n5", "5. námskeið", "08-04", "08-14", "5. Námskeið 4. ágúst – 14.ágúst", "https://www.abler.io/shop/tennishollin/1/product/Q2x1YlNlcnZpY2U6NTQ0NTQ="],
        ] as const
      ).map(([key, l, a, b, q, reg]) => ({
        key: `${k}-${key}`,
        label: `${l} (2 vikur)`,
        dates: { v: d(a, b), q },
        times: { v: [...times] as [string, string], q: "Hægt er að taka námskeið sem stendur frá kl. 9:00 – 12:00 eða frá kl. 13:00 – 16:00 eða allan daginn." },
        price: { v: price, q: "Fullt tveggja vikna námskeið kostar 37.900 kr hálfan daginn en 56.900 kr heill dagur." },
        priceNotes: "Stök vika: 21.900 kr hálfan dag / 33.900 kr heilan dag. 10% systkinaafsláttur.",
        registrationUrl: { v: reg, q: reg },
      })),
      notes: ["Full-day hours are stated only as \"allan daginn\"; 09:00–16:00 combines the two published half-day slots."],
    })),
  },

  // ------------------------------------------------------------------ Grótta (Seltjarnarnes)
  {
    url: "https://grotta.is/almennt/namskeid-sumarid-2026/",
    provider: "Íþróttafélagið Grótta",
    providerWebsite: "https://grotta.is",
    municipality: "Seltjarnarnes",
    area: "seltjarnarnes",
    season: { v: 2026, q: "Námskeið sumarið 2026" },
    courses: (() => {
      const reg = { v: "https://www.abler.io/shop/grotta/sumarnamskeid", q: "Skráning inn á Abler! https://www.abler.io/shop/grotta/sumarnamskeid", kind: "provider" as const };
      const sixWeeks: [string, string, string, string][] = [
        ["jun15", "06-15", "06-19", "15.–19. júní"],
        ["jun22", "06-22", "06-26", "22.–26. júní"],
        ["jun29", "06-29", "07-03", "29. júní–3. júlí"],
        ["jul6", "07-06", "07-10", "6.–10. júlí"],
        ["aug4", "08-04", "08-07", "4.–7. ágúst"],
        ["aug10", "08-10", "08-14", "10.–14. ágúst"],
      ];
      const leikPrice = (key: string) =>
        key === "aug4"
          ? { price: { v: 11400, q: "Fyrir fjögurra daga vikurnar er verðið 11.400 kr. fyrir heilan dag" } }
          : key === "jun15"
            ? { priceNotes: "4- eða 5-daga verð (17. júní fellur í vikuna) – síðan tilgreinir ekki hvort gildir." }
            : { price: { v: 14250, q: "Verð fyrir heila viku er 14.250 kr. fyrir heilan dag" } };
      return [
        {
          key: "leikjanamskeid",
          name: "Leikjanámskeið Gróttu",
          nameEn: "Games camp",
          category: "day_camp",
          birthYears: { v: [2018, 2019], q: "Aldur fyrir leikjanámskeið : Börn fædd 2018-2019" },
          registrationUrl: reg,
          sessions: sixWeeks.map(([key, a, b, q]) => ({ key, label: q, dates: { v: d(a, b), q }, ...leikPrice(key) })),
          notes: ["Daily hours are not published (full day / half day / gæsla prices only), so sessions are not schedulable."],
        },
        {
          key: "aevintyri",
          name: "Ævintýranámskeið Gróttu",
          nameEn: "Adventure camp",
          category: "nature",
          eligibilityText: "Börn fædd 216-2017",
          registrationUrl: reg,
          sessions: sixWeeks.map(([key, a, b, q]) => ({ key, label: q, dates: { v: d(a, b), q }, ...leikPrice(key) })),
          notes: ["Birth years are published as \"216-2017\" (typo) – ambiguous, so eligibility is left unknown.", "Daily hours are not published."],
        },
        {
          key: "survivor",
          name: "Survivor",
          nameEn: "Survivor outdoor challenge",
          category: "nature",
          birthYears: { v: [2013, 2015], q: "Aldur fyrir survivor 2013-2015" },
          registrationUrl: reg,
          sessions: sixWeeks
            .filter(([key]) => key !== "aug10")
            .map(([key, a, b, q]) => ({
              key,
              label: q,
              dates: { v: d(a, b), q },
              ...(key === "aug4"
                ? { price: { v: 6800, q: "Fyrir fjögurra daga vikuna er verðið 6.800 kr." } }
                : key === "jun15"
                  ? { priceNotes: "4- eða 5-daga verð – síðan tilgreinir ekki hvort gildir." }
                  : { price: { v: 8500, q: "Verð fyrir heila viku er 8.500 kr. (miðað við 5 daga)." } }),
            })),
          notes: ["Daily hours are not published."],
        },
        {
          key: "handbolti",
          name: "Handboltaskóli Gróttu/KR",
          nameEn: "Handball school",
          category: "handball",
          birthYears: { v: [2015, 2020], q: "Aldur fyrir handboltann: 2015-2020" },
          registrationUrl: reg,
          sessions: [
            ["jul27", "07-27", "07-31", "27.–31. júlí", 12000],
            ["aug4", "08-04", "08-07", "4.–7. ágúst", 9600],
            ["aug10", "08-10", "08-14", "10.–14. ágúst", 12000],
            ["aug17", "08-17", "08-21", "17.–21. ágúst", 12000],
          ].map(([key, a, b, q, p]) => ({
            key: key as string,
            label: q as string,
            dates: { v: d(a as string, b as string), q: q as string },
            times: { v: ["09:00", "12:00"] as [string, string], q: "Námskeiðið er frá kl. 9:00–12:00" },
            price: p === 9600 ? { v: 9600, q: "Fyrir fjögurra daga vikuna 4.–7. ágúst er verðið 9.600 kr." } : { v: 12000, q: "Verð fyrir heila viku er 12.000 kr. (miðað við 5 daga)." },
            priceNotes: "Öll námskeiðin: 40.000 kr. Gæsla kl. 8–9 og 12–13.",
          })),
        },
        {
          key: "afreksskoli",
          name: "Afreksskóli Gróttu/KR",
          nameEn: "Advanced handball school",
          category: "handball",
          registrationUrl: reg,
          sessions: [
            ["jul27", "07-27", "07-30", "27.–30. júlí", 9500],
            ["aug4", "08-04", "08-06", "4.–6. ágúst", 8000],
            ["aug10", "08-10", "08-13", "10.–13. ágúst", 9500],
            ["aug17", "08-17", "08-20", "17.–20. ágúst", 9500],
          ].map(([key, a, b, q, p]) => ({
            key: key as string,
            label: q as string,
            dates: { v: d(a as string, b as string), q: q as string },
            price: p === 8000 ? { v: 8000, q: "Fyrir vikuna 4.–6. ágúst er verðið 8.000 kr." } : { v: 9500, q: "Verð fyrir heila viku er 9.500 kr." },
          })),
          notes: ["No age requirement or hours published."],
        },
        {
          key: "sund",
          name: "Sundnámskeið Gróttu",
          nameEn: "Swimming lessons",
          category: "swimming",
          registrationUrl: reg,
          sessions: [
            ["h1", "Hópur 1", ["08:30", "09:10"], "Hópur 1: 8:30–9:10"],
            ["h3", "Hópur 3", ["09:50", "10:30"], "Hópur 3: 9:50–10:30"],
            ["h4", "Hópur 4", ["10:35", "11:15"], "Hópur 4: 10:35–11:15"],
            ["h5", "Hópur 5", ["11:20", "12:00"], "Hópur 5: 11:20–12:00"],
          ].map(([key, label, times, q]) => ({
            key: key as string,
            label: `15.–26. júní, ${label}`,
            dates: { v: d("06-15", "06-26"), q: "15.–26. júní" },
            times: { v: times as [string, string], q: q as string },
            price: { v: 15000, q: "Verð fyrir námskeiðið er 15.000 kr." },
          })),
          notes: ["No age requirement published.", "Group 2 is listed as \"júní–10. júlí\" with the start day missing – omitted."],
        },
        {
          key: "fimleikar",
          name: "Fimleika- og leikjaskóli Gróttu",
          nameEn: "Gymnastics & games school",
          category: "gymnastics",
          ages: { v: [6, 10], q: "Fjölbreytt námskeið – fyrir 6–10 ára börn, fædd 2016–2020" },
          birthYears: { v: [2016, 2020], q: "Fjölbreytt námskeið – fyrir 6–10 ára börn, fædd 2016–2020" },
          registrationUrl: reg,
          sessions: [
            ["n1", "06-11", "06-12", "Námskeið 1: 11.–12. júní, 2 dagar"],
            ["n2", "06-15", "06-19", "Námskeið 2: 15.–19. júní, 4 dagar"],
            ["n3", "06-22", "06-26", "Námskeið 3: 22.–26. júní, 5 dagar"],
            ["n4", "06-29", "07-03", "Námskeið 4: 29. júní – 3. júlí, 5 dagar"],
            ["n5", "07-06", "07-10", "Námskeið 5: 6.–10. júlí, 5 dagar"],
            ["n6", "07-13", "07-17", "Námskeið 6: 13.–17. júlí, 5 dagar"],
            ["n7", "08-04", "08-07", "Námskeið 7: 4.–7. ágúst, 4 dagar"],
            ["n8", "08-10", "08-14", "Námskeið 8: 10.–14. ágúst, 5 dagar"],
            ["n9", "08-17", "08-21", "Námskeið 9: 17.–21. ágúst, 5 dagar"],
          ].map(([key, a, b, q]) => ({
            key,
            label: q.split(":")[0],
            dates: { v: d(a, b), q },
            times: { v: ["09:00", "16:00"] as [string, string], q: "Skipulögð dagskrá: frá 09:00 til 16:00" },
            ...(q.endsWith("5 dagar")
              ? { price: { v: 19950, q: "5 daga námskeið – heill dagur: 19.950 kr" }, priceNotes: "Hálfur dagur: 11.900 kr. Gæsla frá 08:30." }
              : { priceNotes: "Verð fyrir 2- og 4-daga námskeið er ekki birt." }),
          })),
        },
        {
          key: "fotbolti",
          name: "Knattspyrnuskóli Gróttu",
          nameEn: "Football school",
          category: "football",
          birthYears: { v: [2016, 2021], q: "Eru þau fyrir börn fædd 2016-2021" },
          registrationUrl: reg,
          sessions: [
            ["n1", "06-12", "06-19", "Námskeið 1: 12-19 júní"],
            ["n2", "06-22", "06-26", "Námskeið 2: 22-26 júní"],
            ["n3", "06-29", "07-03", "Námskeið 3: 29 júní – 3 júlí"],
            ["n4", "07-06", "07-10", "Námskeið 4: 6 – 10 júlí"],
            ["n5", "07-13", "07-17", "Námskeið 5: 13-17 júlí"],
            ["n6", "07-20", "07-24", "Námskeið 6: 20-24 júlí"],
            ["n7", "07-27", "07-31", "Námskeið 7: 27 – 31 júlí"],
          ].map(([key, a, b, q]) => ({ key, label: q.split(":")[0], dates: { v: d(a, b), q }, price: { v: 12900, q: "Verð í knattspyrnuskólann fyrir hvert námskeið er 12.900" } })),
          notes: ["Hours are not published.", "\"Námskeið 1: 12-19 júní\" spans more than five days although each course is said to be 5 days – kept as published."],
        },
        {
          key: "akademia",
          name: "Knattspyrnu akademía Gróttu",
          nameEn: "Football academy",
          category: "football",
          eligibilityText: "Fyrir börn fædd 2012-215",
          registrationUrl: reg,
          sessions: [
            ["n1", "06-15", "06-19", "Námskeið 1: 15-19 júní"],
            ["n2", "06-22", "06-26", "Námskeið 2: 22-26 júní"],
            ["n3", "06-29", "07-03", "Námskeið 3: 29 júní – 3 júlí"],
            ["n4", "07-06", "07-10", "Námskeið 4: 6 – 10 júlí"],
            ["n5", "07-20", "07-24", "Námskeið 5: 20-24 júlí"],
          ].map(([key, a, b, q]) => ({ key, label: q.split(":")[0], dates: { v: d(a, b), q }, weekdays: [1, 2, 4], price: { v: 7900, q: "Verð í akademínua fyrir hvert námskeið er 7.900" } })),
          notes: ["Birth years published as \"2012-215\" (typo) – eligibility left unknown.", "Training on Mon, Tue and Thu; hours not published."],
        },
      ];
    })(),
  },

  // ------------------------------------------------------------------ GKG golf (Garðabær)
  {
    url: "https://gkg.is/barna-og-unglingastarf/golfleikjanamskeid-gkg/",
    provider: "Golfklúbburinn GKG",
    providerWebsite: "https://gkg.is",
    municipality: "Garðabær",
    area: "gardabaer",
    season: { v: 2026, q: "Dagsetningar og tími 2026:" },
    courses: [
      {
        key: "golfleikjanamskeid",
        name: "Golfleikjanámskeið GKG",
        nameEn: "Golf games camp",
        category: "golf",
        venue: { v: "GKG við Vífilstaðaveg", q: "Golfleikjanámskeiðin fara fram í GKG við Vífilstaðaveg." },
        ages: { v: [6, 11], q: "á aldrinum, 6 til 11 ára(2020-2015)" },
        birthYears: { v: [2015, 2020], q: "á aldrinum, 6 til 11 ára(2020-2015)" },
        registrationUrl: { v: "https://www.xps.is/shop/gkg", q: "SKRÁ Á GOLFLEIKJANÁMSKEIÐ [https://www.xps.is/shop/gkg]", kind: "provider" },
        sessions: [
          ["v1", "06-15", "06-19", "Námskeiðsvika 1: 15.júní – 19.júní (4 dagar)", 4],
          ["v2", "06-22", "06-26", "Námskeiðsvika 2: 22.júní – 26.júní (5 dagar)", 5],
          ["v3", "06-29", "07-03", "Námskeiðsvika 3: 29.júní – 3.júlí (5 dagar)", 5],
          ["v4", "07-13", "07-16", "Námskeiðsvika 4: 13.júlí – 16.júlí (4 dagar)", 4],
          ["v5", "07-20", "07-22", "Námskeiðsvika 5: 20.júlí – 22.júlí (3 dagar)", 3],
          ["v6", "07-27", "07-31", "Námskeiðsvika 6: 27.júlí – 31.júlí (5 dagar)", 5],
          ["v7", "08-04", "08-07", "Námskeiðsvika 7: 4.ágúst – 7.ágúst (4 dagar)", 4],
          ["v8", "08-10", "08-14", "Námskeiðsvika 8: 10.ágúst – 14.ágúst (5 dagar)", 5],
        ].map(([key, a, b, q, days]) => ({
          key: key as string,
          label: (q as string).split(":")[0],
          dates: { v: d(a as string, b as string), q: q as string },
          price:
            days === 5 ? { v: 18000, q: "5 daga námskeið kr. 18.000kr" } : days === 4 ? { v: 14400, q: "4 daga námskeið kr. 14.400kr" } : { v: 10800, q: "3 daga námskeið 10.800 kr" },
        })),
        notes: ["\"kl. 9-12 eða kl. 13-16 (þó ekki allar vikurnar)\" – which weeks have which slot is not published, so times are left unknown."],
      },
    ],
  },

  // ------------------------------------------------------------------ Húnabyggð (PDF)
  {
    url: "https://www.hunabyggd.is/static/files/sumarfjor-2026-loka-utgafa.pdf",
    provider: "Húnabyggð",
    providerWebsite: "https://www.hunabyggd.is",
    municipality: "Húnabyggð",
    area: "hunabyggd",
    season: { v: 2026, q: "Dagskrá2026" },
    courses: (["yngri", "eldri"] as const).map((g) => {
      const young = g === "yngri";
      const weeks: [string, string, string, string][] = [
        ["w1", "06-08", "06-12", "Vikan 8. júní - 12. júní - Heilsu og íþróttavika"],
        ["w2", "06-15", "06-19", "Vikan 15. júní - 19. júní - Menningin okkar"],
        ["w3", "06-22", "06-26", "Vikan 22. júní - 26. júní - Viðbragðsaðilarnir okkar"],
        ["w4", "06-29", "07-03", "Vikan 29. júní - 3. júlí - Listavika"],
        ["w5", "07-06", "07-10", "Vikan 6. júlí - 10. júlí - Gaman saman"],
        ["w6", "07-13", "07-17", "Vikan 13. júlí - 17. júlí - Leik og sprell"],
      ];
      return {
        key: `sumarfjor-${g}`,
        group: { key: "sumarfjor", name: "Sumarfjör í Húnabyggð", nameEn: "Summer fun programme" },
        name: `Sumarfjör í Húnabyggð (${young ? "yngri hópur" : "eldri hópur"})`,
        nameEn: `Summer fun programme (${young ? "younger" : "older"} group)`,
        category: "day_camp",
        birthYears: young
          ? { v: [2018, 2019] as [number, number], q: "Börn fædd 2018-2019 kl. 9-12 alla virka daga" }
          : { v: [2014, 2017] as [number, number], q: "Börn fædd 2014-2017 kl. 13-16 alla virka daga." },
        sessions: weeks.map(([key, a, b, q]) => ({
          key,
          label: q.replace(/^Vikan /, ""),
          dates: { v: d(a, b), q },
          ...(young && key === "w6"
            ? {}
            : { times: young ? { v: ["09:00", "12:00"] as [string, string], q: "Börn fædd 2018-2019 kl. 9-12 alla virka daga" } : { v: ["13:00", "16:00"] as [string, string], q: "Börn fædd 2014-2017 kl. 13-16 alla virka daga." } }),
          price: { v: 3000, q: "3.000 kr vikan." },
          priceNotes: "50% systkinaafsláttur fyrir systkini skráð sömu vikuna.",
        })),
        notes: young
          ? ["Last week's hours conflict within the PDF (\"kl. 12-16\" vs \"kl. 13 - 16\") – left unknown.", "A web-search snippet claimed 4.000 kr; the source PDF says 3.000 kr per week."]
          : ["The PDF also lists \"Eldri hópur. Börn fædd 2016 - 2017\" – conflicts with 2014–2017 (stated twice); 2014–2017 used and flagged."],
      };
    }),
  },

  // ------------------------------------------------------------------ Klifið (Garðabær) – via Visit Reykjavík
  {
    url: "https://visitreykjavik.is/event/creative-summer-course-6-9-years-old-0",
    provider: "Klifið – Skapandi setur",
    providerWebsite: "https://www.klifid.is",
    municipality: "Garðabær",
    area: "gardabaer",
    season: { v: 2026, q: "will be available for children aged 6–9 and 9–12 in the summer of 2026" },
    courses: (
      [
        ["6-9", [6, 9], "Age: 6–9 years", [["A", "06-15", "06-19", "A – Creative Summer Fun Age: 6–9 years 15–19 June Afternoon"], ["C", "06-29", "07-03", "C – Creative Summer Fun Age: 6–9 years 29 June – 3 July Afternoon"]]],
        ["5-8", [5, 8], "Age: 5–8 years", [["D", "07-06", "07-10", "D – Creative Summer Fun Age: 5–8 years 6–10 July Morning"], ["G", "07-13", "07-17", "G – Creative Summer Fun Age: 5–8 years 13–17 July Afternoon"]]],
        ["8-11", [8, 11], "Age: 8–11 years", [["E", "07-06", "07-10", "E – Creative Summer Fun Age: 8–11 years 6–10 July Afternoon"], ["F", "07-13", "07-17", "F – Creative Summer Fun Age: 8–11 years 13–17 July Morning"]]],
      ] as const
    ).map(([g, ages, ageQ, sess]) => ({
      key: `skapandi-${g}`,
      group: { key: "skapandi", name: "Skapandi sumarfjör – Creative Summer Fun" },
      name: `Skapandi sumarfjör – Creative Summer Fun (${g.replace("-", "–")} ára)`,
      category: "arts",
      venue: { v: "Klifið, Skólabraut 5, 210 Garðabær", q: "Address: Skólabraut 5, 210 Garðabær" },
      ages: { v: [...ages] as [number, number], q: ageQ },
      registrationUrl: { v: "https://www.klifid.is/namskeid/skapandi-sumarfjor", q: "https://www.klifid.is/namskeid/skapandi-sumarfjor", kind: "course" as const },
      sessions: sess.map(([key, a, b, q]) => ({ key, label: `Course ${key} (${q.endsWith("Morning") ? "morning" : "afternoon"})`, dates: { v: d(a, b), q } })),
      notes: ["Only \"Morning\"/\"Afternoon\" is published per course, not exact hours – times left unknown."],
    })),
  },

  // ------------------------------------------------------------------ Kópavogur – Sumarfrístund
  {
    url: "https://www.kopavogur.is/thjonusta/born-og-ungmenni/sumar-i-kopavog/sumarnamskeid",
    provider: "Kópavogsbær",
    providerWebsite: "https://www.kopavogur.is",
    municipality: "Kópavogur",
    area: "kopavogur",
    season: { v: 2026, q: "Skráningar á sumarnámskeið á vegum Kópavogsbæjar hófust á sumardaginn fyrsta 23. apríl 2026." },
    courses: [
      {
        key: "sumarfristund-hordu",
        name: "Sumarfrístund í Hörðuvallaskóla",
        nameEn: "Summer day care (6–9), Hörðuvallaskóli",
        category: "day_camp",
        birthYears: { v: [2016, 2019], q: "Sumarfrístund fyrir börn fædd 2016 – 2019" },
        venue: { v: "Hörðuvallaskóli (Frístund Hörðuheima)", q: "Sumarfrístund í Hörðuvallaskóla" },
        registrationUrl: { v: "https://www.abler.io/shop/kopavogur", q: "Skráning [https://www.abler.io/shop/kopavogur]", kind: "provider" },
        sessions: [{ key: "weekly", label: "Weekly enrolment (dates not published)", times: { v: ["09:00", "16:00"], q: "Opnunartími er frá kl 09:00 – 16:00." }, price: { v: 13000, q: "Námskeiðsgjald er 13.000 kr. vikan." }, priceNotes: "Gæsla 08:00–09:00 og 16:00–17:00: 620 kr. á klst." }],
        notes: ["Weekly price and hours are published, but not which weeks run – not schedulable."],
      },
    ],
  },
];
