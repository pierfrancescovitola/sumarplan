# Sumarplan — Requirements

AI-powered summer planning platform for Icelandic families.

| | |
|---|---|
| Status | Draft v2 (replaces v1 course-directory scope) |
| Last updated | 2026-11-24 |
| Context | University assignment (GenAI, Columbia MSE) with a realistic path to a commercial launch in Iceland |

Requirement IDs (e.g. `ING-3`) are referenced from code comments and tests so each requirement can be traced to its implementation.

---

## 1. Product positioning

`POS-1` The product is **not** a course directory. It is a summer planning platform that:

- automatically discovers Icelandic summer courses,
- keeps their information accurate and up to date, and
- generates personalised, optimised summer schedules for each child.

`POS-2` Primary users: parents of children aged roughly 6–16 living in Iceland. Secondary users: platform administrators who monitor data quality.

---

## 2. Language and localisation

`LOC-1` The UI is written entirely in **English** for the initial (assignment) release.

`LOC-2` Content is Icelandic: Icelandic locations, prices in **ISK**, Icelandic course providers and real Icelandic course information.

`LOC-3` Original course and provider names are kept as published (e.g. "Sumarnámskeið KR", "Siglinganámskeið"). They are never translated in stored data. A translated display name may be added as a separate field.

`LOC-4` All UI strings live in a message catalogue (`messages/en.json`) so an Icelandic locale (`is`) can be added later without code changes. Dates, times and currency are formatted through locale-aware helpers. The timezone is always `Atlantic/Reykjavik`.

---

## 3. System modules

The codebase is split into eight modules with clear boundaries:

| # | Module | Responsibility |
|---|---|---|
| 1 | Frontend / UX | Parent-facing planner, calendar, course pages, notifications |
| 2 | Course database | Relational schema for providers, courses, sessions, evidence, versions |
| 3 | Ingestion & source monitoring | Source adapters, fetching, change detection, caching, rate limits |
| 4 | AI extraction & preference interpretation | LLM-based field extraction with evidence; natural-language → preferences |
| 5 | Validation | Schema validation, consistency checks, duplicate detection, conflict flagging |
| 6 | Schedule optimisation | Deterministic constraint solver producing multiple plans |
| 7 | Background jobs | Configurable recurring and on-demand jobs, independent of web traffic |
| 8 | Administration & monitoring | Admin dashboard, review queue, job/run logs |

---

## 4. Data sources and ingestion

### 4.1 Sources to investigate (in this order)

| Source | What to check |
|---|---|
| https://fristund.is | Public listing structure; whether an API or feed exists |
| https://abler.io | Public API or partner/organiser integration; embeddable registration pages |
| Vala (sumar.vala.is) and Hvirfill (hvirfill.reykjavik.is) | Public course pages; partner APIs |
| https://reykjavik.is/en/summer-programs | Municipal summer programme pages and PDFs |
| Other municipalities (Kópavogur, Hafnarfjörður, Garðabær, Mosfellsbær, Akureyri, Reykjanesbær …) | Summer programme pages and PDFs |
| Independent sports clubs and course providers | Club websites, Abler/Sportabler pages |

`ING-1` Official APIs and authorised data integrations are investigated **before** scraping. An API is never assumed to exist; each source's access method is recorded together with how it was verified (`sources.access_method`, `sources.access_notes`).

`ING-2` robots.txt and terms of use are respected. Automated browsing is used only where permitted.

`ING-3` Collection combines: structured parsing (JSON-LD, embedded JSON, HTML tables), traditional HTML scraping, headless browsing where required and permitted, search-based discovery, and AI-powered extraction.

`ING-4` AI extraction handles Icelandic text, HTML pages, tables, PDFs and varied site structures.

`ING-5` The ingestion pipeline is reusable: each source is a **source adapter** implementing a common interface (`discover`, `fetch`, `extract`, `checkAvailability`). Adding a source means writing an adapter, not changing the pipeline.

### 4.2 Fields extracted per course

| Field | Notes |
|---|---|
| Course name | Original language |
| Provider | Linked to a provider record |
| Description | Original language |
| Activity category | Normalised taxonomy (sports, arts, music, nature, science/tech, swimming, sailing, riding, general day camp, …) |
| Location | Venue name, address, municipality, coordinates where available |
| Eligibility | Age range, **and/or** birth-year range, **and/or** school-grade range, kept as published |
| Session dates | Each session stored separately |
| Daily start and end times | Per session |
| Price | ISK; with sibling discounts and notes kept as text |
| Registration opening date | |
| Registration deadline | |
| Registration status | See §7 |
| Remaining capacity | **Only** if explicitly published |
| Direct registration URL | |
| Source URL | Where the information came from |
| Last successful verification | Timestamp |

`ING-6` Every course **session** (e.g. week 1, week 2) is its own record with its own dates, times, price, capacity and status. The same course can run in many weeks with different availability.

---

## 5. Automated updates

### 5.1 Default schedule (all configurable)

| Job | Default frequency |
|---|---|
| Refresh known course information | Daily at 02:00 Iceland time |
| Check registration availability for active sessions | Every 4 hours, where supported |
| Intensive availability checks around registration opening | Every 15 min from 1 h before to 6 h after opening, where permitted |
| Discover new providers and activities | Weekly |
| Verify a single course on demand | When a parent is about to register |

`JOB-1` Frequencies are set in configuration (database table `job_schedules`, seeded from environment variables) and can be changed without code changes.

`JOB-2` Jobs run independently of web traffic: a separate worker process (`npm run worker`) or an external cron calling authenticated job endpoints (e.g. Vercel Cron). Running a web page never triggers a refresh.

`JOB-3` Change detection: the normalised content hash of each fetched page is stored. If the hash is unchanged, AI extraction is skipped.

`JOB-4` Structured extraction is preferred whenever available. Generative AI is used only for unstructured content.

`JOB-5` Every fetch goes through an HTTP layer with response caching (ETag / Last-Modified), per-domain rate limiting, retries with exponential backoff, timeouts and a descriptive User-Agent.

`JOB-6` Every job run and source fetch is logged with its status, duration, error message and item counts.

`JOB-7` The UI never claims a job, live check or integration is working unless it has actually run successfully. The admin dashboard shows the real last-run time and result of each job.

---

## 6. Accuracy and validation

`ACC-1` Every extracted factual field has supporting **evidence**: source URL, fetch timestamp and the exact text snippet it was derived from (`field_evidence`).

`ACC-2` Missing information is never invented. Unknown fields remain `null` and are shown as "Not published".

`ACC-3` All extracted records are validated against a predefined schema (Zod) before they are stored.

`ACC-4` Duplicates are detected using provider + normalised name + overlapping dates + location, and merged or flagged.

`ACC-5` Logical consistency checks:
- end date ≥ start date, end time > start time;
- prices are non-negative and plausible (ISK 0–500,000 per session);
- age ranges are plausible (0–20) and min ≤ max; birth years are consistent with ages for the season;
- registration opens ≤ deadline ≤ session start;
- the session falls in the expected season.

`ACC-6` Where several authoritative sources cover the same course, they are compared and disagreements become conflicts.

`ACC-7` Every change to a course or session creates a version record (previous values, new values, source, timestamp).

`ACC-8` Conflicting or low-confidence information goes into an **admin review queue**.

`ACC-9` If a source becomes unavailable, the last known data is kept but marked **stale** (with the age of the data shown to parents).

`ACC-10` The admin dashboard shows: failed updates, outdated listings, conflicts, extraction errors, the open review queue and parent reports.

`ACC-11` Parents can report incorrect information on any course. Reports go to the review queue.

`ACC-12` Every listing has a **data status**:
- `verified` — current season, verified from an official source within the freshness window;
- `unverified` — extracted but not yet confirmed, or verification is stale;
- `historical` — from a previous season;
- `demo` — demonstration data, clearly labelled everywhere it appears.

`ACC-13` Historical courses are never shown as confirmed upcoming courses and are never scheduled.

---

## 7. Registration availability

`AV-1` Supported statuses:

| Status | Meaning |
|---|---|
| `not_yet_open` | Registration opens on a future date |
| `open` | Registration is open |
| `limited` | Few spots left — **only** when the source says so explicitly |
| `waitlist` | Full, but a waitlist is available |
| `sold_out` | Full, no waitlist |
| `closed` | Registration closed |
| `cancelled` | Session cancelled |
| `unknown` | Availability unknown (default) |

`AV-2` Availability is never inferred from a course merely appearing on a website. The default is `unknown`.

`AV-3` Newly generated schedules exclude `sold_out`, `closed` and `cancelled` sessions. `waitlist` sessions are offered only as optional alternatives, never placed. `unknown` sessions may appear only with a visible warning (or, if the parent prefers, only as optional alternatives).

`AV-4` If a session a parent has registered for (or planned) changes or is cancelled, the parent is notified. It is **not** removed from their schedule automatically.

---

## 8. External registration

`REG-1` Every course shows a prominent **Register** button linking to the official registration page.

`REG-2` If no course-specific link exists, the button links to the closest verified official registration page and says so (e.g. "Provider's registration page — find this course there").

`REG-3` The MVP does not process payments or register children directly.

`REG-4` Clicking a registration link does **not** change any status. After returning, the parent is asked whether they completed registration.

`REG-5` Personal statuses per child per session: `interested`, `planned`, `registered`, `waitlisted`, `not_interested`.

`REG-6` A `registered` session is **locked** in the child's calendar. Regenerating a schedule never moves or removes locked items unless the parent explicitly unlocks them.

---

## 9. Manual calendar entries

`CAL-1` Parents can block any date or period, e.g. family vacation, travel abroad, visiting grandparents, personal commitments, childcare already arranged, "no activities wanted".

`CAL-2` Blocks can be full-day or partial-day (with start and end time).

`CAL-3` Parents can add their own courses that aren't in the database. These are private to the family.

`CAL-4` Blocked periods and registered sessions (including manual courses) are **hard constraints** for the optimiser.

---

## 10. AI-powered personalised planning

`PLAN-1` Structured preferences: interests (checkboxes), age, home area, summer holiday dates, preferred daily childcare hours, budget, max travel time, preferred intensity and variety.

`PLAN-2` Optional free-text input ("She loves horses and drawing, we're away 10–24 July, we need care until 16:00 …").

`PLAN-3` AI converts the free text into structured preferences. The parent reviews and corrects them before they are used. Without an AI key, a rule-based fallback parser is used and labelled as such.

`PLAN-4` Schedules are generated by a **deterministic** constraint-based optimiser (no LLM in the loop) using: age/eligibility, interests, location, holiday dates, childcare hours, budget, availability, locked activities, blocked dates, travel time and variety.

`PLAN-5` Several plans are generated: **Balanced**, **Budget-friendly**, **Sports-focused**, **Creative**, **Maximum childcare coverage**, **Minimum travel**.

`PLAN-6` Hard rules: no overlapping activities; nothing during blocked periods; only age-eligible sessions; no `sold_out`/`closed`/`cancelled`/`historical` sessions; total cost ≤ budget.

`PLAN-7` If the summer can't be fully covered, the uncovered gaps are shown explicitly. Activities are never invented to fill them.

`PLAN-8` Parents can regenerate only the uncovered parts of their calendar while keeping existing commitments.

---

## 11. Notifications

`NOT-1` The architecture supports:
- registration opening reminders;
- "spot available" alerts for waitlisted or sold-out sessions (only where reliably detectable);
- cancellation and schedule-change alerts;
- new courses matching a child's preferences;
- reminders about uncovered summer weeks.

`NOT-2` The MVP delivers in-app notifications only. Delivery channels (email, push, SMS) plug in behind a `NotificationChannel` interface.

---

## 12. Privacy and future social features

`PRIV-1` Minimal data is collected about children: a nickname or initial, birth year (or age), school grade (optional), interests, and general area (postcode or neighbourhood). No full names, kennitala or exact home addresses.

`PRIV-2` No public child profiles or publicly accessible schedules.

`SOC-1` The data model is designed so that private friend groups, opt-in plan sharing and "which courses are my child's friends attending" can be added later (`friend_groups`, `group_members`, `plan_shares` reserved in the schema; not exposed in the MVP UI).

---

## 13. Technical requirements

`TECH-1` Next.js (App Router), TypeScript, Tailwind CSS, PostgreSQL (via Drizzle ORM).

`TECH-2` API keys are used only on the server and are never exposed in client bundles (no `NEXT_PUBLIC_` secrets).

`TECH-3` Deliverables: database schema and migrations, `.env.example`, a README with instructions for configuring AI services and background jobs.

`TECH-4` Development order: a working MVP with a small number of reliable Icelandic source integrations first, then broader coverage.

`TECH-5` If live integrations can't be established during development, the infrastructure is still built and all demonstration data is clearly labelled as `demo`.

---

## 14. Testing

Automated tests must cover at least:

| Area | Cases |
|---|---|
| Scheduling conflicts | Overlapping sessions never both chosen; partial-day overlaps |
| Age eligibility | Age, birth-year and grade rules; boundary years |
| Sold-out / cancelled | Excluded from new plans; unknown shown with warning |
| Missing information | Null fields stay null; no defaults invented |
| Failed source refresh | Data kept, marked stale, error logged |
| Registered courses | Locked; preserved on regeneration |
| Manually blocked dates | Full-day and partial-day blocks respected |
| Validation | Inconsistent dates/times/prices/ages rejected or flagged |
| Change detection | Unchanged hash skips extraction |

---

## 15. Out of scope for the MVP

- Payments and direct registration
- Email/push/SMS notifications
- Social features (schema only)
- Icelandic UI translation (structure only)
- Multi-guardian household accounts (single parent account per household in the MVP)

---

## 16. Acceptance criteria for the assignment demo

1. A parent can create a child profile, set preferences (structured and free text), block a vacation and generate at least three distinct plans.
2. Every course card shows its data status (verified / unverified / historical / demo), availability, last verification time and a Register button.
3. Marking a session as registered locks it; regenerating keeps it.
4. Gaps are visible when the summer can't be fully covered.
5. The admin dashboard shows real job runs, source health, the review queue and parent reports.
6. At least one real source adapter is implemented and documented. Any source that couldn't be reached is labelled as such, not faked.
7. The test suite passes.

---

## Appendix A – Source investigation results (2026-11-24)

| Source | Finding | Decision |
|---|---|---|
| reykjavik.is/sumarnamskeid (and /en/summer-programs) | Server-rendered HTML, one section per programme, with ages and registration links. robots.txt allows it. No API. No dates, birth years or availability published. | **Integrated** (structured HTML adapter). |
| reykjavik.is fee table (gjaldskrar/fristundaheimili-felagsmidstodvar) | HTML tables: "Gjaldskrá sumarstarfs 2026", weekly price 16.173 kr. for 08:30–16:30. | **Integrated** (prices + hours, season 2026 → historical). |
| fristund.is | Shared site of Reykjavík, Kópavogur, Hafnarfjörður, Mosfellsbær and Garðabær. Shows Abler, Vala and Hvirfill data. Listings load client-side from an undocumented internal API. Contact: fristundakort@reykjavik.is. | **Not integrated.** Request a data agreement. |
| abler.io | No public or partner API found (/developers 404, api.abler.io does not resolve). robots.txt allows /shop/ and publishes a sitemap of ~400 club sitemaps. Shop pages are client-rendered. | **Discovery only** (sitemap). Details need a headless browser (permitted, not enabled) or an authorised feed. |
| sumar.vala.is | AngularJS app with hash routes. Course list needs JS/login. No API docs. | **Not integrated.** Needs an agreement. |
| Hvirfill | hvirfill.is does not resolve. fristund.is names hvirfill.reykjavik.is. | **Not integrated**, not yet investigated. |
| Linked provider pages (nautholsvik.is/siglunes, borgarbokasafn.is, mu.is) | Unstructured HTML. | **AI extraction** (needs an API key). |

Implication for the demo: as of November 2026, summer 2027 courses are not yet published. Real data is therefore historical (2026) or unverified, and the planner is demonstrated with fictional, clearly labelled demo data.

## Appendix B – Data, AI and demonstration update (2026-11-24)

**Historical demonstration.** Because summer 2027 courses are not yet published, summer 2026 is offered as a historical demonstration using real course data:
- The data was manually curated from 11 public pages: Víkingur, Hafnarborg, Gerðarsafn, Garðabær's provider list (scouts, chess, design museum, dance, art, theatre, library, and others), Eiríksstaðir/Dalabyggð, Tennishöllin, Grótta, GKG, Húnabyggð (PDF), Klifið and Kópavogur.
- Result: 127 sessions, 41 courses, 23 providers, of which 78 sessions have both dates and hours.
- Every value is stored with a verbatim quote, verified against an archived snapshot (`data/snapshots/`).
- Ambiguous or unstated values are left empty with a curator note. No data was invented to reach the targets.

**Season modes (§5).** A site-wide switch selects summer 2026 (historical, real data, simulated registration, links labelled "not bookable") or summer 2027 (current information only). Each child's planner belongs to one season, and the server enforces it.

**Browser automation (§2).** Playwright renders JavaScript-only pages after a robots.txt check, with no login and no evasion. Tested on Abler: rendering works, but abler.io responded HTTP 429 after a few page loads, so the Abler shop source is disabled by default. The crawler now pauses any host for 30 minutes after a 429, and uses per-host delays.

**AI component (§3, §6).**
- Built:
  - extraction with per-field quotes
  - PDF text extraction
  - storage of raw AI output, validation results, tokens and estimated cost
  - an evaluation harness against the curated ground truth, including 3 labelled synthetic variants (sold out, changed price, missing price)
  - the `/admin/ai` demonstration view
- Not yet run: the evaluation and live AI extraction need `ANTHROPIC_API_KEY`, which was not available. No accuracy figures have been produced or claimed.

**Monitoring (§4).** The same scheduled jobs remain in place:
- **Daily:** re-checks curated pages and flags any page that changed for review.
- **Every 4 h:** checks availability from public Abler product pages for upcoming sessions. None exist yet, so the job reports `skipped`.
- **Weekly:** discovers new providers.
- **On demand:** the course-page check compares the record with the live page.
