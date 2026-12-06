/**
 * Relational schema (PostgreSQL). Module 2: course database.
 *
 * Conventions
 *  - Dates are ISO strings "YYYY-MM-DD" (Postgres `date`), daily times are "HH:MM" text,
 *    instants are `timestamptz`.
 *  - Unknown facts are NULL. We never store a default in place of missing information. ACC-2
 */
import {
  pgTable,
  serial,
  integer,
  text,
  boolean,
  timestamp,
  date,
  doublePrecision,
  jsonb,
  uniqueIndex,
  index,
  pgEnum,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------- enums

export const dataStatus = pgEnum("data_status", ["verified", "unverified", "historical", "demo"]);

export const availabilityStatus = pgEnum("availability_status", [
  "not_yet_open",
  "open",
  "limited",
  "waitlist",
  "sold_out",
  "closed",
  "cancelled",
  "unknown",
]);

export const accessMethod = pgEnum("access_method", [
  "official_api",
  "structured_html",
  "html_scrape",
  "sitemap",
  "headless_browser",
  "ai_extraction",
  "manual",
  "partnership_required",
]);

export const sourceStatus = pgEnum("source_status", [
  "active",
  "degraded",
  "failing",
  "not_integrated",
  "disabled",
]);

export const personalStatus = pgEnum("personal_status", [
  "interested",
  "planned",
  "registered",
  "waitlisted",
  "not_interested",
]);

export const evidenceMethod = pgEnum("evidence_method", ["structured", "ai", "manual", "demo"]);

export const reviewKind = pgEnum("review_kind", [
  "conflict",
  "low_confidence",
  "validation_error",
  "duplicate",
  "parent_report",
  "stale",
  "extraction_error",
  "discovered_source",
  "source_changed",
]);

export const reviewState = pgEnum("review_state", ["open", "resolved", "dismissed"]);

export const jobRunStatus = pgEnum("job_run_status", [
  "running",
  "success",
  "partial",
  "failed",
  "skipped",
]);

// ---------------------------------------------------------------- catalogue

export const providers = pgTable("providers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(), // original (Icelandic) name LOC-3
  slug: text("slug").notNull().unique(),
  website: text("website"),
  municipality: text("municipality"),
  registrationSystem: text("registration_system"), // "abler" | "vala" | "hvirfill" | "own" | null
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sources = pgTable("sources", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  adapter: text("adapter").notNull(),
  accessMethod: accessMethod("access_method").notNull(),
  /** How the access method was verified (ING-1). Free text, dated. */
  accessNotes: text("access_notes"),
  robotsAllowed: boolean("robots_allowed"),
  status: sourceStatus("status").default("active").notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  supportsAvailability: boolean("supports_availability").default(false).notNull(),
  /** Is this an authoritative (official) source for the facts it publishes? ACC-6 */
  authoritative: boolean("authoritative").default(true).notNull(),
  config: jsonb("config").$type<Record<string, unknown>>(),
  lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
  lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
  lastError: text("last_error"),
  consecutiveFailures: integer("consecutive_failures").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Raw page cache + change detection (JOB-3, JOB-5). One row per URL. */
export const pageSnapshots = pgTable(
  "page_snapshots",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id").references(() => sources.id),
    url: text("url").notNull(),
    contentHash: text("content_hash").notNull(),
    contentType: text("content_type"),
    etag: text("etag"),
    lastModified: text("last_modified"),
    body: text("body"), // normalised text (truncated); PDFs store extracted marker only
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
    lastExtractedHash: text("last_extracted_hash"),
  },
  (t) => [uniqueIndex("page_snapshots_url_idx").on(t.url)],
);

export const courses = pgTable(
  "courses",
  {
    id: serial("id").primaryKey(),
    providerId: integer("provider_id").references(() => providers.id).notNull(),
    sourceId: integer("source_id").references(() => sources.id),
    name: text("name").notNull(), // original name LOC-3
    nameEn: text("name_en"), // optional display translation
    /**
     * Optional photo of this specific activity, published by its own provider. imageLicense records
     * the reuse status: a licence or permission, or – for the summer 2026 prototype photos
     * (data/curated/images-2026.ts) – that reuse is NOT cleared. Courses without one show a generic
     * category photo labelled "Illustrative photo" (lib/domain/categoryImages.ts). Never a stock
     * photo presented as the course.
     */
    imageUrl: text("image_url"),
    imageCredit: text("image_credit"),
    imageLicense: text("image_license"),
    imageSourceUrl: text("image_source_url"),
    description: text("description"),
    /**
     * English card summary (10–20 words) and activity details (50–80 words), written from the
     * provider's own page – see data/curated/descriptions-2026.ts. Details take precedence over
     * `description` on the activity page.
     */
    summary: text("summary"),
    details: text("details"),
    /**
     * Activity group: variants of the same experience (different ages, hours or weeks) share a key
     * and a display name. Explore shows one card per group; each variant keeps its own eligibility
     * and sessions, so planning and filters work per variant. Null = the course stands alone.
     */
    groupKey: text("group_key"),
    groupName: text("group_name"),
    groupNameEn: text("group_name_en"),
    category: text("category"), // normalised taxonomy, see lib/domain/categories.ts
    municipality: text("municipality"),
    venue: text("venue"),
    address: text("address"),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    ageMin: integer("age_min"),
    ageMax: integer("age_max"),
    birthYearMin: integer("birth_year_min"),
    birthYearMax: integer("birth_year_max"),
    gradeMin: integer("grade_min"),
    gradeMax: integer("grade_max"),
    eligibilityText: text("eligibility_text"), // as published, e.g. "Börn fædd 2016–2018"
    registrationUrl: text("registration_url"),
    /** "course" = direct link, "provider" = closest official page (REG-2), null = none known */
    registrationUrlKind: text("registration_url_kind"),
    sourceUrl: text("source_url"),
    season: integer("season"), // summer year; NULL when the source does not say
    dataStatus: dataStatus("data_status").default("unverified").notNull(),
    stale: boolean("stale").default(false).notNull(),
    cancelled: boolean("cancelled").default(false).notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    dedupeKey: text("dedupe_key").notNull(),
    /** id of the canonical course if this row was detected as a duplicate. ACC-4 */
    duplicateOf: integer("duplicate_of"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("courses_dedupe_idx").on(t.dedupeKey), index("courses_season_idx").on(t.season)],
);

/** Each week/run of a course is its own row. ING-6 */
export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    courseId: integer("course_id").references(() => courses.id, { onDelete: "cascade" }).notNull(),
    externalKey: text("external_key").notNull(), // stable key from the source, for upserts
    label: text("label"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    /** ISO weekdays 1=Mon..7=Sun the session meets; NULL = every weekday in range */
    weekdays: integer("weekdays").array(),
    startTime: text("start_time"),
    endTime: text("end_time"),
    priceIsk: integer("price_isk"),
    priceNotes: text("price_notes"),
    registrationOpensAt: timestamp("registration_opens_at", { withTimezone: true }),
    registrationDeadline: timestamp("registration_deadline", { withTimezone: true }),
    availability: availabilityStatus("availability").default("unknown").notNull(),
    /** Only when the source explicitly publishes it. AV-1 / ING */
    capacityRemaining: integer("capacity_remaining"),
    /** Session-specific registration link (else the course link applies). */
    registrationUrl: text("registration_url"),
    availabilityCheckedAt: timestamp("availability_checked_at", { withTimezone: true }),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("sessions_course_ext_idx").on(t.courseId, t.externalKey),
    index("sessions_dates_idx").on(t.startDate, t.endDate),
  ],
);

/** Source evidence for every extracted factual field. ACC-1 */
export const fieldEvidence = pgTable(
  "field_evidence",
  {
    id: serial("id").primaryKey(),
    entity: text("entity").notNull(), // "course" | "session"
    entityId: integer("entity_id").notNull(),
    field: text("field").notNull(),
    value: text("value"),
    snippet: text("snippet"), // exact text from the source
    sourceUrl: text("source_url"),
    method: evidenceMethod("method").notNull(),
    confidence: doublePrecision("confidence"),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("field_evidence_entity_idx").on(t.entity, t.entityId)],
);

/** Version history: every change to a course/session. ACC-7 */
export const recordVersions = pgTable(
  "record_versions",
  {
    id: serial("id").primaryKey(),
    entity: text("entity").notNull(),
    entityId: integer("entity_id").notNull(),
    jobRunId: integer("job_run_id"),
    reason: text("reason").notNull(),
    before: jsonb("before").$type<Record<string, unknown> | null>(),
    after: jsonb("after").$type<Record<string, unknown> | null>(),
    changedAt: timestamp("changed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("record_versions_entity_idx").on(t.entity, t.entityId)],
);

/** Admin review queue: conflicts, low confidence, parent reports, etc. ACC-8, ACC-11 */
export const reviewItems = pgTable("review_items", {
  id: serial("id").primaryKey(),
  kind: reviewKind("kind").notNull(),
  state: reviewState("state").default("open").notNull(),
  entity: text("entity"),
  entityId: integer("entity_id"),
  title: text("title").notNull(),
  details: jsonb("details").$type<Record<string, unknown>>(),
  householdId: integer("household_id"),
  dedupeKey: text("dedupe_key").unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  resolutionNote: text("resolution_note"),
});

// ---------------------------------------------------------------- jobs & monitoring

export const jobSchedules = pgTable("job_schedules", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  cron: text("cron").notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  description: text("description"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const jobRuns = pgTable(
  "job_runs",
  {
    id: serial("id").primaryKey(),
    jobKey: text("job_key").notNull(),
    trigger: text("trigger").notNull(), // "schedule" | "manual" | "on_demand" | "cron_http" | "cli"
    status: jobRunStatus("status").default("running").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    stats: jsonb("stats").$type<Record<string, number | string>>(),
    message: text("message"),
    error: text("error"),
  },
  (t) => [index("job_runs_key_idx").on(t.jobKey, t.startedAt)],
);

export const fetchLogs = pgTable("fetch_logs", {
  id: serial("id").primaryKey(),
  jobRunId: integer("job_run_id"),
  sourceId: integer("source_id"),
  url: text("url").notNull(),
  statusCode: integer("status_code"),
  outcome: text("outcome").notNull(), // "fetched" | "not_modified" | "unchanged" | "error" | "robots_blocked"
  attempts: integer("attempts").default(1).notNull(),
  durationMs: integer("duration_ms"),
  error: text("error"),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
});

export const extractionLogs = pgTable("extraction_logs", {
  id: serial("id").primaryKey(),
  jobRunId: integer("job_run_id"),
  sourceId: integer("source_id"),
  url: text("url").notNull(),
  method: text("method").notNull(), // "structured" | "ai" | "manual" | "browser"
  model: text("model"),
  status: text("status").notNull(), // "ok" | "validation_failed" | "error" | "skipped"
  coursesFound: integer("courses_found"),
  sessionsFound: integer("sessions_found"),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  costUsd: doublePrecision("cost_usd"),
  durationMs: integer("duration_ms"),
  contentHash: text("content_hash"),
  /** Excerpt of the source text that was sent to the model (for the AI demonstration view). */
  sourceExcerpt: text("source_excerpt"),
  /** The structured output exactly as returned by the model, before validation. */
  rawOutput: jsonb("raw_output").$type<unknown>(),
  /** Per-field validation outcome: kept / dropped (evidence not found) / errors. */
  validation: jsonb("validation").$type<Record<string, unknown>>(),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** AI extraction evaluation runs against the curated ground truth. */
export const evalRuns = pgTable("eval_runs", {
  id: serial("id").primaryKey(),
  model: text("model").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  summary: jsonb("summary").$type<Record<string, unknown>>().notNull(),
  cases: jsonb("cases").$type<unknown[]>().notNull(),
  reportPath: text("report_path"),
});

// ---------------------------------------------------------------- families (PRIV-1: minimal data)

export const households = pgTable("households", {
  id: serial("id").primaryKey(),
  token: text("token").notNull().unique(), // opaque cookie value
  /** Which in-app alerts the parent wants, by notification kind ({ kind: false } = off). Default: all on. */
  alertPrefs: jsonb("alert_prefs").$type<Record<string, boolean>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const children = pgTable("children", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").references(() => households.id, { onDelete: "cascade" }).notNull(),
  nickname: text("nickname").notNull(), // nickname or initial only – no full name, no kennitala
  birthYear: integer("birth_year").notNull(),
  grade: integer("grade"),
  /** Which summer this planner belongs to: the historical demo (e.g. 2026) or the upcoming season. */
  season: integer("season").notNull().default(2027),
  area: text("area"), // neighbourhood / postcode area key, see lib/domain/areas.ts
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const preferences = pgTable("preferences", {
  childId: integer("child_id")
    .primaryKey()
    .references(() => children.id, { onDelete: "cascade" }),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
  freeText: text("free_text"),
  interpretedBy: text("interpreted_by"), // "ai" | "rules" | null
  interpretationNotes: text("interpretation_notes"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Personal status of a session for a child. REG-5, REG-6 */
export const childSessions = pgTable(
  "child_sessions",
  {
    id: serial("id").primaryKey(),
    childId: integer("child_id").references(() => children.id, { onDelete: "cascade" }).notNull(),
    sessionId: integer("session_id").references(() => sessions.id, { onDelete: "cascade" }).notNull(),
    status: personalStatus("status").notNull(),
    locked: boolean("locked").default(false).notNull(),
    /** Snapshot of the session when the parent planned/registered, to detect changes. AV-4 */
    snapshot: jsonb("snapshot").$type<Record<string, unknown>>(),
    registrationLinkClickedAt: timestamp("registration_link_clicked_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("child_sessions_unique").on(t.childId, t.sessionId)],
);

/** Activities a household saved ("♡") without committing a child to a session. */
export const savedCourses = pgTable(
  "saved_courses",
  {
    id: serial("id").primaryKey(),
    householdId: integer("household_id").references(() => households.id, { onDelete: "cascade" }).notNull(),
    courseId: integer("course_id").references(() => courses.id, { onDelete: "cascade" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("saved_courses_unique").on(t.householdId, t.courseId)],
);

/** Manually blocked periods. CAL-1, CAL-2 */
export const calendarBlocks = pgTable("calendar_blocks", {
  id: serial("id").primaryKey(),
  childId: integer("child_id").references(() => children.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(),
  kind: text("kind").notNull(), // vacation | travel | grandparents | personal | childcare_arranged | no_activities
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  allDay: boolean("all_day").default(true).notNull(),
  startTime: text("start_time"),
  endTime: text("end_time"),
  /** Childcare already arranged counts as covered time, not as a gap. */
  countsAsCovered: boolean("counts_as_covered").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Parent-added activities that are not in the database. CAL-3 */
export const manualActivities = pgTable("manual_activities", {
  id: serial("id").primaryKey(),
  childId: integer("child_id").references(() => children.id, { onDelete: "cascade" }).notNull(),
  title: text("title").notNull(),
  provider: text("provider"),
  location: text("location"),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  weekdays: integer("weekdays").array(),
  startTime: text("start_time").notNull(),
  endTime: text("end_time").notNull(),
  priceIsk: integer("price_isk"),
  status: personalStatus("status").default("registered").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const plans = pgTable("plans", {
  id: serial("id").primaryKey(),
  childId: integer("child_id").references(() => children.id, { onDelete: "cascade" }).notNull(),
  batchId: text("batch_id").notNull(),
  strategy: text("strategy").notNull(),
  result: jsonb("result").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  householdId: integer("household_id").references(() => households.id, { onDelete: "cascade" }).notNull(),
  childId: integer("child_id"),
  kind: text("kind").notNull(), // registration_opening | spot_available | course_changed | course_cancelled | new_match | uncovered_weeks
  title: text("title").notNull(),
  body: text("body").notNull(),
  link: text("link"),
  dedupeKey: text("dedupe_key").unique(),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ---------------------------------------------------------------- reserved for future social features (SOC-1)
// Not exposed in the MVP UI. All sharing is opt-in and private to a group; no public profiles. PRIV-2

export const friendGroups = pgTable("friend_groups", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  ownerHouseholdId: integer("owner_household_id").references(() => households.id, { onDelete: "cascade" }).notNull(),
  inviteCode: text("invite_code").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const groupMembers = pgTable(
  "group_members",
  {
    id: serial("id").primaryKey(),
    groupId: integer("group_id").references(() => friendGroups.id, { onDelete: "cascade" }).notNull(),
    householdId: integer("household_id").references(() => households.id, { onDelete: "cascade" }).notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("group_members_unique").on(t.groupId, t.householdId)],
);

export const planShares = pgTable("plan_shares", {
  id: serial("id").primaryKey(),
  groupId: integer("group_id").references(() => friendGroups.id, { onDelete: "cascade" }).notNull(),
  childId: integer("child_id").references(() => children.id, { onDelete: "cascade" }).notNull(),
  /** Only sessions the parent explicitly chose to share – never the whole calendar by default. */
  sharedSessionIds: integer("shared_session_ids").array().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
