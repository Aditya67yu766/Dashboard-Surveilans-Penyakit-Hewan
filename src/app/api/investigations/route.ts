import { NextResponse } from "next/server";
import { listInvestigations, RepositoryError, upsertInvestigation, type UpsertInvestigationInput } from "@/db/repository";

export const dynamic = "force-dynamic";
// Daftar memuat seluruh investigasi + tabel formulir (payload besar).
export const maxDuration = 60;

export async function GET() {
  try {
    const data = await listInvestigations();
    return NextResponse.json(data);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as UpsertInvestigationInput;
    const created = await upsertInvestigation(body);
    return NextResponse.json(created, { status: 201 });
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
  console.error("API investigations error:", error);
  return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
}
