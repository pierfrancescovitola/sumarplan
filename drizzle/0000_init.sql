CREATE TYPE "public"."access_method" AS ENUM('official_api', 'structured_html', 'html_scrape', 'sitemap', 'headless_browser', 'ai_extraction', 'manual', 'partnership_required');--> statement-breakpoint
CREATE TYPE "public"."availability_status" AS ENUM('not_yet_open', 'open', 'limited', 'waitlist', 'sold_out', 'closed', 'cancelled', 'unknown');--> statement-breakpoint
CREATE TYPE "public"."data_status" AS ENUM('verified', 'unverified', 'historical', 'demo');--> statement-breakpoint
CREATE TYPE "public"."evidence_method" AS ENUM('structured', 'ai', 'manual', 'demo');--> statement-breakpoint
CREATE TYPE "public"."job_run_status" AS ENUM('running', 'success', 'partial', 'failed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."personal_status" AS ENUM('interested', 'planned', 'registered', 'waitlisted', 'not_interested');--> statement-breakpoint
CREATE TYPE "public"."review_kind" AS ENUM('conflict', 'low_confidence', 'validation_error', 'duplicate', 'parent_report', 'stale', 'extraction_error', 'discovered_source');--> statement-breakpoint
CREATE TYPE "public"."review_state" AS ENUM('open', 'resolved', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."source_status" AS ENUM('active', 'degraded', 'failing', 'not_integrated', 'disabled');--> statement-breakpoint
CREATE TABLE "calendar_blocks" (
	"id" serial PRIMARY KEY NOT NULL,
	"child_id" integer NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"all_day" boolean DEFAULT true NOT NULL,
	"start_time" text,
	"end_time" text,
	"counts_as_covered" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "child_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"child_id" integer NOT NULL,
	"session_id" integer NOT NULL,
	"status" "personal_status" NOT NULL,
	"locked" boolean DEFAULT false NOT NULL,
	"snapshot" jsonb,
	"registration_link_clicked_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "children" (
	"id" serial PRIMARY KEY NOT NULL,
	"household_id" integer NOT NULL,
	"nickname" text NOT NULL,
	"birth_year" integer NOT NULL,
	"grade" integer,
	"area" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" serial PRIMARY KEY NOT NULL,
	"provider_id" integer NOT NULL,
	"source_id" integer,
	"name" text NOT NULL,
	"name_en" text,
	"description" text,
	"category" text,
	"municipality" text,
	"venue" text,
	"address" text,
	"lat" double precision,
	"lng" double precision,
	"age_min" integer,
	"age_max" integer,
	"birth_year_min" integer,
	"birth_year_max" integer,
	"grade_min" integer,
	"grade_max" integer,
	"eligibility_text" text,
	"registration_url" text,
	"registration_url_kind" text,
	"source_url" text,
	"season" integer,
	"data_status" "data_status" DEFAULT 'unverified' NOT NULL,
	"stale" boolean DEFAULT false NOT NULL,
	"cancelled" boolean DEFAULT false NOT NULL,
	"last_verified_at" timestamp with time zone,
	"dedupe_key" text NOT NULL,
	"duplicate_of" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "extraction_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"job_run_id" integer,
	"source_id" integer,
	"url" text NOT NULL,
	"method" text NOT NULL,
	"model" text,
	"status" text NOT NULL,
	"courses_found" integer,
	"input_tokens" integer,
	"output_tokens" integer,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fetch_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"job_run_id" integer,
	"source_id" integer,
	"url" text NOT NULL,
	"status_code" integer,
	"outcome" text NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"duration_ms" integer,
	"error" text,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "field_evidence" (
	"id" serial PRIMARY KEY NOT NULL,
	"entity" text NOT NULL,
	"entity_id" integer NOT NULL,
	"field" text NOT NULL,
	"value" text,
	"snippet" text,
	"source_url" text,
	"method" "evidence_method" NOT NULL,
	"confidence" double precision,
	"observed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "friend_groups" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"owner_household_id" integer NOT NULL,
	"invite_code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "friend_groups_invite_code_unique" UNIQUE("invite_code")
);
--> statement-breakpoint
CREATE TABLE "group_members" (
	"id" serial PRIMARY KEY NOT NULL,
	"group_id" integer NOT NULL,
	"household_id" integer NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "households" (
	"id" serial PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "households_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "job_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"job_key" text NOT NULL,
	"trigger" text NOT NULL,
	"status" "job_run_status" DEFAULT 'running' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"stats" jsonb,
	"message" text,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "job_schedules" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"cron" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"description" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "manual_activities" (
	"id" serial PRIMARY KEY NOT NULL,
	"child_id" integer NOT NULL,
	"title" text NOT NULL,
	"provider" text,
	"location" text,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"weekdays" integer[],
	"start_time" text NOT NULL,
	"end_time" text NOT NULL,
	"price_isk" integer,
	"status" "personal_status" DEFAULT 'registered' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"household_id" integer NOT NULL,
	"child_id" integer,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"link" text,
	"dedupe_key" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_dedupe_key_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "page_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer,
	"url" text NOT NULL,
	"content_hash" text NOT NULL,
	"content_type" text,
	"etag" text,
	"last_modified" text,
	"body" text,
	"fetched_at" timestamp with time zone NOT NULL,
	"last_extracted_hash" text
);
--> statement-breakpoint
CREATE TABLE "plan_shares" (
	"id" serial PRIMARY KEY NOT NULL,
	"group_id" integer NOT NULL,
	"child_id" integer NOT NULL,
	"shared_session_ids" integer[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" serial PRIMARY KEY NOT NULL,
	"child_id" integer NOT NULL,
	"batch_id" text NOT NULL,
	"strategy" text NOT NULL,
	"result" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "preferences" (
	"child_id" integer PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"free_text" text,
	"interpreted_by" text,
	"interpretation_notes" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "providers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"website" text,
	"municipality" text,
	"registration_system" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "providers_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "record_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"entity" text NOT NULL,
	"entity_id" integer NOT NULL,
	"job_run_id" integer,
	"reason" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "review_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" "review_kind" NOT NULL,
	"state" "review_state" DEFAULT 'open' NOT NULL,
	"entity" text,
	"entity_id" integer,
	"title" text NOT NULL,
	"details" jsonb,
	"household_id" integer,
	"dedupe_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolution_note" text,
	CONSTRAINT "review_items_dedupe_key_unique" UNIQUE("dedupe_key")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"course_id" integer NOT NULL,
	"external_key" text NOT NULL,
	"label" text,
	"start_date" date,
	"end_date" date,
	"weekdays" integer[],
	"start_time" text,
	"end_time" text,
	"price_isk" integer,
	"price_notes" text,
	"registration_opens_at" timestamp with time zone,
	"registration_deadline" timestamp with time zone,
	"availability" "availability_status" DEFAULT 'unknown' NOT NULL,
	"capacity_remaining" integer,
	"availability_checked_at" timestamp with time zone,
	"last_verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"adapter" text NOT NULL,
	"access_method" "access_method" NOT NULL,
	"access_notes" text,
	"robots_allowed" boolean,
	"status" "source_status" DEFAULT 'active' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"supports_availability" boolean DEFAULT false NOT NULL,
	"authoritative" boolean DEFAULT true NOT NULL,
	"config" jsonb,
	"last_fetched_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"last_error" text,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sources_key_unique" UNIQUE("key")
);
--> statement-breakpoint
ALTER TABLE "calendar_blocks" ADD CONSTRAINT "calendar_blocks_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."children"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "child_sessions" ADD CONSTRAINT "child_sessions_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."children"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "child_sessions" ADD CONSTRAINT "child_sessions_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "children" ADD CONSTRAINT "children_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_provider_id_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."providers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_groups" ADD CONSTRAINT "friend_groups_owner_household_id_households_id_fk" FOREIGN KEY ("owner_household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_group_id_friend_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."friend_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manual_activities" ADD CONSTRAINT "manual_activities_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."children"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_snapshots" ADD CONSTRAINT "page_snapshots_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_shares" ADD CONSTRAINT "plan_shares_group_id_friend_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."friend_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_shares" ADD CONSTRAINT "plan_shares_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."children"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."children"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preferences" ADD CONSTRAINT "preferences_child_id_children_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."children"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "child_sessions_unique" ON "child_sessions" USING btree ("child_id","session_id");--> statement-breakpoint
CREATE UNIQUE INDEX "courses_dedupe_idx" ON "courses" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "courses_season_idx" ON "courses" USING btree ("season");--> statement-breakpoint
CREATE INDEX "field_evidence_entity_idx" ON "field_evidence" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "group_members_unique" ON "group_members" USING btree ("group_id","household_id");--> statement-breakpoint
CREATE INDEX "job_runs_key_idx" ON "job_runs" USING btree ("job_key","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "page_snapshots_url_idx" ON "page_snapshots" USING btree ("url");--> statement-breakpoint
CREATE INDEX "record_versions_entity_idx" ON "record_versions" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "sessions_course_ext_idx" ON "sessions" USING btree ("course_id","external_key");--> statement-breakpoint
CREATE INDEX "sessions_dates_idx" ON "sessions" USING btree ("start_date","end_date");