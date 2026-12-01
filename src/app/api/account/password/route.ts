import { hash, compare } from "bcryptjs";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { auth } from "../../../../../auth";
import { db } from "@/db";
import { users } from "@/db/schema";

export async function POST(request: Request) {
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
  if (!body || typeof body !== "object" || !("currentPassword" in body) || !("newPassword" in body)) {
    return NextResponse.json({ error: "Data perubahan kata sandi tidak lengkap." }, { status: 400 });
  }
  const currentPassword = body.currentPassword;
  const newPassword = body.newPassword;
  if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
    return NextResponse.json({ error: "Format kata sandi tidak valid." }, { status: 400 });
  }
  if (newPassword.length < 12) {
    return NextResponse.json({ error: "Kata sandi baru minimal 12 karakter." }, { status: 400 });
  }
  if (currentPassword === newPassword) {
    return NextResponse.json({ error: "Kata sandi baru harus berbeda." }, { status: 400 });
  }

  const [user] = await db.select().from(users).where(eq(users.id, session.user.id)).limit(1);
  if (!user || !user.isActive || !(await compare(currentPassword, user.passwordHash))) {
    return NextResponse.json({ error: "Kata sandi saat ini tidak sesuai." }, { status: 400 });
  }

  const passwordHash = await hash(newPassword, 12);
  await db.update(users).set({
    passwordHash,
    mustChangePassword: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    updatedAt: new Date(),
  }).where(eq(users.id, user.id));

  return NextResponse.json({ success: true });
}
