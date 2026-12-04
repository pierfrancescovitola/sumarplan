import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// `npm run db:generate` creates SQL migrations in ./drizzle from src/db/schema.ts.
// Migrations are applied automatically on first DB access (src/db/index.ts) or with `npm run db:migrate`.
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  ...(process.env.DATABASE_URL
    ? { dbCredentials: { url: process.env.DATABASE_URL } }
    : { driver: "pglite", dbCredentials: { url: process.env.PGLITE_DIR || ".data/pglite" } }),
});
