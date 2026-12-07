/** `npm run db:seed` – sources, job schedules and the curated summer 2026 dataset. `--fictional` adds the old fictional demo courses. */
import "dotenv/config";
import { seedAll } from "@/db/seed";
import { closeDb } from "@/db";

async function main() {
  const result = await seedAll({ fictional: process.argv.includes("--fictional") });
  console.log(
    `Seeded ${result.sources} source definitions. Curated 2026: ${JSON.stringify(result.curated)}. Provider photos: ${result.providerImages} course(s). Descriptions: ${result.descriptions} course(s). Grouped variants: ${result.grouped} course(s).` +
      (result.demoCourses ? ` Added ${result.demoCourses} fictional demo course(s).` : "") +
      (result.removedFictional ? ` Removed ${result.removedFictional} fictional demo course(s).` : "") +
      (result.dedupeKeys.merged || result.dedupeKeys.updated ? ` Dedupe keys: ${result.dedupeKeys.updated} updated, ${result.dedupeKeys.merged} merged.` : ""),
  );
  await closeDb();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
