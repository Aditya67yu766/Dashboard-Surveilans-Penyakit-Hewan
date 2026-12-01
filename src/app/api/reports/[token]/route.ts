import { NextResponse } from "next/server";
import { getPublicReport } from "@/db/repository";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const report = await getPublicReport(token);
    if (!report) return NextResponse.json({ error: "Laporan tidak tersedia." }, { status: 404 });
    return NextResponse.json(report);
  } catch (error) {
    console.error("API reports/[token] error:", error);
    return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500 });
  }
}
