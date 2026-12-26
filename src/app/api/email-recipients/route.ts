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

type RawRecipient = {
  email?: unknown;
  namaPenerima?: unknown;
  instansi?: unknown;
};

function normalizeRecipients(body: unknown): RawRecipient[] {
  const raw: RawRecipient[] = [];
  if (!body || typeof body !== "object") return raw;
  const obj = body as Record<string, unknown>;

  if (Array.isArray(obj.recipients)) {
    raw.push(...obj.recipients);
  } else if (Array.isArray(obj.emails)) {
    raw.push(...obj.emails.map((email) => ({ email })));
  } else if (typeof obj.emails === "string") {
    raw.push({ email: obj.emails });
  } else if (typeof obj.email === "string") {
    raw.push({ email: obj.email });
  }
  return raw;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const rawRecipients = normalizeRecipients(body);

    if (rawRecipients.length === 0) {
      return NextResponse.json({ error: "Masukkan minimal satu alamat email." }, { status: 400 });
    }
    if (rawRecipients.length > MAX_BATCH) {
      return NextResponse.json({ error: `Maksimal ${MAX_BATCH} email dapat ditambahkan sekaligus.` }, { status: 400 });
    }

    const recipients: Array<{ email: string; namaPenerima?: string | null; instansi?: string | null }> = [];
    const invalid: string[] = [];

    for (const raw of rawRecipients) {
      const email = typeof raw.email === "string" ? raw.email.trim().toLowerCase() : "";
      if (!EMAIL_RE.test(email)) {
        invalid.push(email || String(raw.email ?? ""));
        continue;
      }
      const namaPenerima =
        typeof raw.namaPenerima === "string" ? raw.namaPenerima.trim() || null : null;
      const instansi =
        typeof raw.instansi === "string" ? raw.instansi.trim() || null : null;
      recipients.push({ email, namaPenerima, instansi });
    }

    if (recipients.length === 0) {
      return NextResponse.json(
        { error: invalid.length ? `Alamat email tidak valid: ${[...new Set(invalid)].join(", ")}.` : "Masukkan minimal satu alamat email." },
        { status: 400 },
      );
    }

    const inserted = await addEmailRecipients(recipients);
    const items = await listEmailRecipients();
    const addedSet = new Set(inserted.map((item) => item.email));
    return NextResponse.json(
      {
        items,
        added: inserted.map((item) => item.email),
        duplicates: recipients.filter((item) => !addedSet.has(item.email)).map((item) => item.email),
        invalid: [...new Set(invalid)],
      },
      { status: inserted.length > 0 ? 201 : 200 },
    );
  } catch (error) {
    console.error("POST email-recipients error:", error);
    return NextResponse.json({ error: "Email penerima tidak dapat ditambahkan saat ini." }, { status: 500 });
  }
}
