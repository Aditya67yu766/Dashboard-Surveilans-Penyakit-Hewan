import { compare, hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { auth } from "../../../../../auth";
import { db } from "@/db";
import { users } from "@/db/schema";

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user.id) {
    return NextResponse.json({ error: "Sesi login tidak valid." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }
  if (
    !body
    || typeof body !== "object"
    || !("name" in body)
    || !("email" in body)
    || !("currentPassword" in body)
  ) {
    return NextResponse.json({ error: "Data profil belum lengkap." }, { status: 400 });
  }

  const { name, email, currentPassword } = body;
  const newPassword = "newPassword" in body ? body.newPassword : "";
  if (
    typeof name !== "string"
    || typeof email !== "string"
    || typeof currentPassword !== "string"
    || typeof newPassword !== "string"
  ) {
    return NextResponse.json({ error: "Format data profil tidak valid." }, { status: 400 });
  }

  const normalizedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedName || normalizedName.length > 160) {
    return NextResponse.json({ error: "Nama wajib diisi dan maksimal 160 karakter." }, { status: 400 });
  }
  if (normalizedEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return NextResponse.json({ error: "Alamat email tidak valid." }, { status: 400 });
  }
  if (newPassword && newPassword.length < 12) {
    return NextResponse.json({ error: "Kata sandi baru minimal 12 karakter." }, { status: 400 });
  }
  if (newPassword && newPassword === currentPassword) {
    return NextResponse.json({ error: "Kata sandi baru harus berbeda." }, { status: 400 });
  }

  const [user] = await db.select().from(users).where(eq(users.id, session.user.id)).limit(1);
  if (!user || !user.isActive || !(await compare(currentPassword, user.passwordHash))) {
    return NextResponse.json({ error: "Kata sandi saat ini tidak sesuai." }, { status: 400 });
  }

  const [existingEmail] = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existingEmail && existingEmail.id !== user.id) {
    return NextResponse.json({ error: "Email tersebut sudah digunakan akun lain." }, { status: 409 });
  }

  const values = {
    name: normalizedName,
    email: normalizedEmail,
    updatedAt: new Date(),
    ...(newPassword ? { passwordHash: await hash(newPassword, 12) } : {}),
  };
  try {
    await db.update(users).set(values).where(eq(users.id, user.id));
  } catch (error) {
    if (isUniqueConstraintViolation(error)) {
      return NextResponse.json({ error: "Email tersebut sudah digunakan akun lain." }, { status: 409 });
    }
    console.error("API account profile update error:", error);
    return NextResponse.json({ error: "Profil tidak dapat diperbarui saat ini." }, { status: 500 });
  }

  return NextResponse.json({ profile: { name: normalizedName, email: normalizedEmail } });
}

function isUniqueConstraintViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if ("code" in error && error.code === "23505") return true;
  if (!("cause" in error) || !error.cause || typeof error.cause !== "object") return false;
  return "code" in error.cause && error.cause.code === "23505";
}
