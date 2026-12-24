import { NextResponse } from "next/server";
import { addEmailRecipients, listEmailRecipients } from "@/db/repository";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_BATCH = 100;

export async function GET() {
  try {
    const items = await listEmailRecipients();
    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET email-recipients error:", error);
    return NextResponse.json({ error: "Daftar email penerima tidak dapat dimuat." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { emails?: unknown; email?: unknown } | null;
    const rawValues: unknown[] = [];
    if (Array.isArray(body?.emails)) rawValues.push(...body.emails);
    else if (typeof body?.emails === "string") rawValues.push(body.emails);
    if (typeof body?.email === "string") rawValues.push(body.email);

    const candidates = rawValues
      .flatMap((value) => (typeof value === "string" ? value.split(/[\s,;]+/) : []))
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);

    if (candidates.length === 0) {
      return NextResponse.json({ error: "Masukkan minimal satu alamat email." }, { status: 400 });
    }
    if (candidates.length > MAX_BATCH) {
      return NextResponse.json({ error: `Maksimal ${MAX_BATCH} email dapat ditambahkan sekaligus.` }, { status: 400 });
    }

    const invalid = [...new Set(candidates.filter((email) => !EMAIL_RE.test(email)))];
    const valid = [...new Set(candidates.filter((email) => EMAIL_RE.test(email)))];
    if (valid.length === 0) {
      return NextResponse.json(
        { error: invalid.length ? `Alamat email tidak valid: ${invalid.join(", ")}.` : "Masukkan minimal satu alamat email." },
        { status: 400 },
      );
    }

    const inserted = await addEmailRecipients(valid);
    const items = await listEmailRecipients();
    const addedSet = new Set(inserted.map((item) => item.email));
    return NextResponse.json(
      {
        items,
        added: [...addedSet],
        duplicates: valid.filter((email) => !addedSet.has(email)),
        invalid,
      },
      { status: inserted.length > 0 ? 201 : 200 },
    );
  } catch (error) {
    console.error("POST email-recipients error:", error);
    return NextResponse.json({ error: "Email penerima tidak dapat ditambahkan saat ini." }, { status: 500 });
  }
}
