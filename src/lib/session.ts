/**
 * Anonymous household identity (MVP – no accounts yet). An opaque random token in an httpOnly
 * cookie identifies the household; no personal data is stored about the parent. PRIV-1
 * Admin access is gated by ADMIN_PASSWORD (open in local development when unset).
 */
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { config } from "@/lib/config";

const HH_COOKIE = "sp_household";
const ADMIN_COOKIE = "sp_admin";

export async function getHousehold() {
  const token = (await cookies()).get(HH_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const [hh] = await db.select().from(schema.households).where(eq(schema.households.token, token));
  return hh ?? null;
}

/** Only callable from Server Actions / Route Handlers (sets a cookie). */
export async function ensureHousehold() {
  const existing = await getHousehold();
  if (existing) return existing;
  const db = await getDb();
  const token = crypto.randomBytes(24).toString("base64url");
  const [hh] = await db.insert(schema.households).values({ token }).returning();
  (await cookies()).set(HH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 400,
    path: "/",
  });
  return hh;
}

/** Child that belongs to the current household, or null. Authorisation for every child action. */
export async function getOwnChild(childId: number) {
  const hh = await getHousehold();
  if (!hh || !Number.isFinite(childId)) return null;
  const db = await getDb();
  const [child] = await db.select().from(schema.children).where(eq(schema.children.id, childId));
  return child && child.householdId === hh.id ? { child, household: hh } : null;
}

function adminToken(pw: string) {
  return crypto.createHmac("sha256", pw).update("sumarplan-admin").digest("hex");
}

export function adminOpenInDev(): boolean {
  return !config.adminPassword && process.env.NODE_ENV !== "production";
}

export async function isAdmin(): Promise<boolean> {
  if (adminOpenInDev()) return true;
  if (!config.adminPassword) return false;
  const v = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!v) return false;
  const expected = adminToken(config.adminPassword);
  return v.length === expected.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(expected));
}

export async function loginAdmin(password: string): Promise<boolean> {
  if (!config.adminPassword) return adminOpenInDev();
  const a = Buffer.from(password);
  const b = Buffer.from(config.adminPassword);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  (await cookies()).set(ADMIN_COOKIE, adminToken(config.adminPassword), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 12,
    path: "/",
  });
  return true;
}

export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("Unauthorized");
}
