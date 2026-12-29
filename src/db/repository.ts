import { randomBytes, randomUUID } from "node:crypto";
import { unstable_cache, revalidateTag } from "next/cache";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "./index";
import { caseCalculations, emailRecipients, investigations, investigationTables, reportLinks, reportSends } from "./schema";
import {
  getEpidemiology,
  getSpeciesCalculations,
  getTotals,
  type FieldValue,
  type FormRow,
  type Investigation,
} from "@/lib/investigations";

type InvestigationRow = typeof investigations.$inferSelect;
type TableRow = typeof investigationTables.$inferSelect;
type ReportLinkRow = typeof reportLinks.$inferSelect;

const STATUSES = new Set(["draft", "validated", "archived"]);

export class RepositoryError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "RepositoryError";
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function toIso(value: Date | null | undefined): string | undefined {
  return value ? new Date(value).toISOString() : undefined;
}

function numeric(value: number | null | undefined): string | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return value.toFixed(4);
}

type ShareInfo = Pick<Investigation, "shareToken" | "shareExpiresAt" | "shareRevoked" | "viewCount" | "shareLastViewedAt">;

function shareFrom(links: ReportLinkRow[]): ShareInfo {
  const sorted = [...links].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const now = Date.now();
  const active = sorted.find((link) => !link.isRevoked && link.expiresAt.getTime() > now);
  const chosen = active ?? sorted[0];
  if (!chosen) {
    return { shareToken: undefined, shareExpiresAt: undefined, shareRevoked: true, viewCount: 0, shareLastViewedAt: undefined };
  }
  return {
    shareToken: chosen.token,
    shareExpiresAt: toIso(chosen.expiresAt),
    shareRevoked: !active,
    viewCount: chosen.viewCount,
    shareLastViewedAt: toIso(chosen.lastViewedAt),
  };
}

const INVESTIGATIONS_CACHE_TAG = "investigations";
// Cache lebih lama aman karena setiap simpan/hapus/link langsung menginvalidasi tag ini.
const INVESTIGATIONS_CACHE_SECONDS = 300;

function invalidateInvestigationsCache(): void {
  try {
    // expire: 0 memaksa request berikutnya membaca data terbaru setelah simpan/hapus.
    revalidateTag(INVESTIGATIONS_CACHE_TAG, { expire: 0 });
  } catch (error) {
    console.error("Gagal merevalidasi cache investigasi:", error);
  }
}

function stripLargeAttachments(fields: Record<string, FieldValue>): Record<string, FieldValue> {
  if (!("lampiran_foto" in fields)) return fields;
  // Lampiran disimpan sebagai data URL base64 di dalam JSON fields. Daftar,
  // dashboard, dan notifikasi tidak membutuhkannya; detail tetap memuat penuh.
  const rest = { ...fields };
  delete rest.lampiran_foto;
  return rest;
}

function rowToInvestigation(
  row: InvestigationRow,
  tables: Record<string, FormRow[]>,
  share: ShareInfo,
  options: { lean?: boolean } = {},
): Investigation {
  const fields = (row.fields ?? {}) as Record<string, FieldValue>;
  return {
    id: row.id,
    nomorFormulir: row.formNumber,
    status: (STATUSES.has(row.status) ? row.status : "draft") as Investigation["status"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    validatedAt: toIso(row.validatedAt),
    fields: options.lean ? stripLargeAttachments(fields) : fields,
    tables,
    ...share,
  };
}

function groupTables(rows: TableRow[]): Map<string, Record<string, FormRow[]>> {
  const byInvestigation = new Map<string, Record<string, FormRow[]>>();
  for (const row of rows) {
    const existing = byInvestigation.get(row.investigationId) ?? {};
    existing[row.tableKey] = (row.rows as FormRow[]) ?? [];
    byInvestigation.set(row.investigationId, existing);
  }
  return byInvestigation;
}

async function fetchInvestigationsList(): Promise<Investigation[]> {
  const [investigationRows, tableRows, linkRows] = await Promise.all([
    // Lampiran base64 (lampiran_foto) tidak dibutuhkan daftar/dashboard; buang di
    // sisi database agar payload JSONB besar tidak ikut terkirim lewat jaringan.
    db
      .select({
        id: investigations.id,
        formNumber: investigations.formNumber,
        status: investigations.status,
        fields: sql<Record<string, FieldValue>>`coalesce(${investigations.fields}, '{}'::jsonb) - 'lampiran_foto'`,
        createdBy: investigations.createdBy,
        createdAt: investigations.createdAt,
        updatedAt: investigations.updatedAt,
        validatedAt: investigations.validatedAt,
      })
      .from(investigations)
      .orderBy(sql`${investigations.updatedAt} desc`),
    db.select().from(investigationTables),
    db
      .select({
        id: reportLinks.id,
        investigationId: reportLinks.investigationId,
        token: reportLinks.token,
        expiresAt: reportLinks.expiresAt,
        createdBy: reportLinks.createdBy,
        createdAt: reportLinks.createdAt,
        viewCount: reportLinks.viewCount,
        lastViewedAt: reportLinks.lastViewedAt,
        isRevoked: reportLinks.isRevoked,
      })
      .from(reportLinks),
  ]);
  const tablesByInvestigation = groupTables(tableRows);
  const linksByInvestigation = new Map<string, ReportLinkRow[]>();
  for (const link of linkRows) {
    const existing = linksByInvestigation.get(link.investigationId) ?? [];
    existing.push(link);
    linksByInvestigation.set(link.investigationId, existing);
  }
  return investigationRows.map((row) =>
    rowToInvestigation(
      row as InvestigationRow,
      tablesByInvestigation.get(row.id) ?? {},
      shareFrom(linksByInvestigation.get(row.id) ?? []),
      { lean: true },
    ),
  );
}

const getCachedInvestigationsList = unstable_cache(
  fetchInvestigationsList,
  ["investigations-list-v1"],
  { tags: [INVESTIGATIONS_CACHE_TAG], revalidate: INVESTIGATIONS_CACHE_SECONDS },
);

/**
 * Daftar investigasi untuk dashboard, arsip, analitik, dan notifikasi.
 * Hasil di-cache lintas request (dan diinvalidasi saat ada perubahan data)
 * serta tidak menyertakan lampiran base64 yang besar.
 */
export function listInvestigations(): Promise<Investigation[]> {
  return getCachedInvestigationsList();
}

async function fetchInvestigation(id: string): Promise<Investigation | null> {
  if (!isUuid(id)) return null;
  const [investigationRows, tableRows, links] = await Promise.all([
    db.select().from(investigations).where(eq(investigations.id, id)).limit(1),
    db.select().from(investigationTables).where(eq(investigationTables.investigationId, id)),
    db.select().from(reportLinks).where(eq(reportLinks.investigationId, id)),
  ]);
  const row = investigationRows[0];
  if (!row) return null;
  const tables: Record<string, FormRow[]> = {};
  for (const tableRow of tableRows) tables[tableRow.tableKey] = (tableRow.rows as FormRow[]) ?? [];
  return rowToInvestigation(row, tables, shareFrom(links));
}

const getCachedInvestigation = unstable_cache(
  fetchInvestigation,
  ["investigation-detail-v1"],
  { tags: [INVESTIGATIONS_CACHE_TAG], revalidate: INVESTIGATIONS_CACHE_SECONDS },
);

export async function getInvestigation(id: string): Promise<Investigation | null> {
  if (!isUuid(id)) return null;
  return getCachedInvestigation(id);
}

/** Baca langsung dari database tanpa cache untuk halaman edit/lanjutkan draft. */
export async function getInvestigationFresh(id: string): Promise<Investigation | null> {
  if (!isUuid(id)) return null;
  return fetchInvestigation(id);
}

export type UpsertInvestigationInput = {
  id?: string;
  nomorFormulir: string;
  status: string;
  fields: Record<string, FieldValue>;
  tables: Record<string, FormRow[]>;
  validatedAt?: string | null;
  createdAt?: string | null;
};

function assertValidInput(input: UpsertInvestigationInput): asserts input is UpsertInvestigationInput & { status: Investigation["status"] } {
  if (!input || typeof input !== "object") throw new RepositoryError("Body tidak valid.", 400);
  if (typeof input.nomorFormulir !== "string" || input.nomorFormulir.trim() === "") {
    throw new RepositoryError("nomorFormulir wajib diisi.", 400);
  }
  if (input.nomorFormulir.length > 32) throw new RepositoryError("nomorFormulir maksimal 32 karakter.", 400);
  if (typeof input.status !== "string" || !STATUSES.has(input.status)) {
    throw new RepositoryError("status harus draft, validated, atau archived.", 400);
  }
  if (!input.fields || typeof input.fields !== "object" || Array.isArray(input.fields)) {
    throw new RepositoryError("fields harus berupa objek.", 400);
  }
  if (!input.tables || typeof input.tables !== "object" || Array.isArray(input.tables)) {
    throw new RepositoryError("tables harus berupa objek.", 400);
  }
  for (const [key, rows] of Object.entries(input.tables)) {
    if (!Array.isArray(rows)) throw new RepositoryError(`tables.${key} harus berupa array baris.`, 400);
  }
  if (input.id !== undefined && !isUuid(input.id)) throw new RepositoryError("id harus berupa UUID.", 400);
}

function parseDate(value: string | null | undefined, label: string): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new RepositoryError(`${label} tidak valid.`, 400);
  return date;
}

async function recomputeCaseCalculations(investigation: Investigation): Promise<void> {
  const totals = getTotals(investigation);
  const epidemiology = getEpidemiology(investigation);
  const values = {
    morbidityPct: numeric(totals.morbidity),
    mortalityPct: numeric(totals.mortality),
    cfrPct: numeric(totals.cfr),
    perSpeciesJson: getSpeciesCalculations(investigation),
    r0Estimate: numeric(epidemiology.r0),
    sirDataJson: epidemiology.sir,
    peakInfected: epidemiology.peak,
    peakDateEstimate: null,
    calculatedAt: new Date(),
  };
  await db
    .insert(caseCalculations)
    .values({ investigationId: investigation.id, ...values })
    .onConflictDoUpdate({ target: caseCalculations.investigationId, set: values });
}

export async function upsertInvestigation(input: UpsertInvestigationInput, idOverride?: string): Promise<Investigation> {
  assertValidInput(input);
  const id = idOverride ?? input.id ?? randomUUID();
  if (!isUuid(id)) throw new RepositoryError("id harus berupa UUID.", 400);

  const now = new Date();
  const validatedAt = parseDate(input.validatedAt, "validatedAt");
  const createdAt = parseDate(input.createdAt, "createdAt") ?? now;

  let savedRow: InvestigationRow;
  try {
    const [row] = await db
      .insert(investigations)
      .values({
        id,
        formNumber: input.nomorFormulir.trim(),
        status: input.status,
        fields: input.fields,
        createdAt,
        updatedAt: now,
        validatedAt,
      })
      .onConflictDoUpdate({
        target: investigations.id,
        set: {
          formNumber: input.nomorFormulir.trim(),
          status: input.status,
          fields: input.fields,
          updatedAt: now,
          validatedAt,
        },
      })
      .returning();
    if (!row) throw new RepositoryError("Gagal menyimpan investigasi.", 500);
    savedRow = row;
  } catch (error) {
    if (error instanceof RepositoryError) throw error;
    if (isUniqueViolation(error)) throw new RepositoryError("nomorFormulir sudah digunakan investigasi lain.", 409);
    throw error;
  }

  // Ganti baris tabel: upsert baris baru, lalu hapus kunci tabel yang tidak lagi ada.
  const tableEntries = Object.entries(input.tables);
  const tables: Record<string, FormRow[]> = {};
  for (const [tableKey, rows] of tableEntries) tables[tableKey] = rows;

  const tableWrite = (async () => {
    if (tableEntries.length > 0) {
      await db
        .insert(investigationTables)
        .values(tableEntries.map(([tableKey, rows]) => ({ investigationId: id, tableKey, rows })))
        .onConflictDoUpdate({
          target: [investigationTables.investigationId, investigationTables.tableKey],
          set: { rows: sql`excluded.rows` },
        });
    }
    const keys = tableEntries.map(([tableKey]) => tableKey);
    if (keys.length > 0) {
      await db.execute(sql`
        delete from investigation_tables
        where investigation_id = ${id}
          and table_key not in (${sql.join(keys.map((key) => sql`${key}`), sql`, `)})
      `);
    } else {
      await db.delete(investigationTables).where(eq(investigationTables.investigationId, id));
    }
  })();

  const linksPromise = db.select().from(reportLinks).where(eq(reportLinks.investigationId, id));
  const calculationInput = rowToInvestigation(savedRow, tables, {
    shareToken: undefined,
    shareExpiresAt: undefined,
    shareRevoked: true,
    viewCount: 0,
    shareLastViewedAt: undefined,
  });

  // Tulis tabel, baca link laporan, dan hitung ulang agregat secara paralel
  // agar simpan hanya menunggu satu gelombang query ke database.
  await Promise.all([tableWrite, linksPromise, recomputeCaseCalculations(calculationInput)]);
  const links = await linksPromise;

  invalidateInvestigationsCache();
  return rowToInvestigation(savedRow, tables, shareFrom(links));
}

export async function deleteInvestigation(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const result = await db.delete(investigations).where(eq(investigations.id, id)).returning({ id: investigations.id });
  if (result.length > 0) invalidateInvestigationsCache();
  return result.length > 0;
}

export async function createReportLink(investigationId: string): Promise<Investigation> {
  if (!isUuid(investigationId)) throw new RepositoryError("Investigasi tidak ditemukan.", 404);
  const investigation = await fetchInvestigation(investigationId);
  if (!investigation) throw new RepositoryError("Investigasi tidak ditemukan.", 404);
  if (investigation.status !== "validated") {
    throw new RepositoryError("Link laporan hanya dapat dibuat setelah laporan tervalidasi.", 409);
  }
  const token = randomBytes(24).toString("base64url").slice(0, 32);
  const [created] = await db
    .insert(reportLinks)
    .values({
      investigationId,
      token,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    })
    .returning();
  if (!created) throw new RepositoryError("Gagal membuat link laporan.", 500);
  invalidateInvestigationsCache();
  // Link baru selalu menjadi link aktif terbaru, jadi tidak perlu memuat ulang seluruh data.
  return { ...investigation, ...shareFrom([created]) };
}

export async function revokeReportLinks(investigationId: string): Promise<Investigation> {
  if (!isUuid(investigationId)) throw new RepositoryError("Investigasi tidak ditemukan.", 404);
  const investigation = await fetchInvestigation(investigationId);
  if (!investigation) throw new RepositoryError("Investigasi tidak ditemukan.", 404);
  const revoked = await db
    .update(reportLinks)
    .set({ isRevoked: true })
    .where(eq(reportLinks.investigationId, investigationId))
    .returning();
  invalidateInvestigationsCache();
  return { ...investigation, ...shareFrom(revoked) };
}

export async function getPublicReport(token: string): Promise<Investigation | null> {
  const [link] = await db.select().from(reportLinks).where(eq(reportLinks.token, token)).limit(1);
  if (!link || link.isRevoked || link.expiresAt.getTime() <= Date.now()) return null;
  const investigation = await getInvestigation(link.investigationId);
  if (!investigation || investigation.status !== "validated") return null;
  const [updatedLink] = await db
    .update(reportLinks)
    .set({ viewCount: sql`${reportLinks.viewCount} + 1`, lastViewedAt: new Date() })
    .where(eq(reportLinks.id, link.id))
    .returning();
  const share = shareFrom([updatedLink ?? link]);
  return { ...investigation, ...share };
}

type EmailRecipientRow = typeof emailRecipients.$inferSelect;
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

const EMAIL_RECIPIENTS_CACHE_TAG = "email-recipients";
const EMAIL_RECIPIENTS_CACHE_SECONDS = 300;

function rowToEmailRecipient(row: EmailRecipientRow): EmailRecipient {
  return {
    id: row.id,
    email: row.email,
    namaPenerima: row.namaPenerima ?? null,
    instansi: row.instansi ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function invalidateEmailRecipientsCache(): void {
  try {
    revalidateTag(EMAIL_RECIPIENTS_CACHE_TAG, { expire: 0 });
  } catch (error) {
    console.error("Gagal merevalidasi cache email penerima:", error);
  }
}

async function fetchEmailRecipients(): Promise<EmailRecipient[]> {
  const rows = await db.select().from(emailRecipients).orderBy(asc(emailRecipients.email));
  return rows.map(rowToEmailRecipient);
}

const getCachedEmailRecipients = unstable_cache(
  fetchEmailRecipients,
  ["email-recipients-list-v1"],
  { tags: [EMAIL_RECIPIENTS_CACHE_TAG], revalidate: EMAIL_RECIPIENTS_CACHE_SECONDS },
);

export function listEmailRecipients(): Promise<EmailRecipient[]> {
  return getCachedEmailRecipients();
}

export async function addEmailRecipients(
  recipients: AddEmailRecipientInput[],
): Promise<EmailRecipient[]> {
  const seen = new Set<string>();
  const rows: Array<{ email: string; namaPenerima: string | null; instansi: string | null }> = [];
  for (const recipient of recipients) {
    const email = recipient.email.trim().toLowerCase();
    if (!email || seen.has(email)) continue;
    seen.add(email);
    rows.push({
      email,
      namaPenerima: recipient.namaPenerima?.trim() || null,
      instansi: recipient.instansi?.trim() || null,
    });
  }
  if (rows.length === 0) return [];
  const inserted = await db
    .insert(emailRecipients)
    .values(rows)
    .onConflictDoNothing({ target: emailRecipients.email })
    .returning();
  if (inserted.length > 0) invalidateEmailRecipientsCache();
  return inserted.map(rowToEmailRecipient);
}

export async function deleteEmailRecipient(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const result = await db
    .delete(emailRecipients)
    .where(eq(emailRecipients.id, id))
    .returning({ id: emailRecipients.id });
  if (result.length > 0) invalidateEmailRecipientsCache();
  return result.length > 0;
}

export type ReportSendOutcome = "delivered" | "not_configured" | "failed";

export type ReportSendRecord = {
  id: string;
  investigationId: string;
  nomorFormulir: string;
  diagnosis: string;
  recipients: string[];
  subject: string;
  outcome: ReportSendOutcome;
  provider: string;
  attachmentName?: string;
  reportUrl: string;
  errorMessage?: string;
  createdAt: string;
};

export async function recordReportSend(input: {
  investigationId: string;
  recipients: string[];
  subject: string;
  outcome: ReportSendOutcome;
  provider: string;
  attachmentName?: string | null;
  reportUrl: string;
  errorMessage?: string | null;
}): Promise<void> {
  await db.insert(reportSends).values({
    investigationId: input.investigationId,
    recipients: input.recipients,
    subject: input.subject,
    outcome: input.outcome,
    provider: input.provider,
    attachmentName: input.attachmentName ?? null,
    reportUrl: input.reportUrl,
    errorMessage: input.errorMessage ?? null,
  });
}

export async function deleteReportSend(id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const result = await db.delete(reportSends).where(eq(reportSends.id, id)).returning({ id: reportSends.id });
  return result.length > 0;
}

export async function listReportSends(limit = 30): Promise<ReportSendRecord[]> {
  const safeLimit = Math.min(Math.max(Math.round(limit), 1), 100);
  const rows = await db
    .select({
      id: reportSends.id,
      investigationId: reportSends.investigationId,
      recipients: reportSends.recipients,
      subject: reportSends.subject,
      outcome: reportSends.outcome,
      provider: reportSends.provider,
      attachmentName: reportSends.attachmentName,
      reportUrl: reportSends.reportUrl,
      errorMessage: reportSends.errorMessage,
      createdAt: reportSends.createdAt,
      formNumber: investigations.formNumber,
      fields: sql<Record<string, FieldValue> | null>`coalesce(${investigations.fields}, '{}'::jsonb) - 'lampiran_foto'`,
    })
    .from(reportSends)
    .leftJoin(investigations, eq(reportSends.investigationId, investigations.id))
    .orderBy(desc(reportSends.createdAt))
    .limit(safeLimit);

  return rows.map((row) => {
    const fields = (row.fields ?? {}) as Record<string, FieldValue>;
    const diagnosisRaw = fields.diagnosis_kerja || fields.penyakit_dicurigai_awal;
    const diagnosis = Array.isArray(diagnosisRaw)
      ? diagnosisRaw.join(", ")
      : diagnosisRaw
        ? String(diagnosisRaw)
        : "Investigasi penyakit hewan";
    return {
      id: row.id,
      investigationId: row.investigationId,
      nomorFormulir: row.formNumber ?? "—",
      diagnosis,
      recipients: (row.recipients as string[]) ?? [],
      subject: row.subject,
      outcome: row.outcome as ReportSendOutcome,
      provider: row.provider,
      attachmentName: row.attachmentName ?? undefined,
      reportUrl: row.reportUrl,
      errorMessage: row.errorMessage ?? undefined,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "23505";
}
