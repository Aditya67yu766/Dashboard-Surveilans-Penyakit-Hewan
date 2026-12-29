import { normalizeLegacyDates, type Investigation } from "@/lib/investigations";
import { getInvestigationFresh } from "@/db/repository";
import { InvestigationForm } from "./investigation-form";

export const dynamic = "force-dynamic";

function firstParam(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : null;
}

export default async function NewInvestigationPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const existingId = firstParam(params.id);
  const sectionParam = firstParam(params.section);

  let initialInvestigation: Investigation | null = null;
  let initialError: string | null = null;

  if (existingId) {
    try {
      const loaded = await getInvestigationFresh(existingId);
      initialInvestigation = loaded ? normalizeLegacyDates(loaded) : null;
      if (!initialInvestigation) {
        initialError = "Investigasi tidak ditemukan atau sudah dihapus.";
      }
    } catch (error) {
      console.error("Gagal memuat draft investigasi:", error);
      initialError = "Draft investigasi belum dapat dimuat. Coba muat ulang halaman.";
    }
  }

  return (
    <InvestigationForm
      key={existingId ?? "baru"}
      existingId={existingId}
      initialInvestigation={initialInvestigation}
      initialError={initialError}
      sectionParam={sectionParam}
    />
  );
}
