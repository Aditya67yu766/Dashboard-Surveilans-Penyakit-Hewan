import { NextResponse } from "next/server";
import { deleteInvestigation, getInvestigationFresh, RepositoryError, upsertInvestigation, type UpsertInvestigationInput } from "@/db/repository";

export const dynamic = "force-dynamic";
// Simpan/validasi mengirim payload besar dan menulis banyak baris;
// beri waktu lebih dari batas default Vercel agar tidak 504.
export const maxDuration = 60;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const investigation = await getInvestigationFresh(id);
    if (!investigation) return NextResponse.json({ error: "Investigasi tidak ditemukan." }, { status: 404 });
    return NextResponse.json(investigation);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = (await request.json()) as UpsertInvestigationInput;
    const saved = await upsertInvestigation(body, id);
    return NextResponse.json(saved);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const removed = await deleteInvestigation(id);
    if (!removed) return NextResponse.json({ error: "Investigasi tidak ditemukan." }, { status: 404 });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return errorResponse(error);
  }
}

function errorResponse(error: unknown) {
  if (error instanceof RepositoryError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof SyntaxError) {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }
  console.error("API investigations/[id] error:", error);
  return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
}
