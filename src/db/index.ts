import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

function createDb() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is missing. Add it to .env.local before accessing the database.");
  }
  return drizzle(neon(databaseUrl), { schema });
}

type Database = ReturnType<typeof createDb>;

let instance: Database | undefined;

// Koneksi dibuat saat pertama kali dipakai, bukan saat modul di-import,
// supaya `next build` tidak gagal hanya karena DATABASE_URL belum tersedia.
export const db: Database = new Proxy({} as Database, {
  get(_target, property) {
    instance ??= createDb();
    const value = Reflect.get(instance, property, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
