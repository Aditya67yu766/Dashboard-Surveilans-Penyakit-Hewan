import { NextResponse } from "next/server";
import { createReportLink, deleteReportSend, getInvestigation, listReportSends, recordReportSend } from "@/db/repository";
import { formatAttachmentSize, getEpidemiology, formatPercent, isImageAttachment, parseAttachments } from "@/lib/investigations";
import { getMailerStatus, MailError, sendMail, type MailAttachment } from "@/lib/mailer";
import {
  renderReportEmailHtml,
  renderReportEmailText,
  type ReportEmailData,
} from "@/lib/report-email";
import { buildReportPdf } from "@/lib/report-pdf";

export const dynamic = "force-dynamic";
// Pembuatan PDF dan pengiriman email bisa memakan waktu.
export const maxDuration = 60;

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("history") === "1") {
    const limit = Number(url.searchParams.get("limit") ?? "30");
    try {
      const items = await listReportSends(Number.isFinite(limit) ? limit : 30);
      return NextResponse.json({ items });
    } catch (error) {
      console.error("GET reports/send history error:", error);
      return NextResponse.json({ items: [] });
    }
  }
  return NextResponse.json(getMailerStatus());
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  const deleted = await deleteReportSend(id);
  if (!deleted) {
    return NextResponse.json({ error: "Riwayat pengiriman tidak ditemukan." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_RECIPIENTS = 10;

type SendPayload = {
  investigationId?: unknown;
  recipients?: unknown;
  subject?: unknown;
  message?: unknown;
  includeSummary?: unknown;
  includePdf?: unknown;
};

export async function POST(request: Request) {
  let logCtx: {
    investigationId: string;
    recipients: string[];
    subject: string;
    reportUrl: string;
    attachmentName?: string;
    provider: string;
  } | null = null;
  try {
    const body = (await request.json().catch(() => null)) as SendPayload | null;
    const investigationId = typeof body?.investigationId === "string" ? body.investigationId : "";
    if (!investigationId) {
      return NextResponse.json({ error: "Pilih laporan yang akan dikirim." }, { status: 400 });
    }

    const recipients = normalizeRecipients(body?.recipients);
    if (recipients.length === 0) {
      return NextResponse.json({ error: "Tambahkan minimal satu alamat email penerima." }, { status: 400 });
    }
    if (recipients.length > MAX_RECIPIENTS) {
      return NextResponse.json({ error: `Maksimal ${MAX_RECIPIENTS} penerima dalam satu pengiriman.` }, { status: 400 });
    }
    const invalid = recipients.filter((email) => !EMAIL_RE.test(email));
    if (invalid.length > 0) {
      return NextResponse.json({ error: `Alamat email tidak valid: ${invalid.join(", ")}.` }, { status: 400 });
    }

    const investigation = await getInvestigation(investigationId);
    if (!investigation) {
      return NextResponse.json({ error: "Investigasi tidak ditemukan." }, { status: 404 });
    }
    if (investigation.status !== "validated") {
      return NextResponse.json(
        { error: "Hanya laporan yang sudah tervalidasi yang dapat dikirim ke email." },
        { status: 409 },
      );
    }

    let shared = investigation;
    if (!shared.shareToken || shared.shareRevoked) {
      shared = await createReportLink(investigation.id);
    }
    if (!shared.shareToken) {
      return NextResponse.json({ error: "Gagal membuat tautan laporan." }, { status: 500 });
    }

    const baseUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      process.env.APP_URL ||
      new URL(request.url).origin
    ).replace(/\/+$/, "");
    const reportUrl = `${baseUrl}/laporan/${shared.shareToken}`;

    const diagnosis = text(
      investigation.fields.diagnosis_kerja || investigation.fields.penyakit_dicurigai_awal,
      "Investigasi penyakit hewan",
    );
    const autoSubject = `Laporan investigasi ${investigation.nomorFormulir} — ${diagnosis}`;
    const subject = clip(text(body?.subject, autoSubject), 180);
    const note = clip(typeof body?.message === "string" ? body.message.trim() : "", 2000);
    const includeSummary = body?.includeSummary !== false;
    const totals = getEpidemiology(investigation);

    const location =
      [investigation.fields.desa, investigation.fields.kecamatan, investigation.fields.kabupaten, investigation.fields.provinsi]
        .map((value) => text(value, ""))
        .filter(Boolean)
        .join(", ") || "Lokasi belum diisi";

    const details = {
      nomor: investigation.nomorFormulir,
      diagnosis,
      location,
      owner: text(investigation.fields.pemilik_nama, "—"),
      caseStatus: titleCase(text(investigation.fields.status_kasus, "—")),
      validatedAt: investigation.validatedAt
        ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date(investigation.validatedAt))
        : "—",
    };

    const lampiran = parseAttachments(investigation.fields.lampiran_foto).map((file) => ({
      name: file.name,
      sizeLabel: formatAttachmentSize(file.size),
      kind: isImageAttachment(file) ? ("image" as const) : ("pdf" as const),
    }));

    const emailData: ReportEmailData = {
      subject,
      note,
      details,
      includeSummary,
      attachments: lampiran,
      totals: {
        population: totals.population,
        sick: totals.sick,
        dead: totals.dead,
        cfr: formatPercent(totals.cfr),
        morbidity: formatPercent(totals.morbidity),
        r0: totals.r0 === null ? "-" : totals.r0.toFixed(2),
      },
    };

    const mailer = getMailerStatus();
    if (!mailer.configured) {
      await recordReportSend({
        investigationId: investigation.id,
        recipients,
        subject,
        outcome: "not_configured",
        provider: "none",
        reportUrl,
      }).catch((err) => console.error("recordReportSend not_configured:", err));
      return NextResponse.json({
        delivered: false,
        reason: "not_configured",
        recipients,
        reportUrl,
        subject,
        body: renderReportEmailText(emailData),
      });
    }

    const includePdf = body?.includePdf !== false;
    let attachments: MailAttachment[] | undefined;
    let attachmentName: string | undefined;
    if (includePdf) {
      const pdf = await buildReportPdf(investigation);
      attachmentName = `Laporan-${slug(investigation.nomorFormulir)}.pdf`;
      attachments = [
        {
          filename: attachmentName,
          content: Buffer.from(pdf),
          contentType: "application/pdf",
        },
      ];
    }

    logCtx = {
      investigationId: investigation.id,
      recipients,
      subject,
      reportUrl,
      attachmentName,
      provider: mailer.provider,
    };

    const result = await sendMail({
      to: recipients,
      subject,
      html: renderReportEmailHtml(emailData),
      text: renderReportEmailText(emailData),
      attachments,
    });

    await recordReportSend({
      investigationId: investigation.id,
      recipients,
      subject,
      outcome: "delivered",
      provider: result.provider,
      attachmentName: attachmentName ?? null,
      reportUrl,
    }).catch((err) => console.error("recordReportSend delivered:", err));

    return NextResponse.json({
      delivered: true,
      id: result.id,
      recipients,
      reportUrl,
      ...(attachmentName ? { attachment: attachmentName } : {}),
    });
  } catch (error) {
    if (logCtx) {
      const message = error instanceof Error ? error.message : "Terjadi kesalahan server saat mengirim email.";
      await recordReportSend({
        investigationId: logCtx.investigationId,
        recipients: logCtx.recipients,
        subject: logCtx.subject,
        outcome: "failed",
        provider: logCtx.provider,
        attachmentName: logCtx.attachmentName ?? null,
        reportUrl: logCtx.reportUrl,
        errorMessage: message,
      }).catch((err) => console.error("recordReportSend failed:", err));
    }
    if (error instanceof MailError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("API reports/send error:", error);
    return NextResponse.json({ error: "Terjadi kesalahan server saat mengirim email." }, { status: 500 });
  }
}

function normalizeRecipients(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const unique = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const email = item.trim().toLowerCase();
    if (email) unique.add(email);
  }
  return [...unique];
}

function text(value: unknown, fallback: string): string {
  if (Array.isArray(value)) {
    const joined = value.map((item) => String(item)).filter(Boolean).join(", ");
    return joined || fallback;
  }
  if (value === true) return "Ya";
  if (value === false || value === undefined || value === null || value === "") return fallback;
  return String(value);
}

function clip(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

function titleCase(value: string): string {
  if (!value || value === "—") return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function slug(value: string): string {
  const cleaned = value
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  return cleaned || "laporan";
}
