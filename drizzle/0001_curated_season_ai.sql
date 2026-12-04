CREATE TABLE "eval_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"model" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"summary" jsonb NOT NULL,
	"cases" jsonb NOT NULL,
	"report_path" text
);
--> statement-breakpoint
ALTER TABLE "children" ADD COLUMN "season" integer DEFAULT 2027 NOT NULL;--> statement-breakpoint
ALTER TABLE "extraction_logs" ADD COLUMN "sessions_found" integer;--> statement-breakpoint
ALTER TABLE "extraction_logs" ADD COLUMN "cost_usd" double precision;--> statement-breakpoint
ALTER TABLE "extraction_logs" ADD COLUMN "duration_ms" integer;--> statement-breakpoint
ALTER TABLE "extraction_logs" ADD COLUMN "content_hash" text;--> statement-breakpoint
ALTER TABLE "extraction_logs" ADD COLUMN "source_excerpt" text;--> statement-breakpoint
ALTER TABLE "extraction_logs" ADD COLUMN "raw_output" jsonb;--> statement-breakpoint
ALTER TABLE "extraction_logs" ADD COLUMN "validation" jsonb;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "registration_url" text;