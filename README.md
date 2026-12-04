# Sumarplan

AI-powered summer planning for Icelandic families. Sumarplan discovers children's summer courses from Icelandic providers, keeps the information checked against the source, and generates personalised, conflict-free summer plans.

> University prototype (GenAI, Columbia MSE). The UI is in English; content (course names, providers, prices in ISK, locations) is Icelandic. See [REQUIREMENTS.md](REQUIREMENTS.md) for the full specification.

## What works today, and what doesn't (tested 2026-11-24)

| Area | Status |
|---|---|
| **Summer 2026 historical demonstration** | **Working.** 127 real sessions, 41 courses, 23 providers. Curated from 11 public pages: clubs, museums, municipalities and one PDF. Every fact is stored with its verbatim quote and verified against an archived snapshot. A live re-check on 2026-11-24 found 100% of quotes still on the live pages. 78 sessions have both dates and hours, so they can be scheduled. |
| Reykjavíkurborg (reykjavik.is) | **Live integration** (structured HTML): programme list and fee table. |
| Browser automation (Playwright) | **Working and tested.** Renders JavaScript-only pages such as Abler shops and product pages, after checking robots.txt. |
| Abler | **No public API.** Rendering works, but abler.io returned **HTTP 429** after a few page loads, even at one request per 15 s. The browser-rendered "club shops" source is therefore **disabled by default**. Sitemap discovery and availability checks stay in place and pause automatically after any 429. Abler's terms of service have not been reviewed; a data agreement is the right route. |
| AI extraction, AI preference interpretation, AI discovery | **Built, but not yet run: no `ANTHROPIC_API_KEY` was available.** Pages needing AI are fetched and change-tracked, and logged as *skipped*. |
| AI accuracy evaluation | **Harness built and unit-tested** (scoring verified without API calls). **No accuracy numbers exist yet.** Run `npm run eval:ai` once the key is set. |
| Live availability | Only from public Abler product pages, for upcoming-season sessions. None exist yet, so the job honestly reports `skipped` and availability shows "unknown". |
| Frístund.is, Vala, Hvirfill | **Not integrated** (no public API; needs a data agreement). |
| Summer 2027 | Providers publish in April–May, so listings are sparse. Only current information is shown, and the fictional demo courses were removed (`npm run db:seed -- --fictional` restores them). |

Nothing in the UI claims a job, integration or availability check works when it hasn't run. The admin dashboard and **/admin/ai** show actual runs.

## The parent experience (redesigned 2026-11-30)

| Page | What parents do there |
|---|---|
| `/` Home | "Your children's summer, sorted." Start planning, search by interest, age and area, or browse by interest. |
| `/plan` | A three-step wizard: children (name and birth year), interests (six tiles), then your summer (area, travel, dates, hours, weeks needed, trips, optional budget). It builds a plan for every child. |
| `/summer` | The family calendar: everyone or one child at a time. Confirmed activities are solid with a lock, suggestions are dashed, trips are hatched, and open time shows "Find activities". Clicking any item opens a panel to register, mark as registered, replace, remove, or add to Google Calendar. It also has "Fill open weeks", "Add trip", **Export (.ics)** and "Compare plans". |
| `/summer/options` | Six plan styles compared side by side. Confirmed registrations are kept in every plan. |
| `/courses`, `/courses/[id]` | Activity cards and detail pages show ages, dates, hours, place, price and registration status: open, opening soon, sold out, closed, unknown, or archived in the demo. Each page has a register button, one-click "I registered", and similar activities. The source evidence is collapsed under "About this information". |
| `/saved` | Saved (♡) activities, as cards or a comparison table. |
| `/notifications`, `/notifications/settings` | In-app alerts and alert settings. Email and "new activities" are shown as **coming soon**; "places become available" works only where providers publish availability. |
| `/friends` | A design preview of Friends & Groups: not functional, and no data is collected. |

All parent-facing text is English. Icelandic descriptions, session labels and price notes are shown through hand translations of the stored text (`src/i18n/sourceText.ts`). Course, provider and place names stay Icelandic. The original Icelandic text stays in the database and appears under "Original information". Anything that can't be translated is shown as published, with an "In Icelandic" label.

### Refinements for user testing (2026-11-30)

- **Calendar:**
  - Open time is neutral (dashed grey, "Find activities"). A "part of the day still open" hint appears only when at least 2 hours a day are uncovered.
  - Milestones for the last day of school and the first day back.
  - Named public holidays.
  - Distinct styles for trips, other plans and arranged childcare.
  - A "Confirmed only" view.
  - Conflicts between confirmed activities are flagged, never removed.
  - Phones get a week-by-week agenda instead of a shrunken grid.
- **Costs:** Confirmed cost (registered) and Estimated total (registered + suggested). An asterisk and "+ N without a published price" show that a total is incomplete, because unknown prices are never counted as zero.
- **Child profiles:** tap the child's name to edit name, birth year, interests, area, driving distance, school dates, hours and budget, optionally refreshing suggestions. Confirmed activities and trips are kept.
- **School dates:** Reykjavík's published dates are verified and sourced: last day of school 10 June 2026 (a few schools differ), first day back 24 August 2026, and last day 10 June 2027 (`src/lib/domain/schoolCalendars.ts`). Other municipalities have no preset; parents enter their own dates.
- **Registration sync:**
  - Confirming a session adds it to the right child's calendar, even if it wasn't planned.
  - It removes clashing *suggestions* only.
  - Undo returns it to a suggestion.
  - A session without published hours is registered but explained as "can't be shown yet".
- **Recommendations:**
  - The same course appears at most twice per plan (three times in "Maximum coverage"), and each repeat scores lower.
  - Interests weigh more in the Balanced plan.
  - "Compare plans" always builds fresh plans from the current calendar and merges identical ones.
  - Measure with `npm run plans:quality`.
- **Data quality:** `npm run data:quality` writes `reports/data-quality-<date>.md` (also at `/admin/data`). It covers missing data, inconsistencies, unschedulable sessions, the monitoring schedule and candidate providers.
- **Photos:** courses support an optional photo (`image_url` + credit + licence), shown only when a reuse licence is recorded. No photos are loaded yet, because no provider's reuse permission has been verified; the category illustrations remain.
- **Prices:** always formatted as `21.900 kr.`, independent of the browser's locale.

## Summer 2026 demonstration vs summer 2027

The switch under the header changes the whole site:

- **Summer 2026 (demo, real data):**
  - plan last summer with archived real courses
  - links are labelled *"Original 2026 registration page – not bookable"*
  - registration is *simulated*, but it still locks the course in the calendar
  - "Fill the gaps" keeps locked courses
- **Summer 2027 (upcoming):** only current information. Historical listings appear only behind an explicit "include historical" checkbox, and are never bookable or schedulable.

Each child's planner belongs to one summer, and the server rejects saving a course from the other season.

## Data collection architecture (hybrid)

| Method | Where | Used for |
|---|---|---|
| Official API / authorised feed | – | None available yet (checked for Abler, Vala, Frístund) |
| Structured HTML / JSON-LD | `adapters/reykjavik.ts`, `providerPages.ts` (JSON-LD) | Sites with stable markup |
| Headless browser | `ingestion/browser.ts` (`render: true` on any provider-pages source) | JavaScript-rendered pages, where robots.txt permits; never logs in or bypasses protections |
| AI extraction | `ai/extract.ts` | Unstructured text, tables, PDFs and announcements. Every value must quote the source; unquoted or unfound values are dropped |
| Manual curation | `data/curated/summer-2026.ts` | The historical dataset and the evaluation ground truth. Quotes are verified exactly like AI output |
| AI-assisted discovery | `ai/discover.ts` + Abler sitemap | Candidate providers go to the admin review queue |

Adding a provider usually needs no code: add its URL to a provider-pages source's `config.urls` (with `render: true` if it needs a browser).

**Etiquette:**
- respects robots.txt
- identifies itself with its own User-Agent
- per-host delay (`CRAWLER_HOST_DELAYS`; abler.io is set to 15 s)
- pauses a host for 30 minutes after HTTP 429
- uses conditional requests and content hashing, so unchanged pages never reach the AI

## AI evaluation

```bash
npm run eval:ai          # requires ANTHROPIC_API_KEY; ~14 extraction calls
```

The AI extracts the 11 archived pages, plus 3 clearly labelled synthetic variants: an explicit sold-out notice, a price change, and a removed price. Every field is compared with the curated ground truth.

The real pages cover:
- missing information
- ambiguous ages (typos like "216-2017")
- many sessions per page
- Icelandic dates
- different prices by days and by half or full day
- per-session registration links
- conflicting information inside one PDF

The report (`reports/ai-eval-<date>.md`) and the admin page `/admin/ai` show measured precision and recall per field, wrong, missed and extra values, validator drops, tokens and cost. Results are never estimated.

## Run it locally (no API key, no database server, no paid services)

You need [Node.js](https://nodejs.org) 20.9 or newer and npm. Everything else is included: the database is an embedded Postgres (PGlite) stored in `.data/`, and the summer 2026 demo data is in the repository (`data/curated/` plus the archived source pages in `data/snapshots/`).

```bash
git clone https://github.com/birnarunkarls/sumarplan.git
cd sumarplan
npm install
npm run db:seed        # creates .data/pglite and loads the real summer 2026 courses (offline, no network)
npm run dev            # http://localhost:3000
```

Then open http://localhost:3000, choose **2026 demo** in the season switch at the top right, and press **Plan your summer**.

- **No `.env` file is needed.** The defaults work. To change settings, copy `.env.example` to `.env`; never commit `.env`.
- **Without `ANTHROPIC_API_KEY`:**
  - AI extraction is skipped and reported as skipped.
  - "Describe the summer in your own words" uses simple keyword matching.
  - Everything else (planning, calendar, registration flow, export, alerts) works fully.
- **Background jobs:** add `RUN_JOBS_IN_PROCESS=true` before `npm run dev` to run them inside the server. Refreshing live sources contacts public provider websites (respecting robots.txt). It's optional for the demo.
- **One process at a time:** PGlite allows a single process, so stop `npm run dev` before running `npm run db:seed`, `npm run job …` or the report scripts.
- **Admin pages:** `/admin` is open on a development server. Set `ADMIN_PASSWORD` for any other use.
- **Starting over:** delete `.data/` and run `npm run db:seed` again.

## Quick start (local demo, no database server needed)

```bash
npm install
cp .env.example .env            # optional: add ANTHROPIC_API_KEY, ADMIN_PASSWORD
npm run db:seed                 # source registry + the curated summer 2026 dataset (offline, from snapshots)
npm run job -- refresh_known    # pull live data from reykjavik.is (optional)
RUN_JOBS_IN_PROCESS=true npm run dev
```

Open http://localhost:3000. Then:

0. Switch to **Summer 2026 (demo, real data)** under the header.
1. **My planner** → add a child (nickname, birth year, area).
2. **Preferences**: set interests, holiday dates, care hours and budget, or describe the summer in words and press *Interpret*.
3. **Blocked time**: add a trip abroad or a week with grandparents.
4. **Plans**: generate six plans, compare them, and apply one.
5. On a **course page**: *Register ↗* opens the provider's page. Confirm afterwards to lock the dates.
6. **Admin** (`/admin`): job schedules, *Run now*, source health, review queue. **/admin/ai** shows each processed page:
   - the original source text, with evidence highlighted
   - the structured output
   - the validation results
   - the detected changes
   - tokens and cost

Without `DATABASE_URL` the app uses **PGlite**, a real Postgres compiled to WebAssembly and stored in `.data/pglite`. PGlite allows only one process at a time. So in this mode the scheduler runs inside the web server (`RUN_JOBS_IN_PROCESS=true`), and you should stop `npm run dev` before running `npm run job` or `npm run db:seed`.

## Running with PostgreSQL (recommended beyond the demo)

```bash
docker compose up -d
export DATABASE_URL=postgres://sumarplan:sumarplan@localhost:5432/sumarplan
npm run db:migrate && npm run db:seed
npm run dev        # web app (RUN_JOBS_IN_PROCESS=false)
npm run worker     # background scheduler, separate process
```

## Configuring AI

Set `ANTHROPIC_API_KEY` in `.env` (server-side only; it is never sent to the browser). Optionally set `AI_MODEL` (default `claude-opus-5-5`). AI is used for three things:

| Use | Where | Without a key |
|---|---|---|
| Extracting courses from unstructured HTML/PDF | `src/lib/ai/extract.ts` | Pages are fetched and change-tracked but not extracted; a warning appears in the admin dashboard |
| Turning a parent's description into preferences | `src/lib/ai/interpret.ts` | A keyword-based interpreter is used and labelled as such |
| Discovering new providers (web search) | `src/lib/ai/discover.ts` | Only sitemap-based discovery runs |

Safeguards:

- The AI must quote the source text for every value. Quotes that don't appear in the page are discarded by the validator.
- Availability is never inferred.
- Each run's AI calls are capped by `AI_MAX_EXTRACTIONS_PER_RUN`.
- Unchanged pages (same content hash) are never re-sent to the AI.
- Requests use server-side refusal fallbacks.
- Schedule optimisation itself never uses AI.

## Background jobs

| Job | Default (Iceland time) | What it does |
|---|---|---|
| `refresh_known` | daily 02:00 | Fetch all enabled sources, skip unchanged pages, extract, validate, version, notify parents of changes |
| `check_availability` | every 4 h | Staleness audit; availability checks for sources that publish it |
| `registration_window` | every 15 min | Registration-opening reminders (and intensive checks where supported) |
| `discover_sources` | Mondays 03:00 | Abler sitemap discovery, plus AI web search if configured → admin review queue |
| `gap_reminders` | Mondays 09:00 | Notify parents of uncovered summer weeks |
| `verify_course` | on demand | "Re-check with the source now" on a course page |

Schedules are stored in the `job_schedules` table, seeded from the `JOB_CRON_*` environment variables, and editable in `/admin` without a restart. Three ways to run them, all independent of website visitors:

1. **In-process**: `RUN_JOBS_IN_PROCESS=true`. The scheduler starts with the Next.js server via `src/instrumentation.ts`. Used for the PGlite demo.
2. **Worker**: `npm run worker`. A separate process; requires PostgreSQL.
3. **External cron** (Vercel Cron, GitHub Actions, cron-job.org): set `CRON_SECRET`, then call:
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/cron/refresh_known
   ```

Run one job by hand: `npm run job -- refresh_known` (or `verify_course <courseId>`). Every run is logged in `job_runs` with an honest status: `success`, `partial`, `failed`, or `skipped` when there was nothing it could actually do.

## Architecture

```
src/
  app/                    Frontend (Next.js App Router) + Server Actions
    admin/                Administration & monitoring dashboard
    api/cron/[job]/       Authenticated HTTP trigger for external cron
  db/schema.ts            Course database (PostgreSQL via Drizzle); migrations in /drizzle
  lib/ingestion/          Data ingestion & source monitoring
    http.ts               robots.txt, rate limiting, retries, conditional GET, change hashing
    adapters/             One adapter per source (reykjavik, providerPages, abler)
    persist.ts            Validation → dedupe → conflicts → versioned upsert → evidence → notifications
  lib/ai/                 AI extraction, preference interpretation, discovery
  lib/validation/         Zod schema, consistency checks, duplicates, conflicts, data status
  lib/optimizer/          Deterministic constraint-based schedule optimiser
  lib/jobs/               Job handlers, runner, scheduler
  lib/planner/load.ts     Database → optimiser input
  i18n/                   Message catalogue (en; is started)
scripts/                  worker, run-job, seed, migrate
tests/                    Vitest: optimiser, validation, ingestion (real page snapshots), DB integration
```

### Data model highlights

- **`courses` and `sessions`**: every week or run of a course is its own session, with its own dates, times, price, availability and capacity.
- **`field_evidence`**: the exact source text behind each fact, with method (structured, AI, manual or demo), confidence and URL.
- **`record_versions`**: before/after of every change.
- **`review_items`**: conflicts, low-confidence extractions, validation errors, duplicates, failed updates, parent reports and discovered sources.
- **`data_status`** on each course:
  - `verified`
  - `unverified`
  - `historical`: never scheduled
  - `demo`: fictional
- **Fetch and run logs**: `page_snapshots` (cache + change detection), `fetch_logs`, `extraction_logs`, `job_runs`.
- **Families**: `children` (nickname, birth year, area only), `preferences`, `child_sessions` (personal status; `registered` = locked), `calendar_blocks`, `manual_activities`, `plans`, `notifications`.
- **Reserved, not exposed yet**: `friend_groups`, `group_members`, `plan_shares`. Sharing will be opt-in, per session, within private groups.

### The optimiser

`src/lib/optimizer/solver.ts` is a pure, deterministic function: the same input always gives the same plans.

**Hard constraints:**

- age, birth-year and grade eligibility (unknown eligibility means the session is not placed)
- no historical, cancelled, sold-out, closed or waitlist sessions
- dates inside the holiday
- no overlap with blocked periods or other items, including travel time between venues
- registered items locked
- budget
- maximum travel time from home
- variety cap per category

**Six strategies**, each a different set of scoring weights: Balanced, Budget-friendly, Sports-focused, Creative, Maximum childcare coverage, Minimum travel.

**Gaps** are reported with a reason (budget, conflicts, nothing eligible, only waitlisted options) and never filled with invented activities. **"Fill the gaps"** keeps planned and registered courses and only fills the uncovered time.

## Adding a source

1. Write an adapter implementing `SourceAdapter` (`src/lib/ingestion/types.ts`). Prefer structured data, and attach evidence for every fact.
2. Register it in `src/lib/ingestion/registry.ts`.
3. Add a row to `SOURCE_SEEDS` in `src/db/seed.ts`. Record the access method and how you verified it.

Many provider pages need no code: add their URLs to a `provider_pages` source's `config.urls` (AI extraction), or approve a discovered candidate in `/admin`.

## Tests

```bash
npm test          # 74 tests: optimiser, validation, ingestion, curated dataset, eval harness, DB integration
npm run curated:verify   # every curated quote vs. its archived page
npm run e2e       # walks the whole parent journey (desktop + phone) in a real browser; needs `npx next dev -p 3123`
npm run snapshots # (re)capture page snapshots (--force to overwrite)
npm run typecheck
npm run lint
```

The tests cover:

- scheduling conflicts and travel buffers
- age, birth-year and grade eligibility
- sold-out, waitlisted, cancelled and unknown availability
- missing information
- failed source refreshes (data kept and marked stale)
- registered courses (locked, preserved on regeneration)
- full-day and partial-day blocks and public holidays
- cross-source conflicts
- change notifications
- AI evidence verification
- the Reykjavík parser, against saved copies of the real pages

## Privacy & safety

- **No accounts:** households are identified by an opaque httpOnly cookie.
- **Minimal data about children:** nickname, birth year and general area only. No names, kennitala or addresses.
- **No payments or registration:** Sumarplan never processes payments or registers children. Clicking *Register* only opens the provider's page; parents confirm afterwards.
- **Admin access:** `/admin` requires `ADMIN_PASSWORD` outside development.
