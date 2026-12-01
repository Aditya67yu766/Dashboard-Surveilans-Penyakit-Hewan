import type { Investigation } from "@/lib/investigations";

export const INVESTIGATIONS_CHANGE_EVENT = "bvet-investigations-change";

async function parseJson<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) {
    throw new Error(data?.error ?? `Permintaan gagal (${response.status}).`);
  }
  return data as T;
}

export async function apiListInvestigations(): Promise<Investigation[]> {
  return parseJson<Investigation[]>(await fetch("/api/investigations", { cache: "no-store" }));
}

export async function apiGetInvestigation(id: string): Promise<Investigation | null> {
  const response = await fetch(`/api/investigations/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (response.status === 404) return null;
  return parseJson<Investigation>(response);
}

export async function apiUpsertInvestigation(investigation: Investigation): Promise<Investigation> {
  return parseJson<Investigation>(
    await fetch(`/api/investigations/${encodeURIComponent(investigation.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: investigation.id,
        nomorFormulir: investigation.nomorFormulir,
        status: investigation.status,
        fields: investigation.fields,
        tables: investigation.tables,
        validatedAt: investigation.validatedAt ?? null,
        createdAt: investigation.createdAt,
      }),
    }),
  );
}

export async function apiDeleteInvestigation(id: string): Promise<void> {
  const response = await fetch(`/api/investigations/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!response.ok && response.status !== 404) await parseJson(response);
}

export async function apiCreateReportLink(id: string): Promise<Investigation> {
  return parseJson<Investigation>(await fetch(`/api/investigations/${encodeURIComponent(id)}/report-link`, { method: "POST" }));
}

export async function apiRevokeReportLink(id: string): Promise<Investigation> {
  return parseJson<Investigation>(await fetch(`/api/investigations/${encodeURIComponent(id)}/report-link`, { method: "PATCH" }));
}

export async function apiGetPublicReport(token: string): Promise<Investigation | null> {
  const response = await fetch(`/api/reports/${encodeURIComponent(token)}`, { cache: "no-store" });
  if (response.status === 404) return null;
  return parseJson<Investigation>(response);
}

export function notifyInvestigationsChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(INVESTIGATIONS_CHANGE_EVENT));
}
