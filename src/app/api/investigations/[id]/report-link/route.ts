import { NextResponse } from "next/server";
import { createReportLink, RepositoryError, revokeReportLinks } from "@/db/repository";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const investigation = await createReportLink(id);
    return NextResponse.json(investigation, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const investigation = await revokeReportLinks(id);
    return NextResponse.json(investigation);
  } catch (error) {
    return errorResponse(error);
  }
}

function errorResponse(error: unknown) {
  if (error instanceof RepositoryError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("API report-link error:", error);
  return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
}
