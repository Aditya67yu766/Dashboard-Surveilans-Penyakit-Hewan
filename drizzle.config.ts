import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ path: ".env.local" });

// Migrasi lebih stabil lewat koneksi langsung/session pooler (port 5432).
// Aplikasi tetap memakai DATABASE_URL (transaction pooler, port 6543).
const databaseUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL (atau DIRECT_URL) is missing. Add it to .env.local before using Drizzle.");
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: databaseUrl },
  strict: true,
  verbose: true,
});
