/** Shared per-host politeness state for plain HTTP and the headless browser (JOB-5). */
import { config } from "@/lib/config";

const g = globalThis as unknown as { __sumarplanHosts?: { lastHit: Map<string, number>; cooldownUntil: Map<string, number> } };
const state = (g.__sumarplanHosts ??= { lastHit: new Map(), cooldownUntil: new Map() });

export class HostCooldownError extends Error {}

export function hostDelay(host: string): number {
  return config.http.hostDelays[host] ?? config.http.perHostDelayMs;
}

/** Wait for this host's slot; throws while the host is cooling down after a 429. */
export async function acquireHost(host: string): Promise<void> {
  const until = state.cooldownUntil.get(host) ?? 0;
  if (until > Date.now()) throw new HostCooldownError(`${host} asked us to slow down (HTTP 429) – skipped until ${new Date(until).toISOString()}`);
  const now = Date.now();
  const next = (state.lastHit.get(host) ?? 0) + hostDelay(host);
  state.lastHit.set(host, Math.max(now, next));
  if (next > now) await new Promise((r) => setTimeout(r, next - now));
}

export function markRateLimited(host: string, retryAfterSeconds?: number | null) {
  const ms = Math.max(config.http.rateLimitCooldownMs, (retryAfterSeconds ?? 0) * 1000);
  state.cooldownUntil.set(host, Date.now() + ms);
}
