/**
 * Text snapshots of source pages, stored in the repository under data/snapshots/.
 * They make the summer 2026 historical dataset reproducible (pages change or disappear after the
 * season) and are the fixed inputs for the AI evaluation. Each file records when and from where
 * it was captured.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export type Snapshot = { url: string; fetchedAt: string; contentType: string; sha256: string; text: string };

const DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "data", "snapshots");

export function snapshotFile(url: string): string {
  const u = new URL(url);
  const slug = (u.host + u.pathname)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/%[0-9a-f]{2}/gi, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 120);
  return path.join(DIR, `${slug}.txt`);
}

export function writeSnapshot(s: Omit<Snapshot, "sha256">): Snapshot {
  fs.mkdirSync(DIR, { recursive: true });
  const sha256 = crypto.createHash("sha256").update(s.text).digest("hex");
  const meta = { url: s.url, fetchedAt: s.fetchedAt, contentType: s.contentType, sha256 };
  fs.writeFileSync(snapshotFile(s.url), `${JSON.stringify(meta)}\n${s.text}\n`);
  return { ...s, sha256 };
}

export function readSnapshot(url: string): Snapshot | null {
  const f = snapshotFile(url);
  if (!fs.existsSync(f)) return null;
  const raw = fs.readFileSync(f, "utf8");
  const nl = raw.indexOf("\n");
  const meta = JSON.parse(raw.slice(0, nl)) as Omit<Snapshot, "text">;
  return { ...meta, text: raw.slice(nl + 1).trimEnd() };
}
