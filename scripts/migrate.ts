/** `npm run db:migrate` – apply SQL migrations in ./drizzle (also done automatically on first DB access). */
import "dotenv/config";
import { getDb, closeDb } from "@/db";

async function main() {
  await getDb();
  console.log("Migrations applied.");
  await closeDb();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
