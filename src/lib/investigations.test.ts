import assert from "node:assert/strict";
import test from "node:test";
import {
  createInvestigation,
  estimateExposureWindow,
  formSections,
  generateRecommendations,
  getEpidemiology,
  getIncubationPeriod,
  getSpeciesCalculations,
  getTotals,
  validationIssues,
  type Investigation,
} from "./investigations";

function validInvestigation(): Investigation {
  const investigation = createInvestigation();
  for (const section of formSections) {
    for (const definition of section.fields) {
      if (!definition.required) continue;
      if (definition.type === "multiselect") investigation.fields[definition.key] = [definition.options?.[0] ?? "pilihan"];
      else if (definition.type === "date") investigation.fields[definition.key] = "2026-01-01";
      else if (definition.type === "datetime-local") investigation.fields[definition.key] = "2026-01-01T10:00";
      else if (definition.type === "number") investigation.fields[definition.key] = 1;
      else investigation.fields[definition.key] = definition.options?.[0] ?? "data uji";
    }
  }
  Object.assign(investigation.fields, {
    kabupaten: "Kabupaten Uji",
    kecamatan: "Kecamatan Uji",
    desa: "Desa Uji",
    pemilik_nama: "Pemilik Uji",
    tgl_hewan_pertama_sakit: "2026-01-01",
  });
  investigation.tables.populasi = [{
    spesies: "sapi",
    spesies_lain: "",
    populasi_berisiko: "100",
    jml_sakit: "20",
    jml_mati: "2",
    jml_dipotong_paksa: "3",
    jml_sehat_saat_ini: "75",
  }];
  investigation.tables.pengesahan = [{ peran: "ketua_tim", nama: "Ketua Uji", jabatan: "", instansi: "", tgl: "" }];
  return investigation;
}

test("calculates overall morbidity, mortality, and CFR from species populations", () => {
  const totals = getTotals(validInvestigation());
  assert.equal(totals.morbidity, 20);
  assert.equal(totals.mortality, 2);
  assert.equal(totals.cfr, 10);
  assert.equal(totals.population, 100);
});

test("calculates epidemiology rates for each species row", () => {
  const rows = getSpeciesCalculations(validInvestigation());
  assert.equal(rows.length, 1);
  assert.equal(rows[0].species, "sapi");
  assert.equal(rows[0].morbidity, 20);
  assert.equal(rows[0].mortality, 2);
  assert.equal(rows[0].cfr, 10);
});

test("returns zero rates for empty denominators without producing NaN", () => {
  const investigation = validInvestigation();
  investigation.tables.populasi = [];
  const totals = getTotals(investigation);
  assert.equal(totals.morbidity, 0);
  assert.equal(totals.mortality, 0);
  assert.equal(totals.cfr, 0);
  assert.ok(Number.isFinite(totals.cfr));
});

test("calculates R0 and produces a 30-point SIR projection", () => {
  const result = getEpidemiology(validInvestigation());
  assert.equal(result.r0, 10.5);
  assert.equal(result.sir.length, 30);
  assert.equal(result.sir[0].day, 1);
  assert.ok(result.sir.every((point) => point.susceptible >= 0 && point.infected >= 0 && point.removed >= 0));
});

test("supports custom SIR horizons for chart filters", () => {
  const investigation = validInvestigation();
  const short = getEpidemiology(investigation, 7);
  const long = getEpidemiology(investigation, 60);
  assert.equal(short.sir.length, 7);
  assert.equal(long.sir.length, 60);
  assert.equal(long.sir.at(-1)?.day, 60);
});

test("uses the WOAH incubation range for a suspected PMK diagnosis and estimates the exposure window", () => {
  const period = getIncubationPeriod(["Suspek PMK"], "", "");
  assert.deepEqual(period, { minDays: 2, maxDays: 14, source: "woah", disease: "PMK" });
  assert.deepEqual(estimateExposureWindow("2026-01-15", period), {
    from: "2026-01-01",
    to: "2026-01-13",
  });
});

test("uses completed form parameters and avoids estimates for unknown diseases", () => {
  const custom = getIncubationPeriod(["Penyakit X"], "3", "7");
  assert.deepEqual(custom, { minDays: 3, maxDays: 7, source: "form", disease: "Parameter formulir" });
  assert.equal(getIncubationPeriod(["Penyakit X"], "", ""), null);
  assert.equal(getIncubationPeriod(["PMK"], "2", ""), null);
  assert.equal(estimateExposureWindow("2026-02-30", custom), null);
});

test("blocks validation when per-species counts are inconsistent", () => {
  const investigation = validInvestigation();
  investigation.tables.populasi[0].jml_sakit = "101";
  investigation.tables.populasi[0].jml_mati = "102";
  const issues = validationIssues(investigation);
  assert.ok(issues.some((issue) => issue.toLowerCase().includes("jumlah sakit")));
  assert.ok(issues.some((issue) => issue.toLowerCase().includes("jumlah mati")));
});

test("allows validation only when all required minimum fields are present", () => {
  const investigation = validInvestigation();
  assert.deepEqual(validationIssues(investigation), []);
  investigation.tables.pengesahan = [];
  assert.ok(validationIssues(investigation).some((issue) => issue.includes("pengesahan ketua tim")));
});

test("generates monitoring recommendations for a case marked as not a case", () => {
  const investigation = validInvestigation();
  investigation.fields.status_kasus = "bukan_kasus";

  const recommendations = generateRecommendations(investigation);

  assert.ok(recommendations.shortTerm[0].includes("status bukan kasus"));
  assert.ok(recommendations.longTerm[0].includes("surveilans berkala"));
});

test("uses movement and vaccination risks to shape follow-up recommendations", () => {
  const investigation = validInvestigation();
  investigation.fields.faktor_risiko = ["Hewan baru dibeli", "Vaksinasi tidak lengkap"];
  investigation.tables.lalu_lintas = [{
    tgl: "",
    arah: "masuk",
    jenis_jumlah: "2 sapi",
    asal_tujuan: "Pasar hewan",
    keterangan: "",
  }];
  investigation.tables.vaksinasi = [];

  const recommendations = generateRecommendations(investigation);

  assert.ok(recommendations.shortTerm.some((item) => item.includes("Telusuri asal, tujuan")));
  assert.ok(recommendations.longTerm.some((item) => item.includes("Verifikasi catatan dan cakupan vaksinasi")));
});

test("coordinates human-health follow-up for zoonotic disease exposure", () => {
  const investigation = validInvestigation();
  investigation.fields.diagnosis_kerja = "Rabies";
  investigation.fields.zoonosis_kontak_orang = 2;

  const recommendations = generateRecommendations(investigation);

  assert.ok(recommendations.shortTerm.some((item) => item.includes("Dinas Kesehatan")));
  assert.ok(recommendations.longTerm.some((item) => item.includes("One Health")));
});

test("generates poisoning-focused recommendations for a poisoning case", () => {
  const investigation = validInvestigation();
  investigation.fields.diagnosis_kerja = "Keracunan rodentisida";
  investigation.fields.penyakit_dicurigai_awal = "Keracunan";

  const recommendations = generateRecommendations(investigation);

  assert.ok(recommendations.shortTerm.some((item) => item.includes("jenis keracunan")));
  assert.ok(recommendations.longTerm.some((item) => item.includes("keracunan")));
});
