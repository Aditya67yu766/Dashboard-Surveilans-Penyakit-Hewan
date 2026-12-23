import assert from "node:assert/strict";
import test from "node:test";
import { renderReportEmailHtml, renderReportEmailText, type ReportEmailData } from "./report-email";

const emailData: ReportEmailData = {
  subject: "Laporan investigasi",
  note: "",
  details: {
    nomor: "INV-001",
    diagnosis: "PMK",
    location: "Lampung Tengah",
    owner: "Peternak",
    caseStatus: "Terkonfirmasi",
    validatedAt: "14 Desember 2026",
  },
  includeSummary: true,
  attachments: [{ name: "sketsa.jpg", sizeLabel: "120 KB", kind: "image" }],
  totals: {
    population: 100,
    sick: 10,
    dead: 1,
    cfr: "10%",
    morbidity: "10%",
    r0: "1.20",
  },
};

test("keeps report links out of the email body while retaining report details", () => {
  const html = renderReportEmailHtml(emailData);
  const text = renderReportEmailText(emailData);

  assert.doesNotMatch(html, /Lihat laporan lengkap|laporan berlaku 30 hari/);
  assert.doesNotMatch(text, /Lihat laporan lengkap|laporan bersifat read-only/);
  assert.match(html, /sketsa\.jpg/);
  assert.match(text, /sketsa\.jpg/);
});
