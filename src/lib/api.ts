import { normalizeLegacyDates, type Investigation } from "@/lib/investigations";

export const INVESTIGATIONS_CHANGE_EVENT = "bvet-investigations-change";

async function parseJson<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  if (!response.ok) {
    throw new Error(data?.error ?? `Permintaan gagal (${response.status}).`);
  }
  return data as T;
}

export async function apiListInvestigations(): Promise<Investigation[]> {
  const investigations = await parseJson<Investigation[]>(await fetch("/api/investigations", { cache: "no-store" }));
  return investigations.map(normalizeLegacyDates);
}

export async function apiGetInvestigation(id: string): Promise<Investigation | null> {
  const response = await fetch(`/api/investigations/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (response.status === 404) return null;
  return normalizeLegacyDates(await parseJson<Investigation>(response));
}

export async function apiUpsertInvestigation(investigation: Investigation): Promise<Investigation> {
  return normalizeLegacyDates(
    await parseJson<Investigation>(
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
    ),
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

export type ReportSendInput = {
  investigationId: string;
  recipients: string[];
  subject?: string;
  message?: string;
  includeSummary?: boolean;
  includePdf?: boolean;
};

export type ReportSendResult = {
  delivered: boolean;
  id?: string;
  reason?: "not_configured";
  recipients: string[];
  reportUrl: string;
  subject?: string;
  body?: string;
  attachment?: string;
};

export type EmailDeliveryStatus = {
  configured: boolean;
  provider: "smtp" | "resend" | "none";
  sender: string;
  testMode: boolean;
};

export type ReportSendHistoryItem = {
  id: string;
  investigationId: string;
  nomorFormulir: string;
  diagnosis: string;
  recipients: string[];
  subject: string;
  outcome: "delivered" | "not_configured" | "failed";
  provider: string;
  attachmentName?: string;
  reportUrl: string;
  errorMessage?: string;
  createdAt: string;
};

export type EmailRecipient = {
  id: string;
  email: string;
  namaPenerima?: string | null;
  instansi?: string | null;
  createdAt: string;
};

export type AddEmailRecipientInput = {
  email: string;
  namaPenerima?: string | null;
  instansi?: string | null;
};

export type AddEmailRecipientsResult = {
  items: EmailRecipient[];
  added: string[];
  duplicates: string[];
  invalid: string[];
};

export async function apiListEmailRecipients(): Promise<EmailRecipient[]> {
  const data = await parseJson<{ items: EmailRecipient[] }>(
    await fetch("/api/email-recipients", { cache: "no-store" }),
  );
  return data.items;
}

export async function apiAddEmailRecipients(
  recipients: AddEmailRecipientInput[],
): Promise<AddEmailRecipientsResult> {
  return parseJson<AddEmailRecipientsResult>(
    await fetch("/api/email-recipients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipients }),
    }),
  );
}

export async function apiDeleteEmailRecipient(id: string): Promise<boolean> {
  const response = await fetch(`/api/email-recipients/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (response.status === 404) return false;
  await parseJson<{ ok: boolean }>(response);
  return true;
}

export async function apiGetEmailDeliveryStatus(): Promise<EmailDeliveryStatus> {
  return parseJson<EmailDeliveryStatus>(
    await fetch("/api/reports/send", { cache: "no-store" }),
  );
}

export async function apiGetReportSendHistory(limit = 30): Promise<ReportSendHistoryItem[]> {
  const data = await parseJson<{ items: ReportSendHistoryItem[] }>(
    await fetch(`/api/reports/send?history=1&limit=${limit}`, { cache: "no-store" }),
  );
  return data.items;
}

export async function apiDeleteReportSend(id: string): Promise<boolean> {
  const response = await fetch(`/api/reports/send?history=1&id=${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!response.ok) return false;
  const data = await response.json().catch(() => null);
  if (data && typeof data === "object" && "ok" in data && data.ok !== true) return false;
  return true;
}

export async function apiSendReport(input: ReportSendInput): Promise<ReportSendResult> {
  return parseJson<ReportSendResult>(
    await fetch("/api/reports/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
}

export async function apiGetPublicReport(token: string): Promise<Investigation | null> {
  const response = await fetch(`/api/reports/${encodeURIComponent(token)}`, { cache: "no-store" });
  if (response.status === 404) return null;
  return normalizeLegacyDates(await parseJson<Investigation>(response));
}

export function notifyInvestigationsChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(INVESTIGATIONS_CHANGE_EVENT));
}
