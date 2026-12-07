@AGENTS.md

# CLAUDE.md — Sumarplan

Sumarplan helps parents in Iceland plan their children's summer activities (Next.js 16 App Router,
Drizzle, PGlite/Postgres). What it does, commands and architecture: `README.md`; product
requirements: `REQUIREMENTS.md`. This file holds only the working rules for this repository.

## Scope (mandatory)

- Read, search and edit **only inside this folder** (`sumarplan-main`).
- Other Sumarplan worktrees (e.g. `../sumarplan-ai-chat`) only when Pier explicitly authorises
  that worktree in the current conversation.
- Never explore parent folders, other university projects or personal documents. Before **any**
  access outside these folders – including reading, listing or searching – ask Pier first.
- Do not create or edit any `CLAUDE.md` outside this repository.
- Web access (provider pages, Wikimedia Commons, docs) only after asking, unless the request
  explicitly includes it. Respect robots.txt.

## Language

- Talk with Pier in **Italian**.
- Everything parents see (UI text, activity summaries/details, labels) is in **English**.
- Commit messages in English.

## Data integrity – never invent

- Every course fact comes from the provider's own page. Curated records
  (`data/curated/summer-2026.ts`) carry a verbatim quote per value; the archived pages are in
  `data/snapshots/` (read-only – recapture with `npm run snapshots`, never hand-edit).
- Activity texts (`data/curated/descriptions-2026.ts`): card summary 10–20 words, details 50–80
  words, each with verbatim `sources` quotes. If the page says too little, keep the text short and
  set `thin` with the reason – do not pad. `tests/course-descriptions.test.ts` enforces this.
- Ambiguous or missing values stay empty and are explained in `notes`; typos in the source
  (e.g. birth years "216-2017") are flagged, not guessed.
- Photos: category photos are openly licensed (Wikimedia Commons, no share-alike), credited on
  `/about`. Provider photos (`data/curated/images-2026.ts`, `public/images/activities/`) have
  **no reuse permission**: prototype only – remove them, or record the permission, before any
  public deployment or before making the repo public.

## Data model rules to preserve

- Each course variant (age group, hours) is its own course with its own eligibility and
  sessions; the planner/optimiser and the filters work per course and per session.
- Activity groups (`courses.group_key`, from `CuratedCourse.group`) only merge variants of the
  **same experience** for display: one Explore card (`listActivities`), variant picker on the
  activity page. Different experiences of one provider stay separate (e.g. beginner vs advanced
  chess). Don't use grouping in planning code.
- Curated extras (photos, descriptions, groups) are applied by `npm run db:seed`
  (`src/db/seed.ts`), after the curated import.
- Schema changes: edit `src/db/schema.ts`, then `npx drizzle-kit generate --name <change>`;
  commit the SQL and `drizzle/meta`.

## Local database and dev server

- Without `DATABASE_URL` the app uses PGlite in `.data/` – **one process at a time**. Stop the dev
  server before `npm run db:migrate`, `npm run db:seed`, `npm run job` or report scripts, then
  restart it. A server started before a migration shows errors until restarted.
- Stopping the `npm run dev` task can leave the Next.js child process on port 3000; check the port
  and stop only this project's `next` process.
- Demo data is summer 2026 (archived); the app opens on 2027, which is still empty – switch with
  "Explore summer 2026 (demo)" or the `sp_season=2026` cookie.
- `.env.local` (git-ignored) holds `OPENAI_API_KEY` for the planning assistant. Each worktree
  needs its own copy; restart the dev server after changing it. Never print, log or commit keys.
  Check with `npm run openai:check` (`-- --ping` makes one tiny model call).

## Workflow

- Work on a feature branch; merge into `main` only when Pier approves the feature.
- Commit every completed change (message ends with the Co-Authored-By line). Push only when Pier
  asks; before pushing, check that no secret or `.env*` file (other than `.env.example`) is staged.
- Before reporting a change as done: `npx tsc --noEmit`, `npx eslint src tests data scripts`,
  `npx vitest run` – and for UI changes, check it in the browser (desktop and mobile width).
- Keep the current design unless asked; prefer the smallest robust change.
- No leftover files: browser-test output goes to `.playwright-mcp/` (git-ignored); scratch scripts
  never go into the repo.
