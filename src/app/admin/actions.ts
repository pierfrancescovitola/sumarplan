"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAdmin, loginAdmin } from "@/lib/session";
import { runJob } from "@/lib/jobs/run";
import { isValidCron } from "@/lib/jobs/scheduler";
import { defaultJobSchedules, type JobKey } from "@/lib/config";

const JOB_KEYS = new Set<string>(defaultJobSchedules.map((j) => j.key));

export async function adminLoginAction(_: { error?: string } | null, fd: FormData) {
  const ok = await loginAdmin(String(fd.get("password") ?? ""));
  if (!ok) return { error: "Incorrect password." };
  redirect("/admin");
}

export async function runJobNow(fd: FormData) {
  await requireAdmin();
  const key = String(fd.get("key"));
  if (!JOB_KEYS.has(key)) return;
  await runJob(key as JobKey, "manual");
  revalidatePath("/admin");
}

export async function updateSchedule(fd: FormData) {
  await requireAdmin();
  const key = String(fd.get("key"));
  const cron = String(fd.get("cron") ?? "").trim();
  const enabled = fd.get("enabled") === "on";
  if (!JOB_KEYS.has(key) || !isValidCron(cron)) return;
  const db = await getDb();
  await db.update(schema.jobSchedules).set({ cron, enabled, updatedAt: new Date() }).where(eq(schema.jobSchedules.key, key));
  revalidatePath("/admin");
}

export async function toggleSource(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id"));
  const db = await getDb();
  const [s] = await db.select().from(schema.sources).where(eq(schema.sources.id, id));
  if (!s) return;
  const enabled = !s.enabled;
  const status = enabled ? (s.status === "disabled" || s.status === "not_integrated" ? (s.adapter === "none" ? "not_integrated" : "active") : s.status) : "disabled";
  await db.update(schema.sources).set({ enabled, status }).where(eq(schema.sources.id, id));
  revalidatePath("/admin");
}

export async function resolveReview(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id"));
  const state = fd.get("state") === "dismissed" ? "dismissed" : "resolved";
  const note = String(fd.get("note") ?? "").slice(0, 1000) || null;
  const db = await getDb();
  await db.update(schema.reviewItems).set({ state, resolvedAt: new Date(), resolutionNote: note }).where(eq(schema.reviewItems.id, id));
  revalidatePath("/admin");
}

/** Turn a discovered candidate into a (disabled) provider-pages source an admin can enable. */
export async function addDiscoveredSource(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id"));
  const db = await getDb();
  const [item] = await db.select().from(schema.reviewItems).where(eq(schema.reviewItems.id, id));
  const url = (item?.details as { url?: string } | null)?.url;
  if (!item || !url) return;
  const host = new URL(url).host;
  await db
    .insert(schema.sources)
    .values({
      key: `discovered-${host}-${id}`,
      name: item.title.slice(0, 120),
      url,
      adapter: "provider_pages",
      accessMethod: "ai_extraction",
      accessNotes: `Discovered via ${(item.details as { via?: string }).via ?? "discovery"} on ${new Date().toISOString().slice(0, 10)}. Check robots.txt and terms before enabling.`,
      status: "disabled",
      enabled: false,
      config: { urls: [url] },
    })
    .onConflictDoNothing({ target: schema.sources.key });
  await db.update(schema.reviewItems).set({ state: "resolved", resolvedAt: new Date(), resolutionNote: "Added as disabled source" }).where(eq(schema.reviewItems.id, id));
  revalidatePath("/admin");
}
