export type ReportEmailData = {
  subject: string;
  note: string;
  details: {
    nomor: string;
    diagnosis: string;
    location: string;
    owner: string;
    caseStatus: string;
    validatedAt: string;
  };
  includeSummary: boolean;
  attachments?: { name: string; sizeLabel: string; kind: "image" | "pdf" }[];
  totals: {
    population: number;
    sick: number;
    dead: number;
    cfr: string;
    morbidity: string;
    r0: string;
  };
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("id-ID").format(value);
}

export function renderReportEmailText(data: ReportEmailData): string {
  const lines = [
    "BALAI VETERINER LAMPUNG",
    "Laporan investigasi penyakit hewan",
    "",
    data.details.diagnosis,
    `${data.details.nomor} · Tervalidasi`,
    "",
  ];
  if (data.note) lines.push(data.note, "");
  lines.push(
    `Lokasi      : ${data.details.location}`,
    `Pemilik     : ${data.details.owner}`,
    `Status kasus: ${data.details.caseStatus}`,
    `Validasi    : ${data.details.validatedAt}`,
  );
  if (data.includeSummary) {
    lines.push(
      "",
      "Ringkasan epidemiologi",
      `Populasi berisiko : ${formatNumber(data.totals.population)} ekor`,
      `Hewan sakit       : ${formatNumber(data.totals.sick)} ekor`,
      `Kematian          : ${formatNumber(data.totals.dead)} ekor`,
      `Morbiditas        : ${data.totals.morbidity}`,
      `CFR               : ${data.totals.cfr}`,
      `Estimasi R0       : ${data.totals.r0}`,
    );
  }
  if (data.attachments && data.attachments.length > 0) {
    lines.push("", "Lampiran foto / sketsa:");
    for (const item of data.attachments) {
      lines.push(`- ${item.name} (${item.sizeLabel})`);
    }
    lines.push("Lampiran tercantum di dalam laporan/PDF.");
  }
  return lines.join("\n");
}

export function renderReportEmailHtml(data: ReportEmailData): string {
  const { details, totals } = data;
  const note = data.note
    ? `<div style="margin:0 0 22px;border-left:3px solid #818cf8;border-radius:0 12px 12px 0;padding:14px 16px;background:#f5f7ff;color:#3730a3;font-size:14px;line-height:1.65;">${escapeHtml(data.note).replaceAll("\n", "<br />")}</div>`
    : "";

  const stats = data.includeSummary
    ? `
      <div style="margin:0 0 22px;">
        <div style="margin:0 0 10px;color:#64748b;font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;">Ringkasan epidemiologi</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:8px;">
          <tr>
            ${statCell("Populasi berisiko", `${formatNumber(totals.population)} ekor`)}
            ${statCell("Hewan sakit", `${formatNumber(totals.sick)} ekor`)}
          </tr>
          <tr>
            ${statCell("Kematian", `${formatNumber(totals.dead)} ekor`)}
            ${statCell("CFR", totals.cfr)}
          </tr>
        </table>
      </div>`
    : "";

  const attachmentBlock = data.attachments && data.attachments.length > 0
    ? `
      <div style="margin:0 0 22px;">
        <div style="margin:0 0 10px;color:#64748b;font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;">Lampiran foto / sketsa</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e8edf5;border-radius:14px;border-collapse:separate;border-spacing:0;background:#fbfcff;">
          ${data.attachments.map((item, index) => {
            const last = index === data.attachments!.length - 1;
            const border = last ? "" : "border-bottom:1px dashed #e8edf5;";
            const badge = item.kind === "image" ? "FOTO" : "PDF";
            const badgeColor = item.kind === "image" ? "#4338ca" : "#dc2626";
            const badgeBg = item.kind === "image" ? "#eef2ff" : "#fef2f2";
            return `<tr>
              <td style="${border}padding:10px 14px;vertical-align:middle;">
                <span style="display:inline-block;min-width:34px;text-align:center;border-radius:7px;padding:4px 6px;background:${badgeBg};color:${badgeColor};font-size:9px;font-weight:800;letter-spacing:.04em;">${escapeHtml(badge)}</span>
              </td>
              <td style="${border}padding:10px 10px;color:#1e293b;font-size:12px;font-weight:600;">${escapeHtml(item.name)}</td>
              <td style="${border}padding:10px 14px;color:#64748b;font-size:11px;text-align:right;white-space:nowrap;">${escapeHtml(item.sizeLabel)}</td>
            </tr>`;
          }).join("")}
        </table>
        <p style="margin:8px 0 0;color:#64748b;font-size:11px;line-height:1.6;">Lampiran foto tercantum di dalam laporan/PDF yang dilampirkan pada email ini.</p>
      </div>`
    : "";

  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <title>${escapeHtml(data.subject)}</title>
  </head>
  <body style="margin:0;padding:0;background:#eef1f8;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Laporan ${escapeHtml(details.nomor)} — ${escapeHtml(details.diagnosis)}.</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f8;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border-collapse:separate;border-spacing:0;overflow:hidden;border-radius:20px;background:#ffffff;box-shadow:0 18px 50px -22px rgba(15,23,42,.35);">
            <tr>
              <td bgcolor="#4338ca" style="background-color:#4338ca;background-image:linear-gradient(135deg,#4f46e5 0%,#4338ca 55%,#312e81 100%);padding:26px 30px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="color:#ffffff;font-size:12px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;">Balai Veteriner Lampung</td>
                    <td align="right"><span style="display:inline-block;border:1px solid rgba(255,255,255,.35);border-radius:999px;padding:4px 10px;color:#e0e7ff;font-size:10px;font-weight:700;">Laporan read-only</span></td>
                  </tr>
                </table>
                <div style="margin-top:24px;color:#c7d2fe;font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;">Laporan investigasi penyakit hewan</div>
                <h1 style="margin:6px 0 0;color:#ffffff;font-size:26px;line-height:1.2;letter-spacing:-.03em;">${escapeHtml(details.diagnosis)}</h1>
                <div style="margin-top:8px;color:#c7d2fe;font-size:13px;">${escapeHtml(details.nomor)} · Tervalidasi</div>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 30px 8px;">
                ${note}
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e8edf5;border-radius:14px;border-collapse:separate;border-spacing:0;background:#fbfcff;">
                  ${detailRow("Lokasi", details.location)}
                  ${detailRow("Pemilik", details.owner)}
                  ${detailRow("Status kasus", details.caseStatus)}
                  ${detailRow("Tanggal validasi", details.validatedAt, true)}
                </table>
                <div style="height:22px;"></div>
                ${stats}
                ${attachmentBlock}
              </td>
            </tr>
            <tr>
              <td style="padding:20px 30px 26px;">
                <div style="border-top:1px solid #eef1f8;padding-top:16px;color:#94a3b8;font-size:10.5px;line-height:1.7;">
                  Email ini dikirim otomatis melalui sistem surveilans BVET Lampung. Estimasi epidemiologi bersifat ilustratif dan bukan diagnosis atau peramalan resmi.
                </div>
              </td>
            </tr>
          </table>
          <div style="max-width:600px;margin:14px auto 0;color:#94a3b8;font-size:10px;text-align:center;">© ${new Date().getFullYear()} Balai Veteriner Lampung</div>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function statCell(label: string, value: string): string {
  return `<td width="50%" style="border:1px solid #e8edf5;border-radius:12px;padding:12px 14px;background:#ffffff;">
    <div style="color:#94a3b8;font-size:9.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;">${escapeHtml(label)}</div>
    <div style="margin-top:4px;color:#0f172a;font-size:17px;font-weight:800;letter-spacing:-.02em;">${escapeHtml(value)}</div>
  </td>`;
}

function detailRow(label: string, value: string, last = false): string {
  const border = last ? "" : "border-bottom:1px dashed #e8edf5;";
  return `<tr>
    <td style="${border}padding:10px 14px;color:#64748b;font-size:11.5px;white-space:nowrap;vertical-align:top;">${escapeHtml(label)}</td>
    <td style="${border}padding:10px 14px;color:#1e293b;font-size:12px;font-weight:700;text-align:right;">${escapeHtml(value)}</td>
  </tr>`;
}
