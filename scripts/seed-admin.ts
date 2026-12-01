import { hash } from "bcryptjs";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { users } from "../src/db/schema";

config({ path: ".env.local" });

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const name = process.env.ADMIN_NAME?.trim() || "Administrator BVET";

async function seedAdmin() {
  if (!email || !password) {
    throw new Error("Set ADMIN_EMAIL dan ADMIN_PASSWORD di .env.local sebelum menjalankan seed.");
  }
  if (password.length < 8) {
    throw new Error("Kata sandi awal minimal 8 karakter.");
  }

  const { db } = await import("../src/db");
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    throw new Error("Akun admin dengan email tersebut sudah ada; seed tidak mengubah kata sandi.");
  }

  await db.insert(users).values({
    email,
    name,
    passwordHash: await hash(password, 12),
    role: "admin",
    mustChangePassword: true,
  });

  console.log(`Akun admin ${email} dibuat. Kata sandi wajib diganti saat login pertama.`);
}

seedAdmin().catch((error: unknown) => {
  console.error("Gagal membuat akun admin.", error);
  process.exitCode = 1;
});
