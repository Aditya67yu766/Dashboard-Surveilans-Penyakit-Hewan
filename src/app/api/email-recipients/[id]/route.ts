import { NextResponse } from "next/server";
import { deleteEmailRecipient } from "@/db/repository";

export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const deleted = await deleteEmailRecipient(id);
    if (!deleted) {
      return NextResponse.json({ error: "Email penerima tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE email-recipients error:", error);
    return NextResponse.json({ error: "Email penerima tidak dapat dihapus saat ini." }, { status: 500 });
  }
}
