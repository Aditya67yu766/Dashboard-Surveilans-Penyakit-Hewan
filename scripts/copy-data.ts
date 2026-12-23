import { config } from "dotenv";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";

config({ path: ".env.local" });

const sourceUrl = process.env.SOURCE_DATABASE_URL;
const targetUrl = process.env.DATABASE_URL;

function connect(url: string) {
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(url).hostname);
  const client = postgres(url, {
    max: 1,
    prepare: false,
    ssl: isLocal ? false : "require",
  });
  return drizzle(client, { schema });
}

async function insertAll<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>) {
  const size = 200;
  for (let i = 0; i < rows.length; i += size) {
    await insert(rows.slice(i, i + size));
  }
}

async function main() {
  if (!sourceUrl || !targetUrl) {
    throw new Error("Isi SOURCE_DATABASE_URL (database lama) dan DATABASE_URL (database tujuan) di .env.local.");
  }

  const source = connect(sourceUrl);
  const target = connect(targetUrl);

  const users = await source.select().from(schema.users);
  const investigations = await source.select().from(schema.investigations);
  const investigationTables = await source.select().from(schema.investigationTables);
  const caseCalculations = await source.select().from(schema.caseCalculations);
  const reportLinks = await source.select().from(schema.reportLinks);
  const reportSends = await source.select().from(schema.reportSends);

  console.log(
    `Sumber: ${users.length} user, ${investigations.length} investigasi, ${investigationTables.length} tabel formulir, ` +
      `${caseCalculations.length} kalkulasi, ${reportLinks.length} tautan laporan, ${reportSends.length} riwayat kirim.`,
  );

  // Urutan mengikuti foreign key; baris yang sudah ada di tujuan dilewati.
  await target.transaction(async (tx) => {
    if (users.length) {
      await insertAll(users, (chunk) => tx.insert(schema.users).values(chunk).onConflictDoNothing());
    }
    if (investigations.length) {
      await insertAll(investigations, (chunk) =>
        tx.insert(schema.investigations).values(chunk).onConflictDoNothing(),
      );
    }
    if (investigationTables.length) {
      await insertAll(investigationTables, (chunk) =>
        tx.insert(schema.investigationTables).values(chunk).onConflictDoNothing(),
      );
    }
    if (caseCalculations.length) {
      await insertAll(caseCalculations, (chunk) =>
        tx.insert(schema.caseCalculations).values(chunk).onConflictDoNothing(),
      );
    }
    if (reportLinks.length) {
      await insertAll(reportLinks, (chunk) =>
        tx.insert(schema.reportLinks).values(chunk).onConflictDoNothing(),
      );
    }
    if (reportSends.length) {
      await insertAll(reportSends, (chunk) =>
        tx.insert(schema.reportSends).values(chunk).onConflictDoNothing(),
      );
    }
  });

  console.log("Selesai: data dipindahkan ke database tujuan (duplikat dilewati).");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
