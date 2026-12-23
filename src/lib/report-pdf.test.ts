import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import { createInvestigation, type Investigation } from "./investigations";
import { buildReportPdf } from "./report-pdf";

function populatedInvestigation(): Investigation {
  const investigation = createInvestigation();
  investigation.status = "validated";
  investigation.validatedAt = "2026-02-06T09:15:00.000Z";
  Object.assign(investigation.fields, {
    kabupaten: "Lampung Tengah",
    kecamatan: "Seputih Raman",
    desa: "Rukti Harjo",
    diagnosis_kerja: "Penyakit Mulut dan Kuku (PMK)",
    status_kasus: "konfirmasi_laboratorium",
    tgl_investigasi_mulai: "2026-02-03",
    definisi_kasus: "Definisi kasus uji.",
  });
  investigation.tables.populasi = [
    { spesies: "sapi", spesies_lain: "", populasi_berisiko: "120", jml_sakit: "34", jml_mati: "4", jml_dipotong_paksa: "6", jml_sehat_saat_ini: "76" },
  ];
  investigation.tables.pemeriksaan_fisik = [
    { id_hewan: "SP-001", spesies_ras: "Sapi Limousin", umur: "2", satuan_umur: "tahun", jenis_kelamin: "J", bcs: "2.75", suhu_c: "40.2" },
    { id_hewan: "SP-002", spesies_ras: "Sapi PO", umur: "2 tahun", satuan_umur: "tahun", jenis_kelamin: "B", bcs: "3", suhu_c: "39.8" },
  ];
  investigation.tables.line_listing = Array.from({ length: 40 }, (_, index) => ({
    id_hewan: `SP-${index}`,
    spesies: "sapi",
    desa_lokasi: "Rukti Harjo",
    status: index % 2 === 0 ? "sakit" : "sehat",
  }));
  return investigation;
}

test("builds a report PDF for an empty draft without crashing", async () => {
  const bytes = await buildReportPdf(createInvestigation());
  assert.ok(bytes.length > 1000);
  const doc = await PDFDocument.load(bytes);
  assert.ok(doc.getPageCount() >= 1);
});

test("builds a multi-page report with repeated table headers", async () => {
  const investigation = populatedInvestigation();
  investigation.tables.populasi = Array.from({ length: 45 }, (_, index) => ({
    spesies: "sapi",
    spesies_lain: `galur-${index}`,
    populasi_berisiko: String(100 + index),
    jml_sakit: String(10 + index),
    jml_mati: String(index % 4),
    jml_dipotong_paksa: "0",
    jml_sehat_saat_ini: String(80 - index),
  }));
  const bytes = await buildReportPdf(investigation);
  const doc = await PDFDocument.load(bytes);
  assert.ok(doc.getPageCount() > 2);
  assert.equal(doc.getTitle(), `Laporan Investigasi ${investigation.nomorFormulir}`);
});
