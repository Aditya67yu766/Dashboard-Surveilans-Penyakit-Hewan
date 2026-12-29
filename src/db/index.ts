import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function createDb() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is missing. Add it to .env.local before accessing the database.");
  }
  // Supabase (dan layanan terkelola lain) mewajibkan SSL; PostgreSQL lokal biasanya tidak.
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(databaseUrl).hostname);
  const client = postgres(databaseUrl, {
    ssl: isLocal ? false : "require",
    // Supabase (Supavisor, port 6543) tidak mendukung prepared statement.
    prepare: false,
    // Cukup untuk query paralel saat simpan (tabel, link, kalkulasi) agar tidak
    // mengantre, tetapi tetap kecil supaya kuota koneksi pooler tidak cepat habis.
    max: 5,
    // Jangan langsung memutus koneksi saat instance sedang idle; menghindari
    // handshake TLS ulang di setiap perpindahan halaman.
    idle_timeout: 60,
    connect_timeout: 10,
    // Tipe yang dipakai aplikasi adalah tipe bawaan PostgreSQL, jadi tidak perlu
    // query tambahan ke pg_type setiap koneksi baru.
    fetch_types: false,
  });
  return drizzle(client, { schema });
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
