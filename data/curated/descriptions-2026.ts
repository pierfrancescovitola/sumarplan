/**
 * English descriptions of the summer 2026 courses, written 2026-12-06 from the provider pages
 * captured in data/snapshots/ (the same pages the curated records in summer-2026.ts come from).
 *
 *  - summary: 10–20 words, shown on the activity card.
 *  - details: 50–80 words, shown on the activity page.
 *
 * Rules: every statement paraphrases or translates the source page – nothing is added. `sources`
 * holds verbatim quotes (in the page's language) that back the text; tests/course-descriptions
 * checks that each quote occurs in the snapshot. Where the page says too little for 50 words,
 * the text stays shorter and `thin` says why, instead of padding it with invented detail.
 * Applied to the courses by `npm run db:seed`.
 */

export type CourseDescription = {
  /** Curated page URL + course key (see summer-2026.ts). */
  page: string;
  key: string;
  summary: string;
  details: string;
  sources: string[];
  /** Set when the source gives too little for a 50-word description – the reason. */
  thin?: string;
};

const VIKINGUR = "https://vikingur.is/sumarnamskeid/";
const HAFNARBORG = "https://hafnarborg.is/en/summer-workshops-2026-arts-and-music/";
const MENNING = "https://menning.kopavogur.is/2026/05/29/sumarnamskeid-menningarkrakkar-6-9-ara-2/";
const GARDABAER = "https://www.gardabaer.is/ithrottir-og-tomstundir/sumarnamskeid";
const DALIR = "https://dalir.is/frettir/vertu-vikingur-sumarnamskeid-2026/";
const TFK = "https://tfk.is/tennisskolinn-i-sumar/";
const GROTTA = "https://grotta.is/almennt/namskeid-sumarid-2026/";
const GKG = "https://gkg.is/barna-og-unglingastarf/golfleikjanamskeid-gkg/";
const HUNABYGGD = "https://www.hunabyggd.is/static/files/sumarfjor-2026-loka-utgafa.pdf";
const KLIFID = "https://visitreykjavik.is/event/creative-summer-course-6-9-years-old-0";
const KOPAVOGUR = "https://www.kopavogur.is/thjonusta/born-og-ungmenni/sumar-i-kopavog/sumarnamskeid";

const GROTTA_THIN = "Grótta's page lists only dates, ages and prices for this course – no description of the programme.";

const hafnarborg = (g: string, hours: string): CourseDescription => ({
  page: HAFNARBORG,
  key: `workshops-${g}`,
  summary: "Creative art workshops at the Hafnarborg museum where children draw, paint and sculpt, inspired by the exhibitions.",
  details:
    `Children aged ${g.replace("-", "–")} explore their surroundings in an artistic way and take inspiration from the museum's exhibitions. ` +
    "The basics of visual art are introduced playfully through exploration, observation and experimentation with drawing, painting and sculpture. " +
    `This group meets ${hours}. The 22–26 June workshop adds music and singing and ends with a family concert on Friday 26 June at 5 p.m. Places are limited.`,
  sources: [
    "take inspiration from the museum’s exhibitions",
    "the fundamentals of visual art are introduced through exploration, observation and experimentation",
    "Children will work with various media – drawing, painting and sculpture",
    "concluding with the children’s participation in a family concert on Friday June 26th at 5 p.m.",
    "Note that there is limited availability for the summer workshops.",
  ],
});

const dbb = (g: string, hours: string): CourseDescription => ({
  page: GARDABAER,
  key: `dbb-${g}`,
  summary: "Five days of dance, music, games, outdoor time and creative projects with Dansskóli Birnu Björns.",
  details:
    "A varied week at Ásgarður (29 June–3 July) of dance, music, games, outdoor time, creativity and all kinds of projects, where children enjoy movement and creative work. " +
    "The school stresses a safe, encouraging setting, good company, friendship and the joy of dancing. " +
    `It suits everyone – children who have danced before and those trying something new, from inside or outside the school. Ages ${g.replace("-", "–")}, ${hours}. Places are limited.`,
  sources: [
    "5 dagar af dansi, tónlist, leikjum, útiveru, sköpun og alls konar verkefnum.",
    "Við leggjum áherslu á öruggt og uppbyggjandi umhverfi, góða samveru, vináttu og dansgleði.",
    "Námskeiðið hentar öllum, bæði þeim sem hafa dansað áður og þeim sem vilja prófa eitthvað nýtt.",
    "Frá kl. 9-12 fyrir 6-9 ára og frá 12.30 til 15:30 fyrir 10-13 ára",
  ],
});

const tennisCommon =
  "Run by Tennishöllin with the Kópavogur, Garðabær and Hafnarfjörður tennis clubs, the course teaches tennis basics through ball, running and tennis games and mini tennis, plus kids' aerobics, a treasure hunt and more. " +
  "There is about one coach per six children, grouped by age, and play is outdoors whenever the weather allows. Each course ends with a pizza party and a certificate.";
const tennisSources = [
  "Markmið námskeiðanna er að kenna undirstöðuatriði tennisíþróttarinnar í bland við skemmtilega bolta-, hlaupa- og tennisleiki auk þess sem spilaður er mini tennis.",
  "Ýmislegt annað er til gamans gert svo sem barnaeróbikk með skemmtilegri tónlist, ratleikur, tarzanleikur og fleira.",
  "Miðað er við að um það bil einn leiðbeinandi sé á hver 6 börn. Börnunum er skipt í hópa eftir aldri.",
  "Í lok hvers námskeiðs er haldin pizzuveisla og allir nemendur fá viðurkenningarskjal.",
];
const tennis = (k: "am" | "pm" | "full", extra: string, quote: string): CourseDescription => ({
  page: TFK,
  key: `tennis-${k}`,
  summary: "A popular tennis and games school where children aged 5–13 learn tennis basics through games and mini tennis.",
  details: `${tennisCommon} ${extra}`,
  sources: [...tennisSources, quote],
});

const hunabyggdCommon =
  "Sumarfjör mixes games, fun and learning: sports, arts, outings and a swimming party. Each week has a theme – health and sport, our culture, emergency responders (visits from police, firefighters, ambulance and rescue team), arts, 'fun together' – and the last week is a singing and drama course with Leik og Sprell.";
const hunabyggdSources = [
  "Lögð er áhersla á leiki, skemmtun og fræðslu.",
  "Boðið er upp á íþróttir, leiki, listir, fræðslu, sundpartý og ýmislegt fleira.",
  "Vikan 22. júní - 26. júní - Viðbragðsaðilarnir okkar",
  "Kynning á starfi lögreglunnar",
  "Vikan 13. júlí - 17. júlí - Leik og sprell",
  "Mæting alla daga á skólalóð Húnaskóla",
];

const klifid = (g: string, when: string): CourseDescription => ({
  page: KLIFID,
  key: `skapandi-${g}`,
  summary: "A play and arts workshop where children explore science, visual arts, drama, dance and music, with a daily theme.",
  details:
    "Klifið's ever-popular Creative Summer Fun is a play and arts workshop where children unleash their creativity through science, visual arts, drama, dance and music. " +
    "Each day has its own theme, and the group spends as much time outdoors as the weather allows. Games and team-building play a big role. " +
    `For ages ${g.replace("-", "–")}: ${when}, at Klifið, Skólabraut 5, Garðabær.`,
  sources: [
    "Klifið’s ever-popular summer course, Creative Summer Fun",
    "Creative Summer Fun is an exciting play and arts workshop where children get to unleash their creativity through science, visual arts, drama, dance, and music.",
    "Each day has its own theme, and we will try to spend as much time outdoors as the weather allows.",
    "Games and team-building activities will play a big role",
  ],
});

export const COURSE_DESCRIPTIONS_2026: CourseDescription[] = [
  // ------------------------------------------------------------------ Víkingur
  {
    page: VIKINGUR,
    key: "sumarnamskeid",
    summary: "A general summer sports camp where each day focuses on a different sport or theme, plus visits.",
    details:
      "Not a dedicated football or handball course: Víkingur's summer camp is a general camp built around sport and movement. " +
      "Each day has its own theme or sport, held at the club grounds in Víkin (Traðarland) and Virkið (Safamýri), with visits elsewhere. " +
      "Courses run one week at a time, full day only (8:45–15:15), for up to 60 children aged 7–10. Hot lunch is no longer included, so children bring a packed lunch.",
    sources: [
      "Athugið að ekki er um að ræða eiginlegt fótbolta eða handboltanámskeið.",
      "Fyrirkomulagið er þannig að á hverjum degi er ákveðið þema/íþrótt sem megináhersla er lögð á",
      "námskeiðin fara ýmist fram á félagssvæðum Víkings í Víkinni (Traðarlandi) og Virkinu (Safamýri) ásamt því að fara í heimsóknir.",
      "Hvert námskeið er vika í senn og er eingöngu hægt að skrá allan daginn, það er ekki heitur matur innifalinn eins og undanfarin ár og þurfa því iðkendur að mæta með nesti.",
    ],
  },

  // ------------------------------------------------------------------ Hafnarborg
  hafnarborg("6-9", "9 a.m.–12 p.m."),
  hafnarborg("10-12", "1–4 p.m."),

  // ------------------------------------------------------------------ Gerðarsafn
  {
    page: MENNING,
    key: "myndlist",
    summary: "A week of visual art at Gerðarsafn where children sculpt, draw, take photos, paint and try many materials.",
    details:
      "Children aged 6–9 get to know different kinds of visual art: they make sculptures, draw, take photographs, paint and work with all kinds of materials. " +
      "Alongside the art teaching there is a focus on outdoor games and team building. On the last day, Friday 10 July, parents are invited to see the week's work. " +
      "The course runs 9:00–13:00 for up to 20 children; bring weather-appropriate clothes, a snack and a packed lunch.",
    sources: [
      "Þau munu búa til skúlptúra, teikna, ljósmynda, mála og vinna í allskyns efni!",
      "Meðfram myndlistarkennslu verður lögð áhersla á útileiki og hópefli.",
      "Á síðasta degi námskeiðisins, föstudaginn 10. júlí verður foreldrum og forráðamönnum boðið að koma og sjá afrakstur vikunnar.",
      "Myndlistarnámskeið 6. – 10. júlí, 20 pláss",
    ],
  },
  {
    page: MENNING,
    key: "bokagerd",
    summary: "A book-making week where children make their own sketchbook from scratch, from paper-making to their own drawings.",
    details:
      "Children aged 6–9 learn to make their own drawing books from scratch. The course covers everything from paper-making to drawing, and by the end each child has a sketchbook filled with their own drawings. " +
      "Outdoor games and team building run alongside. On the last day, Friday 17 July, parents are invited to see the results. " +
      "The course runs 9:00–13:00 for up to 20 children; bring weather-appropriate clothes, a snack and a packed lunch.",
    sources: [
      "Í þessu námskeiði læra börn að gera sínar eigin teiknibækur frá grunni!",
      "Á námskeiðinu verður kennt allt frá pappírsgerð til teikningar og í lok námskeiðisins munu börnin eiga sína eigin skissubók með eigin teikningum.",
      "Bókagerð: 13. – 17. júli, 20 pláss",
    ],
  },

  // ------------------------------------------------------------------ Garðabær (municipal list)
  {
    page: GARDABAER,
    key: "svanir",
    summary: "A scouts' outdoor day camp on Álftanes with scouting, games in nature and team building.",
    details:
      "Skátafélagið Svanir runs outdoor courses for children aged 6–12 (born 2014–2020) in and around its scout hall at Bjarnastaðir on Álftanes. " +
      "The focus is on outdoor life, scouting, games in nature and team building, led by experienced scout leaders. " +
      "Courses run Monday to Friday, 09:00–15:00, in weekly sessions from mid-June to the end of July; August dates were to be announced later.",
    sources: [
      "Námskeiðin fara fram í og við skátaheimili Svana á Álftanesi á Bjarnastöðum, mánudaga til föstudaga kl. 09:00–15:00.",
      "Lögð er áhersla á útiveru, skátastarf, leiki í náttúrunni og hópefli undir leiðsögn reyndra skátaleiðtoga.",
      "Lokadagsetningar í ágúst verða kynntar síðar.",
    ],
  },
  {
    page: GARDABAER,
    key: "tafl",
    summary: "A fun afternoon chess course in Garðabær where children in grades 1–4 learn the basics of chess.",
    details:
      "Taflfélag Garðabæjar runs five-day afternoon chess courses (13:00–16:00) at Miðgarður in Garðabær for children in grades 1–4. " +
      "Children learn the fundamentals of chess, with games and plenty of fun along the way. " +
      "The courses are led by Lenka Ptácníková, a Woman Grandmaster and many-time Icelandic women's champion with extensive experience coaching children. " +
      "Two weeks are open to grades 1–4: 22–26 June and 29 June–3 July.",
    sources: [
      "Hvert námskeið stendur í 5 daga, hálfan daginn eftir hádegi frá kl. 13 til 16.",
      "Krakkarnir munu læra undirstöðuatriði í skáklistinni auk þess verður farið í leiki og margt skemmtilegt.",
      "Lenka er stórmeistari kvenna í skák, margfaldur íslandsmeistari kvenna og hefur mikla reynslu af skákþjálfun barna.",
    ],
  },
  {
    page: GARDABAER,
    key: "tafl-advanced",
    summary: "An afternoon chess week in Garðabær only for experienced young players in grades 3–7, not beginners.",
    details:
      "This week (6–10 July, 13:00–16:00) at Miðgarður in Garðabær is only for more experienced chess players in grades 3–7 – it is not for beginners. " +
      "Like Taflfélag Garðabæjar's other summer courses it runs for five afternoons, with chess, games and plenty of fun. " +
      "It is led by Lenka Ptácníková, a Woman Grandmaster and many-time Icelandic women's champion with extensive experience coaching children.",
    sources: [
      "Vika 28: 6.-10. júlí - frá kl. 13 til 16. (Aðeins fyrir lengra komna skákkrakka, þ.e. ekki byrjendur í 3-7 bekk)",
      "Krakkarnir munu læra undirstöðuatriði í skáklistinni auk þess verður farið í leiki og margt skemmtilegt.",
      "Lenka er stórmeistari kvenna í skák, margfaldur íslandsmeistari kvenna og hefur mikla reynslu af skákþjálfun barna.",
    ],
  },
  {
    page: GARDABAER,
    key: "honnunarsafn-heimurinn",
    summary: "An interior-design course at the design museum where children furnish a model house for an imaginary resident.",
    details:
      "How would you design a home for an astronaut who has three rabbits and loves baking? Each child gets a model of a house and designs its interior for an imaginary resident, with their personality and needs in mind. " +
      "Children try methods from interior architecture and furniture design, think with their hands and learn about scale and model-making. " +
      "At Hönnunarsafn Íslands, 23–26 June, 13:00–16:00, ages 9–12, led by Auður Ösp Gilsdóttir.",
    sources: [
      "Hvernig myndir þú hanna heimili fyrir geimfara sem á 3 kanínur og elskar að baka?!",
      "Þátttakendur fá afhent módel af húsi sem þau hanna inn í fyrir ímyndaðan íbúa með tilliti til persónuleika hans og þarfa.",
      "Nemendur fá að spreyta sig á aðferðum í innanhússarkitektúr og húsgagnahönnun.",
      "Verkefnið miðar að því að setja sig í spor hönnuðar, virkja sköpunarkraftinn, hugsa með höndunum, sjá möguleika, kynnast skala og módelgerð.",
    ],
  },
  {
    page: GARDABAER,
    key: "honnunarsafn-barbie",
    summary: "A four-day fashion design course where children design and make their own Barbie clothes from scratch.",
    details:
      "Want to try being a fashion designer for four days? At Hönnunarsafn Íslands, children aged 9–12 learn to design and make their own Barbie clothes from scratch, " +
      "experimenting with patterns, decorations and clever solutions that make every garment unique. No previous experience is needed – just courage and imagination. " +
      "Two courses: 30 June–3 July and 4–7 August, both 13:00–16:00, led by Guðrún Sigurjónsdóttir.",
    sources: [
      "Langar þig að prófa að vera fatahönnuður í fjóra daga?",
      "Á námskeiðinu læra krakkar að hanna og búa til sín eigin Barbie-föt frá grunni.",
      "Við prófum okkur áfram með snið, skraut og skemmtilegar lausnir sem gera hverja flík einstaka.",
      "Engin fyrri reynsla nauðsynleg – bara hugrekki og hugmyndaflug!",
    ],
  },
  dbb("6-9", "9:00–12:00"),
  dbb("10-13", "12:30–15:30"),
  {
    page: GARDABAER,
    key: "listasmidja",
    summary: "A two-week art workshop on Álftanes where schoolchildren learn drawing, painting and modelling through play.",
    details:
      "A summer art workshop for lively schoolchildren who enjoy making art mixed with play and movement. " +
      "Children get guidance on their projects and an introduction to the basics of drawing, painting and modelling, with the emphasis on the joy of creating. " +
      "It is based at Álftanesskóli and taught by Nada Borosak, the school's art teacher. It runs for two weeks (15–26 June), 9–12 or 13–16, and ends with an exhibition of the children's work.",
    sources: [
      "Sumarnámskeið Listasmiðja á Álftanesi er tilvalin fyrir hressa skólakrakka sem hafa gaman af listsköpun í bland við leik og hreyfingu.",
      "Nemendur fá leiðsögn við gerð verkefna og kynningu á helstu undirstöðuatriðum í teiknun, málun og mótun.",
      "Námskeiðið endar á myndlistarsýningu þar sem þátttakendur sýna afraksturinn.",
      "Kennari á námskeiðinu er Nada Borosak, myndmenntakennari í Álftanesskóla",
    ],
  },
  {
    page: GARDABAER,
    key: "leikogsprell",
    summary: "A singing and acting course where children sing, act and play, then put on a show for their families.",
    details:
      "Leik og Sprell is a touring singing and drama course for ages 6–13, where everyone gets the chance to sing, act and play. " +
      "Children learn the basics of singing technique and interpretation, with games that encourage creativity and expression. " +
      "From songs they choose, improvisation and play, the group creates a show for family. " +
      "Five days, three hours a day: Álftanes 15–20 June (13:00–16:00) and Urriðaholt 20–24 July (9:00–12:00).",
    sources: [
      "Leik og Sprell er söng- og leiklistarnámskeið sem ferðast vítt og breitt um landið og er opið fyrir börn og unglinga á aldrinum 6-13 ára.",
      "Allir fá tækifæri til að syngja, leika og sprella.",
      "Kenndur er grunnur í söngtækni og túlkun og farið í leiki sem ýtir undir sköpun og tjáningu.",
      "Út frá lögunum sem börnin hafa valið sér, spuna og leik búum við til sýningu sem er opin fyrir aðstandendur.",
    ],
  },
  {
    page: GARDABAER,
    key: "myndasogur",
    summary: "A four-morning comics workshop at Garðabær Library where children design characters and make their own comic book.",
    details:
      "Þórey Mjallhvít, creator and director of the animated series Ormhildarsaga, teaches comics and character design to children aged 8–12. " +
      "Day 1: ink blots and character design; day 2: a two-page comic about a day in the character's life; day 3: comic panels and frames; day 4: a painted cover, then the comic booklet is sewn together. " +
      "Children use pencils, ink, pens and watercolours. Library staff welcome them at 9 with crafts and games; the workshop starts at 10.",
    sources: [
      "Þórey Mjallhvít höfundur og leikstjóri teiknimyndseríunnar Ormhildarsaga",
      "Unnið með blekslettur og karakterar hannaðir.",
      "Tveggja blaðsíðu myndsaga um dag í lífi karaktersins sem hannaður var deginum áður.",
      "Unnið með ramma í myndasögum.",
      "kápa teiknuð og máluð. Að lokum er saumað saman myndasöguhefti.",
      "Á námskeiðinu verður unnið með blýanta, blek, penna og vatnsliti.",
      "Starfsfólk bókasafnsins tekur vel á móti börnunum kl. 9 og bjóða uppá föndur, spil og aðra afþreyingu þangað til að Þórey byrjar smiðjuna á slaginu 10.",
    ],
  },
  {
    page: GARDABAER,
    key: "vifill",
    summary: "A scouts' outdoor school in Garðabær with bike rides and swimming trips to pools around the capital area.",
    details:
      "Skátafélagið Vífill's outdoor school is based in Garðabær, with swimming trips to various pools around the capital area. " +
      "It is for children aged 7–12 (born 2013–2018) and runs 09:15–16:00. Bike rides are part of the programme, so children need access to a bicycle. " +
      "They should dress for the weather and bring food for the day. Families get an e-mail with the arrangements and the week's programme a week before the course starts.",
    sources: [
      "Starfssvæði Útilífsskóla Vífils er Garðabær, að auki verður farið í sundferðir í ýmsar sundlaugar á höfuðborgarsvæðinu.",
      "Námskeiðin eru frá kl. 09:15 til 16:00.",
      "Nauðsynlegt er að þátttakendur hafi aðgang að hjóli fyrir hjólaferðir þar sem hjólað er í dagskrá.",
      "Allir þátttakendur fá sendan upplýsingapóst um tilhögun námskeiðsins og dagskrár vikunnar viku fyrir upphaf námskeiðs.",
    ],
  },
  {
    page: GARDABAER,
    key: "soti",
    summary: "Riding courses for young children (pollanámskeið) and adventure courses at the Sóti horse club on Álftanes.",
    details:
      "Hestamannafélagið Sóti, the horse club on Álftanes, offers riding courses for young children (pollanámskeið) and adventure courses (ævintýranámskeið) for ages 5–10. " +
      "Courses run between 15 June and 14 August at the club's grounds on Álftanes. Registration is through an online form.",
    sources: [
      "Hestamannafélagið Sóti býður upp á pollanámskeið og ævintýranámskeið.",
      "Námskeiðin verða frá 15 júní til og með 14 ágúst. Námskeiðin eru fyrir 5-10 ára.",
      "Námskeiðin fara fram á svæði hestamannafélagsins Sóta á Álftanesi.",
    ],
    thin: "The municipal page gives only the two course types, ages, period and venue – no description of what children do.",
  },
  {
    page: GARDABAER,
    key: "stjarnan-karfa",
    summary: "A morning basketball school at Ásgarður for grades 1–4, for keen players and first-timers alike.",
    details:
      "Stjarnan's basketball department runs a summer basketball school at Ásgarður, weekday mornings 9–12, for children in grades 1–4 (born 2016–2019), led by strong coaches from the club. " +
      "It is a great extra for keen players and also a place to take first steps in the sport: the coaches make sure everyone gets tasks that suit them, and the joy of playing comes first. " +
      "Children bring a healthy packed snack.",
    sources: [
      "Námskeiðið verður í Ásgarði frá 9-12 á virkum dögum fyrir krakka í 1.-4.bekk (f.2016-2019).",
      "Öflugir þjálfarar úr körfuboltadeildinni sjá um námskeiðin.",
      "Körfuboltaskólinn er frábær viðbót fyrir áhugasama krakka en hefur líka verið frábær vettvangur fyrir krakka að taka sín fyrstu spor í íþróttinni",
      "þjálfararnir ganga úr skugga um að allir fái verkefni við hæfi en allsstaðar er þó leikgleðin í fyrirrúmi.",
    ],
  },
  {
    page: GARDABAER,
    key: "hestalif",
    summary: "A riding school course with daily horse riding, for both beginners and experienced young riders.",
    details:
      "Riding courses for everyone aged 5–16 at Dreyravellir 1 (the Sprettur horse club). Courses are small – only 10–12 pupils – and split into groups so everyone finds the right one, whether or not they are used to horses. " +
      "Children ride every day, on trail rides or in lessons in the indoor arena, and get a short lesson about the horse. " +
      "The school puts a lot into joy and having fun. Registration is by e-mail.",
    sources: [
      "Hestanámskeið fyrir alla.",
      "Eingöngu 10-12 nemendur á námskeiði og skipt upp í hópa þar sem allir finna hóp við hæfi hvort sem þau eru vön eða óvön hestum.",
      "Farið er daglega á hestbak í formi reiðtúra eða reiðkennslu inni í reiðhöll ásamt stuttri fræðslu um hestinn.",
      "Mikið lagt upp úr gleði og að hafa gaman!",
    ],
  },
  {
    page: GARDABAER,
    key: "vogur",
    summary: "A week of sea sports – kayaks, stand-up paddleboards and sailing boats – in groups of only five.",
    details:
      "Children try different sea sports such as kayaks, stand-up paddleboards and sailing boats. Most courses are for ages 10–15, with teen courses (13–18), girls-only courses and advanced dinghy sailing. " +
      "Groups have only five pupils, and friends can ask to be together. Everyone wears a life jacket provided on site; wetsuits can be rented. " +
      "Instructors hold sailing coaching qualifications. Week-long, 9–12 or 13–16, ending with a barbecue.",
    sources: [
      "Á námskeiðunum fá börn að kynnast ýmiskonar sjósporti s.s. kajökum, róðrarbrettum og seglbátum.",
      "Námskeiðin eru flest 10-15 ára en einnig verða í boði unglinganámskeið fyrir 13-18 ára svo og sér stelpunámskeið bæði fyrir 10-12 ára og 13-18 ára.",
      "Framhaldsnámskeið í siglingum á kænum verða einnig í boði.",
      "Eingunis 5 nemendur eru í hverjum hópi og er hægt að óska eftir því að vinir séu saman í hóp.",
      "Allir nemendur eru í björgunarvestum sem eru á staðnum.",
      "með þjálfaramenntun frá ÍSÍ, Siglingasambandi Íslands og World Sailing.",
      "Námskeiðin enda á grillveislu.",
    ],
  },
  {
    page: GARDABAER,
    key: "dyroglist",
    summary: "A small-group course combining caring for animals, optional horse riding and creative art activities.",
    details:
      "Children have fun, get close to animals and build creative thinking. They learn to handle the animals, clean their spaces, feed them and give them love and care, and those who want can ride a horse. " +
      "In art they work on creative thinking, personal expression and imagination. Only 10–15 children per course, in small groups of two or three. " +
      "Much of the time is outdoors, and each course ends on Friday with a barbecue.",
    sources: [
      "Aðalmarkmið námskeiðsins er að börnin skemmti sér, komist í snertingu við dýr og efli skapandi hugsun.",
      "Börnunum verður kennt að umgangast dýrin, þrífa hjá þeim, gefa þeim að borða, veita þeim ást og hlýju og þeir sem vilja, fá að fara á hestbak.",
      "Við munum vinna með skapandi hugsun, persónulega tjáningu og ímyndunaraflið í myndlistinni.",
      "Það verða einungis 10 til 15 börn á hverju námskeiði og þeim verður skipt upp í litla tveggja til þriggja manna hópa.",
      "Í lok námskeiðsins, sem er á föstudögum, grillum við og höfum gaman.",
    ],
  },

  // ------------------------------------------------------------------ Eiríksstaðir / Dalabyggð
  {
    page: DALIR,
    key: "vertu-vikingur",
    summary: "An outdoor adventure course with challenges, crafts and friendly competition around Búðardalur and at Eiríksstaðir.",
    details:
      "Run by Eiríksstaðir with Dalabyggð for children born 2014–2019, the course combines outdoor life, adventure, challenges, crafts and a little friendly competition. " +
      "Days alternate between the Búðardalur area and Eiríksstaðir, with transport offered from Búðardalur and, by arrangement, from the surrounding countryside. " +
      "Monday–Thursday 9:00–15:00, Friday 9:00–12:00; children bring their own food. Each week is booked separately and runs only with at least 10 children.",
    sources: [
      "Á námskeiðinu sameinast útivera, ævintýri, þrautir, handverk og léttur keppnisandi inn á milli.",
      "Námskeiðið fer fram bæði í kringum Búðardal og inni á Eiríksstöðum til skiptis.",
      "Boðið verður upp á frístundaakstur fyrir börn úr dreifbýli í kringum Búðardal í samráði við foreldra.",
      "Gert er ráð fyrir að þátttakendur sjái sér sjálf fyrir mat.",
      "Lágmarksskráning er 10 börn hverja viku, náist ekki lágmarksskráning fellur sú vika niður.",
    ],
  },

  // ------------------------------------------------------------------ Tennishöllin
  tennis("am", "Mornings 9:00–12:00, with a snack break around 10:20.", "námskeiðið sem er fyrir hádegi hefst kl 09:00 en það er nestispása um 10:20"),
  tennis("pm", "Afternoons 13:00–16:00, with a snack break around 14:20.", "Námskeiðið eftir hádegi hefst kl 13:00 en nestispása er kringum 14:20."),
  tennis("full", "Full day; hot lunch can be bought, and free supervision runs 7:45–17:15.", "Börnin geta þó mætt í gæslu kl. 7:45 og verið í gæslu í hádeginu og til kl. 17:15. Gæslan er án endurgjalds."),

  // ------------------------------------------------------------------ Grótta
  {
    page: GROTTA,
    key: "leikjanamskeid",
    summary: "Grótta's week-long games course (leikjanámskeið) for children born 2018–2019, full or half day.",
    details:
      "Grótta's games course runs in week-long sessions in June, July and August for children born 2018–2019. Families choose a full or half day, and extra supervision (gæsla) can be added. " +
      "A five-day week costs 14,250 kr. for a full day or 8,500 kr. for a half day. Grótta's page gives no further description of the programme.",
    sources: [
      "Aldur fyrir leikjanámskeið : Börn fædd 2018-2019",
      "Verð fyrir heila viku er 14.250 kr. fyrir heilan dag, 8.500 kr. fyrir hálfan dag og 2.350 kr. fyrir gæslu (miðað við 5 daga).",
    ],
    thin: GROTTA_THIN,
  },
  {
    page: GROTTA,
    key: "aevintyri",
    summary: "Grótta's week-long adventure course (ævintýranámskeið), with a choice of full or half day.",
    details:
      "Grótta's adventure course runs in week-long sessions in June, July and August. The published birth years read \"216–2017\", an apparent typo, so check the age with Grótta. " +
      "Families choose a full or half day, and extra supervision (gæsla) can be added. A five-day week costs 14,250 kr. full day or 8,500 kr. half day. Grótta's page gives no further description of the programme.",
    sources: ["Aldur fyrir ævintýra: Börn fædd 216-2017", "Verð fyrir heila viku er 14.250 kr. fyrir heilan dag, 8.500 kr. fyrir hálfan dag og 2.350 kr. fyrir gæslu (miðað við 5 daga)."],
    thin: GROTTA_THIN,
  },
  {
    page: GROTTA,
    key: "survivor",
    summary: "Grótta's Survivor course for children born 2013–2015, with an optional overnight camp-out in two weeks.",
    details:
      "Survivor is Grótta's course for older children, born 2013–2015, in week-long sessions from mid-June to early August. A five-day week costs 8,500 kr. " +
      "In the weeks of 22–26 June and 6–10 July an overnight camp-out can be added for 2,500 kr. Grótta's page gives no further description of the programme or the daily hours.",
    sources: ["Aldur fyrir survivor 2013-2015", "Útileiga kostar 2.500 kr. til viðbótar og er í boði fyrir námskeiðin 22.–26. júní og 6.–10. júlí."],
    thin: GROTTA_THIN,
  },
  {
    page: GROTTA,
    key: "handbolti",
    summary: "Grótta/KR's morning handball school for children born 2015–2020, in four weeks from late July.",
    details:
      "The Grótta/KR handball school runs 9:00–12:00 in four weeks between 27 July and 21 August, for children born 2015–2020. Supervision is offered 8:00–9:00 and again 12:00–13:00. " +
      "A five-day week costs 12,000 kr., or all four weeks 40,000 kr. Grótta's page gives no further description of the programme.",
    sources: [
      "Námskeiðið er frá kl. 9:00–12:00 og boðið er upp á gæslu frá kl. 8:00–9:00 og aftur frá kl. 12:00–13:00.",
      "Aldur fyrir handboltann: 2015-2020",
      "Einnig er hægt að skrá í öll námskeiðin fyrir 40.000 kr.",
    ],
    thin: GROTTA_THIN,
  },
  {
    page: GROTTA,
    key: "afreksskoli",
    summary: "Grótta/KR's afreksskóli, an excellence school listed with its handball courses, in four short late-summer weeks.",
    details:
      "Grótta/KR's afreksskóli (literally \"excellence school\") runs in four short weeks: 27–30 July, 4–6 August, 10–13 August and 17–20 August. " +
      "A week costs 9,500 kr. (8,000 kr. for 4–6 August), or all four 32,000 kr. Grótta's page gives no ages, hours or description, so check the details with the club.",
    sources: ["Afreksskóli Gróttu/KR", "Verð fyrir heila viku er 9.500 kr.", "Einnig er hægt að skrá í öll námskeiðin fyrir 32.000 kr."],
    thin: GROTTA_THIN,
  },
  {
    page: GROTTA,
    key: "sund",
    summary: "Grótta's two-week swimming course in June, taught in separate groups with short time slots.",
    details:
      "Grótta's swimming course runs over two weeks, 15–26 June, in separate groups with short time slots – for example 8:30–9:10 or 11:20–12:00. The course costs 15,000 kr. " +
      "Grótta's page does not give the ages for each group or describe the lessons, so check with the club which group suits your child.",
    sources: ["Hópur 1: 8:30–9:10", "Hópur 5: 11:20–12:00", "Verð fyrir námskeiðið er 15.000 kr."],
    thin: GROTTA_THIN,
  },
  {
    page: GROTTA,
    key: "fimleikar",
    summary: "A gymnastics and games school at Grótta: gymnastics in the morning, organised games and outdoor play after lunch.",
    details:
      "Grótta's gymnastics and games school is a varied summer course for children aged 6–10 (born 2016–2020). Mornings are gymnastics; afternoons are organised games and outdoor activities. " +
      "The programme runs 9:00–16:00, with supervision from 8:30, and families can choose a half or full day. Nine courses of two to five days run from June to late August, with limited places.",
    sources: [
      "Fjölbreytt námskeið – fyrir 6–10 ára börn, fædd 2016–2020",
      "Fimleikanámskeið eru fyrir hádegi og skipulagðir leikir og útivist eftir hádegi.",
      "Skipulögð dagskrá: frá 09:00 til 16:00",
      "Hægt er að velja hálfan eða heilan dag. Takmarkaður fjöldi barna er á námskeiðunum.",
    ],
  },
  {
    page: GROTTA,
    key: "fotbolti",
    summary: "Grótta's football school: seven five-day courses through June and July for children born 2016–2021.",
    details:
      "Grótta's football school runs seven courses this summer, each five days long, from mid-June to the end of July, for children born 2016–2021. Each course costs 12,900 kr. " +
      "Grótta's page gives no daily hours or description of the programme, so check the details with the club.",
    sources: [
      "Knattspyrnunámskeiðin verða 7 talsins í sumar og er hvert og eitt þeirra 5 dagar. Eru þau fyrir börn fædd 2016-2021",
      "Verð í knattspyrnuskólann fyrir hvert námskeið er 12.900",
    ],
    thin: GROTTA_THIN,
  },
  {
    page: GROTTA,
    key: "akademia",
    summary: "Grótta's football academy for older children, training three days a week in five summer weeks.",
    details:
      "Grótta's football academy runs five week-long courses between mid-June and late July, with training on Mondays, Tuesdays and Thursdays. " +
      "It is for older children – the published birth years read \"2012–215\", an apparent typo. Each course costs 7,900 kr. Grótta's page gives no training hours or further description.",
    sources: [
      "Knattspyrnu akademían: Námskeiðin verða fimm. Æfingar á mánudögum, þriðjudögum og fimmtudögum. Eru þau fyrir börn fædd 2012-215",
      "Verð í akademínua fyrir hvert námskeið er 7.900",
    ],
    thin: GROTTA_THIN,
  },

  // ------------------------------------------------------------------ GKG
  {
    page: GKG,
    key: "golfleikjanamskeid",
    summary: "A golf games camp at GKG that introduces children aged 6–11 to golf through games; clubs are lent.",
    details:
      "Children aged 6–11 are introduced to golf through golf games and movement, from putting to tee shots, plus games that build coordination, flexibility and balance. " +
      "Instructors are GKG's top young golfers (16–21), aiming for no more than eight children each. No clubs needed – equipment is lent. " +
      "Children bring a snack; the clubhouse gives shelter in bad weather. Courses end with a hot-dog party and prizes, and include access to the 6-hole practice course.",
    sources: [
      "Á námskeiðunum er lögð áhersla á að kynna íþróttina fyrir börnum í gegnum golftengda leiki og hreyfingu.",
      "Farið er í helstu þætti golfleiksins, allt frá púttum til upphafshögga",
      "fjölbreyttir leikir sem efla hreyfiþroska barnanna svo sem samhæfingu, liðleika og jafnvægi",
      "Leiðbeinendur eru úr hópi afrekskylfinga GKG á aldrinum 16 til 21 árs",
      "Ekki er nauðsynlegt að eiga golfkylfur til að taka þátt í námskeiðum hjá GKG því búnaður er til láns meðan á námskeiði stendur.",
      "Börnin hafa með sér nesti og ef veður er óhagstætt þá er hægt að leita skjóls í golfskálanum.",
      "Námskeiðum lýkur síðan með pylsuveislu og verðlaunaafhendingu.",
      "Innifalið í aukaaðild er aðgangur að 6 holu æfingavellinum fyrir barnið og fjölskyldumeðlimi",
    ],
  },

  // ------------------------------------------------------------------ Húnabyggð
  {
    page: HUNABYGGD,
    key: "sumarfjor-yngri",
    summary: "A six-week summer programme in Húnabyggð with sports, games, arts, themed weeks, visits and a swimming party.",
    details: `${hunabyggdCommon} The younger group (born 2018–2019) meets weekday mornings 9–12 at Húnaskóli; lunch and care 12–13 are included in the first four weeks.`,
    sources: [...hunabyggdSources, "Hjá yngri hóp er matur og gæsla innifalið í verði frá kl. 12-13, matur fyrstu 4 vikurnar."],
  },
  {
    page: HUNABYGGD,
    key: "sumarfjor-eldri",
    summary: "A six-week summer programme in Húnabyggð with sports, games, arts, themed weeks, visits and a swimming party.",
    details: `${hunabyggdCommon} The older group (born 2014–2017) meets weekday afternoons 13–16 at Húnaskóli and paints a mural in Vatnahverfi.`,
    sources: [...hunabyggdSources, "Börn fædd 2014-2017 kl. 13-16 alla virka daga.", "eldri hópur: Veggjalist í Vatnahverfi"],
  },

  // ------------------------------------------------------------------ Klifið
  klifid("6-9", "15–19 June and 29 June–3 July, afternoons"),
  klifid("5-8", "6–10 July (morning) and 13–17 July (afternoon)"),
  klifid("8-11", "6–10 July (afternoon) and 13–17 July (morning)"),

  // ------------------------------------------------------------------ Kópavogur
  {
    page: KOPAVOGUR,
    key: "sumarfristund-hordu",
    summary: "A summer programme at Hörðuvallaskóli for children born 2016–2019, with outdoor play, games, trips and adventures.",
    details:
      "Frístund Hörðuheima runs a summer programme at Hörðuvallaskóli for children born 2016–2019. It focuses on safety and a familiar setting, mixed with learning, play and joy, " +
      "and the varied programme aims to offer something for everyone. Days are built on outdoor time, physical activity, games, trips and adventures near and further afield. " +
      "Open 9:00–16:00, with paid extra care 8:00–9:00 and 16:00–17:00; 13,000 kr. a week.",
    sources: [
      "Í sumarfrístund er lögð áhersla á öryggi og kunnuglegt umhverfi í bland við lærdóm, leik og gleði.",
      "Mikill metnaður er settur í að hafa dagskrána fjölbreytta og skemmtilega þannig að öll geti fundið viðfangsefni við hæfi.",
      "Sumarfrístund byggist á útivist, hreyfingu, leikjum, ferðum og ýmsum ævintýrum í nær- og fjærumhverfi.",
    ],
  },
];
