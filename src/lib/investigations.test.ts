import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateHealthyPopulation,
  createInvestigation,
  estimateExposureWindow,
  fieldSelectionValues,
  formSections,
  formatPercent,
  generateRecommendations,
  getAnimalIds,
  getCasesPerVillage,
  getEpidemiology,
  getIncubationPeriod,
  getInvestigationTime,
  getLineListingSummary,
  getNewCaseTrend,
  getPopulationCompartments,
  getPopulationSpecies,
  getSpeciesCalculations,
  getSpeciesTable,
  getSirAnchorDate,
  getTotals,
  getVaccinationRowCoverage,
  groupedTableOptions,
  hasZoonosisDetails,
  isFieldVisible,
  isZoonosisAlert,
  isZoonosisCase,
  nextUnusedAnimalId,
  normalizeLegacyDates,
  resolveEpidemiologyParameters,
  syncAnimalIdTables,
  syncLineListingDate,
  syncLineListingFirstSickDate,
  syncLineListingVillage,
  syncPopulationHealthy,
  syncVaccinationCoverage,
  textListValues,
  validationFindings,
  validationIssues,
  type Investigation,
} from "./investigations";
import { buildEpidemicCurve } from "./epidemic-curve";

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
    kategori_penyebab: "Infeksius",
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

test("derives healthy animals from population minus sick, dead, and culled", () => {
  const investigation = validInvestigation();
  investigation.tables.populasi = [{
    spesies: "sapi",
    spesies_lain: "",
    populasi_berisiko: "100",
    jml_sakit: "20",
    jml_mati: "5",
    jml_dipotong_paksa: "10",
    jml_sehat_saat_ini: "999",
  }];
  assert.equal(calculateHealthyPopulation(investigation.tables.populasi[0]), 65);
  assert.equal(getTotals(investigation).healthy, 65);
  assert.equal(getSpeciesTable(investigation).rows[0].healthy, 65);
  assert.equal(getSpeciesTable(investigation).total.healthy, 65);
  assert.equal(syncPopulationHealthy(investigation).tables.populasi?.[0].jml_sehat_saat_ini, "65");

  const empty = validInvestigation();
  empty.tables.populasi = [{
    spesies: "sapi",
    spesies_lain: "",
    populasi_berisiko: "",
    jml_sakit: "",
    jml_mati: "",
    jml_dipotong_paksa: "",
    jml_sehat_saat_ini: "",
  }];
  assert.equal(getTotals(empty).healthy, 0);
  assert.equal(getSpeciesTable(empty).rows[0].healthy, 0);
  assert.equal(syncPopulationHealthy(empty).tables.populasi?.[0].jml_sehat_saat_ini, "0");

  const over = validInvestigation();
  over.tables.populasi = [{
    ...over.tables.populasi[0],
    populasi_berisiko: "10",
    jml_sakit: "8",
    jml_mati: "5",
    jml_dipotong_paksa: "2",
  }];
  assert.equal(getSpeciesTable(over).rows[0].healthy, 0);
});

test("returns null rates with a reason for empty denominators instead of 0%", () => {
  const investigation = validInvestigation();
  investigation.tables.populasi = [];
  const totals = getTotals(investigation);
  assert.equal(totals.morbidity, null);
  assert.equal(totals.mortality, null);
  assert.equal(totals.cfr, null);
  assert.ok(totals.morbidityReason);
  assert.ok(totals.mortalityReason);
  assert.ok(totals.cfrReason);
  assert.equal(formatPercent(totals.morbidity), "—");

  const noSick = validInvestigation();
  noSick.tables.populasi[0].jml_sakit = "0";
  noSick.tables.populasi[0].jml_mati = "0";
  const noSickTotals = getTotals(noSick);
  assert.equal(noSickTotals.morbidity, 0);
  assert.equal(noSickTotals.cfr, null);
  assert.equal(formatPercent(noSickTotals.cfr), "—");
  assert.equal(formatPercent(noSickTotals.morbidity), "0%");
});

test("computes per-species rows, totals, and vaccination coverage by species population", () => {
  const investigation = validInvestigation();
  investigation.tables.populasi = [
    { spesies: "sapi", spesies_lain: "", populasi_berisiko: "100", jml_sakit: "20", jml_mati: "5", jml_dipotong_paksa: "0", jml_sehat_saat_ini: "80" },
    { spesies: "kambing", spesies_lain: "", populasi_berisiko: "50", jml_sakit: "5", jml_mati: "0", jml_dipotong_paksa: "0", jml_sehat_saat_ini: "45" },
  ];
  investigation.tables.vaksinasi = [
    { spesies: "sapi", jenis_vaksin: "PMK", jml_hewan: "60" },
  ];

  const table = getSpeciesTable(investigation);
  assert.equal(table.rows.length, 2);
  assert.equal(table.rows[0].species, "sapi");
  assert.equal(table.rows[0].morbidity, 20);
  assert.equal(table.rows[0].mortality, 5);
  assert.equal(table.rows[0].cfr, 25);
  assert.equal(table.rows[0].vaccinationCoverage, 60);
  assert.equal(table.rows[0].vaccinationExcess, false);
  assert.equal(table.rows[1].species, "kambing");
  assert.equal(table.rows[1].vaccinationCoverage, null);
  assert.ok(table.rows[1].vaccinationReason);
  assert.equal(table.total.population, 150);
  assert.equal(table.total.sick, 25);
  assert.equal(table.total.dead, 5);
  assert.equal(table.total.morbidity, (25 / 150) * 100);
  assert.equal(table.total.mortality, (5 / 150) * 100);
  assert.equal(table.total.cfr, 20);

  // Kambing tidak punya vaksinasi; baris tanpa spesies hanya cocok bila populasi tunggal.
  const excess = validInvestigation();
  excess.tables.vaksinasi = [{ spesies: "sapi", jenis_vaksin: "PMK", jml_hewan: "120" }];
  const excessTable = getSpeciesTable(excess);
  assert.equal(excessTable.rows[0].vaccinationCoverage, 120);
  assert.equal(excessTable.rows[0].vaccinationExcess, true);
  assert.equal(getVaccinationRowCoverage(excess, excess.tables.vaksinasi[0]), 120);
});

test("calculates R0 and produces a 30-point SIR projection", () => {
  const result = getEpidemiology(validInvestigation());
  assert.equal(result.r0, 10.5);
  assert.equal(result.sir.length, 30);
  assert.equal(result.sir[0].day, 1);
  assert.ok(result.sir.every((point) => point.susceptible >= 0 && point.infected >= 0 && point.removed >= 0));
});

test("builds a continuous daily new-case trend from line listings", () => {
  const investigation = validInvestigation();
  investigation.tables.line_listing = [
    { tgl_sakit: "2026-01-10", status: "sakit" },
    { tgl_sakit: "2026-01-10", status: "mati" },
    { tgl_sakit: "2026-01-12", status: "sakit" },
    { tgl_sakit: "2026-01-12", status: "sehat" },
    { tgl_sakit: "2026-01-12T08:30", status: "sembuh" },
    { tgl_sakit: "", status: "sakit" },
  ];

  const trend = getNewCaseTrend([investigation], 5);

  assert.deepEqual(trend.map((point) => point.date), [
    "2026-01-08",
    "2026-01-09",
    "2026-01-10",
    "2026-01-11",
    "2026-01-12",
  ]);
  assert.deepEqual(trend.map((point) => point.kasus), [0, 0, 2, 0, 2]);
});

test("uses the first sick date and population totals when line listing has no dates", () => {
  const withDates = validInvestigation();
  withDates.fields.tgl_hewan_pertama_sakit = "2026-02-10";
  withDates.tables.populasi = [{ jml_sakit: "9" }];
  withDates.tables.line_listing = [];

  const withoutDates = createInvestigation();
  withoutDates.fields.tgl_hewan_pertama_sakit = "2026-02-05";
  withoutDates.tables.populasi = [{ jml_sakit: "4" }];
  withoutDates.tables.line_listing = [{ tgl_sakit: "", status: "sakit" }];

  const archived = createInvestigation();
  archived.status = "archived";
  archived.fields.tgl_hewan_pertama_sakit = "2026-02-11";
  archived.tables.populasi = [{ jml_sakit: "50" }];

  const trend = getNewCaseTrend([withDates, withoutDates, archived], 7);

  assert.deepEqual(trend.map((point) => point.date), [
    "2026-02-04",
    "2026-02-05",
    "2026-02-06",
    "2026-02-07",
    "2026-02-08",
    "2026-02-09",
    "2026-02-10",
  ]);
  assert.deepEqual(trend.map((point) => point.kasus), [0, 4, 0, 0, 0, 0, 9]);
});

test("supports custom SIR horizons for chart filters", () => {
  const investigation = validInvestigation();
  const short = getEpidemiology(investigation, 7);
  const long = getEpidemiology(investigation, 60);
  assert.equal(short.sir.length, 7);
  assert.equal(long.sir.length, 60);
  assert.equal(long.sir.at(-1)?.day, 60);
});

test("keeps SIR values finite when inputs are extreme or invalid", () => {
  const investigation = validInvestigation();
  investigation.fields.contact_rate = "1e400";
  investigation.fields.infectious_period_hari = "0";
  investigation.tables.populasi[0].populasi_berisiko = "1e400";
  const stats = getEpidemiology(investigation, Number.POSITIVE_INFINITY);
  assert.equal(stats.r0, null);
  assert.ok(stats.r0Reason);
  assert.equal(stats.population, 0);
  assert.equal(stats.sirApplicable, false);
  assert.equal(stats.sir.length, 0);
  assert.ok(stats.sir.every((point) => Number.isFinite(point.susceptible) && Number.isFinite(point.infected) && Number.isFinite(point.removed)));
  assert.equal(stats.morbidity, null);
  assert.ok(Number.isFinite(stats.peak));
});

test("disables R0 and SIR for non-infectious or unknown causes", () => {
  for (const category of ["Non-infeksius", "Belum diketahui", ""]) {
    const investigation = validInvestigation();
    investigation.fields.kategori_penyebab = category;
    const stats = getEpidemiology(investigation);
    assert.equal(stats.r0, null);
    assert.equal(stats.r0Applicable, false);
    assert.equal(stats.sirApplicable, false);
    assert.equal(stats.sir.length, 0);
    assert.ok(stats.r0Reason);
    assert.ok(stats.sirReason);
  }

  const nonInfectious = validInvestigation();
  nonInfectious.fields.kategori_penyebab = "Non-infeksius";
  const stats = getEpidemiology(nonInfectious);
  assert.match(stats.sirReason ?? "", /tidak berlaku/i);
});

test("matches the prompt reference dataset for rates, R0, coverage, time, and SIR", () => {
  const investigation = createInvestigation();
  Object.assign(investigation.fields, {
    tgl_hewan_pertama_sakit: "2026-12-16",
    tgl_kasus_terakhir: "2026-12-21",
    tgl_laporan_diterima: "2026-12-22",
    kategori_penyebab: "Infeksius",
    contact_rate: 5,
    prob_transmisi: 0.3,
    infectious_period_hari: 7,
  });
  investigation.tables.populasi = [
    { spesies: "sapi", spesies_lain: "", populasi_berisiko: "100", jml_sakit: "20", jml_mati: "5", jml_dipotong_paksa: "0", jml_sehat_saat_ini: "80" },
    { spesies: "kambing", spesies_lain: "", populasi_berisiko: "50", jml_sakit: "5", jml_mati: "0", jml_dipotong_paksa: "0", jml_sehat_saat_ini: "45" },
  ];
  investigation.tables.vaksinasi = [
    { spesies: "sapi", jenis_vaksin: "PMK", jml_hewan: "60" },
  ];
  const series: [string, number][] = [
    ["2026-12-16", 2],
    ["2026-12-17", 9],
    ["2026-12-18", 6],
    ["2026-12-19", 4],
    ["2026-12-20", 3],
    ["2026-12-21", 1],
  ];
  let index = 0;
  investigation.tables.line_listing = series.flatMap(([date, cases]) =>
    Array.from({ length: cases }, () => {
      index += 1;
      return { id_hewan: `H-${index}`, spesies: "sapi", tgl_sakit: date, status: "sakit" };
    }),
  );

  const stats = getEpidemiology(investigation);
  assert.equal(stats.population, 150);
  assert.equal(stats.sick, 25);
  assert.equal(stats.dead, 5);
  assert.ok(Math.abs((stats.morbidity ?? 0) - 16.6667) < 0.001);
  assert.ok(Math.abs((stats.mortality ?? 0) - 3.3333) < 0.001);
  assert.equal(stats.cfr, 20);
  assert.ok(stats.morbidity !== null);
  assert.equal(formatPercent(stats.morbidity), "16,67%");
  assert.equal(formatPercent(stats.mortality), "3,33%");
  assert.equal(formatPercent(stats.cfr), "20%");
  assert.equal(stats.r0, 10.5);
  assert.equal(stats.r0Applicable, true);
  assert.equal(stats.r0UsesDefault, true);

  const table = getSpeciesTable(investigation);
  assert.equal(table.rows[0].vaccinationCoverage, 60);
  assert.equal(formatPercent(table.rows[0].vaccinationCoverage), "60%");

  const compartments = getPopulationCompartments(investigation);
  assert.equal(compartments.population, 150);
  assert.equal(compartments.sick, 25);
  assert.equal(compartments.dead, 5);
  assert.equal(compartments.culled, 0);
  assert.equal(compartments.healthy, 120);
  assert.equal(compartments.recovered, 0);
  assert.equal(compartments.activeSick, 20);
  assert.equal(compartments.removed, 5);
  assert.equal(compartments.susceptible, 125);

  const time = getInvestigationTime(investigation);
  assert.equal(time.durationDays, 6);
  assert.equal(time.reportDelay, 6);

  const curve = buildEpidemicCurve(investigation);
  assert.equal(curve.patternKey, "point_source");
  assert.equal(curve.totalCases, 25);
  assert.equal(curve.peakCases, 9);
  assert.equal(curve.points.length, 6);
  assert.deepEqual(curve.points.map((point) => point.cases), [2, 9, 6, 4, 3, 1]);

  assert.equal(stats.sirApplicable, true);
  assert.equal(stats.sir.length, 30);
  assert.equal(stats.sir[0].day, 1);
  assert.equal(stats.sir.at(-1)?.day, 30);
  assert.ok(stats.initial);
  assert.equal(stats.initial.N, 150);
  assert.equal(stats.initial.beta, 1.5);
  assert.ok(Math.abs(stats.initial.gamma - 1 / 7) < 1e-9);
  assert.equal(stats.initial.I0, 20);
  assert.equal(stats.initial.R0awal, 5);
  assert.equal(stats.initial.S0, 125);
  // Hari 1: infeksiBaru = min(125, 1.5 × 125 × 20 / 150) = 25; pulih = 20 / 7.
  assert.equal(stats.sir[0].susceptible, 100);
  assert.ok(Math.abs(stats.sir[0].removed - (5 + 20 / 7)) < 0.1);
  assert.ok(stats.sir.every((point) => Number.isFinite(point.susceptible) && Number.isFinite(point.infected) && Number.isFinite(point.removed)));
  assert.ok(stats.peakDay >= 1 && stats.peakDay <= 30);
  assert.ok(stats.peak > 0);
});

test("uses line listing latest onset as the last case and signed reporting delay", () => {
  const investigation = validInvestigation();
  investigation.fields.tgl_hewan_pertama_sakit = "2026-01-10";
  investigation.fields.tgl_kasus_terakhir = "";
  investigation.fields.tgl_laporan_diterima = "2026-01-08";
  investigation.tables.line_listing = [
    { tgl_sakit: "2026-01-12", status: "sakit" },
    { tgl_sakit: "2026-01-15", status: "mati" },
    { tgl_sakit: "2026-01-20", status: "sehat" },
  ];
  const time = getInvestigationTime(investigation);
  assert.equal(time.lastCase, "2026-01-15");
  assert.equal(time.lastCaseSource, "line_listing");
  assert.equal(time.durationDays, 6);
  assert.equal(time.reportDelay, -2);
});

test("derives cases per village and warns on line listing count mismatch without changing data", () => {
  const investigation = validInvestigation();
  investigation.fields.desa = "Desa Induk";
  investigation.tables.populasi = [{ spesies: "sapi", populasi_berisiko: "100", jml_sakit: "10" }];
  investigation.tables.line_listing = [
    { id_hewan: "A", status: "sakit", desa_kasus: "Desa A", tgl_sakit: "2026-01-02" },
    { id_hewan: "B", status: "mati", desa_kasus: "Desa A", tgl_sakit: "2026-01-03" },
    { id_hewan: "C", status: "sembuh", desa_kasus: "", tgl_sakit: "2026-01-04" },
    { id_hewan: "D", status: "sakit", desa_lokasi: "Desa Lama", tgl_sakit: "2026-01-05" },
    { id_hewan: "E", status: "sehat", desa_kasus: "Desa A", tgl_sakit: "2026-01-05" },
  ];
  assert.deepEqual(getCasesPerVillage(investigation), [
    { name: "Desa A", cases: 2 },
    { name: "Desa Induk", cases: 1 },
    { name: "Desa Lama", cases: 1 },
  ]);
  const summary = getLineListingSummary(investigation);
  assert.equal(summary.caseRows, 4);
  assert.equal(summary.healthyRows, 1);
  assert.equal(summary.warnings.length, 1);
  assert.match(summary.warnings[0], /tidak diubah otomatis/i);
  assert.equal(investigation.tables.line_listing.length, 5);

  const synced = syncLineListingVillage(investigation.tables.line_listing, "Desa Induk", "Desa Baru");
  assert.equal(synced[2].desa_kasus, "Desa Baru");
  assert.equal(synced[0].desa_kasus, "Desa A");
  assert.equal(synced[3].desa_kasus, "Desa Baru");

  // Baris identik (5 kasus vs 10 sakit) memicu peringatan non-pemblokir.
  const findings = validationFindings(investigation);
  const warning = findings.find((finding) => finding.message.includes("berbeda dengan total hewan sakit"));
  assert.ok(warning);
  assert.equal(warning?.severity, "warning");
});

test("marks default parameters as unverified and flags invalid values", () => {
  const investigation = validInvestigation();
  const params = resolveEpidemiologyParameters(investigation.fields);
  assert.equal(params.incubationMin.value, 1);
  assert.equal(params.incubationMax.value, 10);
  assert.equal(params.infectiousPeriod.value, 7);
  assert.equal(params.contactRate.value, 5);
  assert.equal(params.transmission.value, 0.3);
  assert.equal(params.usesDefault, true);
  assert.equal(params.incubationMin.isDefault, true);

  investigation.fields.contact_rate = 12;
  const changed = resolveEpidemiologyParameters(investigation.fields);
  assert.equal(changed.usesDefault, true);
  assert.equal(changed.contactRate.isDefault, false);
  assert.equal(changed.contactRate.value, 12);

  investigation.fields.prob_transmisi = 2;
  const invalid = resolveEpidemiologyParameters(investigation.fields);
  assert.equal(invalid.valid, false);
  assert.equal(invalid.invalidKeys.includes("prob_transmisi"), true);
});

test("removes village column from the visible line listing table", () => {
  const table = formSections.find((section) => section.id === "D")?.tables?.find((item) => item.key === "line_listing");
  assert.ok(table);
  assert.equal(table.columns.some((column) => column.key === "desa_kasus"), false);
  assert.equal(table.columns.some((column) => column.key === "desa_lokasi"), false);
  const population = formSections.find((section) => section.id === "D")?.tables?.find((item) => item.key === "populasi");
  assert.ok(population?.columns.some((column) => column.key === "jml_sakit"));
  const sectionA = formSections.find((section) => section.id === "A");
  assert.deepEqual(sectionA?.fields.find((item) => item.key === "kategori_penyebab")?.options, ["Infeksius", "Non-infeksius", "Belum diketahui"]);
  const sectionJ = formSections.find((section) => section.id === "J");
  assert.ok(sectionJ?.fields.some((item) => item.key === "jml_peternakan_sekitar"));
  assert.ok(sectionJ?.fields.some((item) => item.key === "radius_peternakan_km"));
  const sectionK = formSections.find((section) => section.id === "K");
  assert.equal(sectionK?.fields.find((item) => item.key === "zoonosis_orang_bergejala")?.type, "number");
  const vaccination = formSections.find((section) => section.id === "E")?.tables?.find((item) => item.key === "vaksinasi");
  assert.equal(vaccination?.columns.some((column) => column.key === "spesies"), true);
});

test("anchors SIR tooltip dates to the latest case date with fallbacks", () => {
  const investigation = createInvestigation();
  investigation.fields.tgl_kasus_terakhir = "2026-02-10";
  investigation.fields.tgl_hewan_pertama_sakit = "2026-02-01";
  investigation.fields.tgl_laporan_diterima = "2026-02-02";
  assert.equal(getSirAnchorDate(investigation.fields), "2026-02-10");

  investigation.fields.tgl_kasus_terakhir = "";
  assert.equal(getSirAnchorDate(investigation.fields), "2026-02-01");

  investigation.fields.tgl_hewan_pertama_sakit = "";
  assert.equal(getSirAnchorDate(investigation.fields), "2026-02-02");
});

test("ignores impossible calendar dates when anchoring SIR dates", () => {
  const investigation = createInvestigation();
  investigation.fields.tgl_kasus_terakhir = "2026-02-30";
  investigation.fields.tgl_hewan_pertama_sakit = "2026-02-01";
  assert.equal(getSirAnchorDate(investigation.fields), "2026-02-01");
});

test("normalizes legacy date-time values on date-only fields", () => {
  const investigation = createInvestigation();
  investigation.fields.tgl_laporan_diterima = "2026-02-10T08:30";
  investigation.fields.tgl_investigasi_mulai = "2026-02-10T09:15:00.000Z";
  investigation.fields.tgl_hewan_pertama_sakit = "2026-02-01";
  const normalized = normalizeLegacyDates(investigation);
  assert.equal(normalized.fields.tgl_laporan_diterima, "2026-02-10");
  assert.equal(normalized.fields.tgl_investigasi_mulai, "2026-02-10");
  assert.equal(normalized.fields.tgl_hewan_pertama_sakit, "2026-02-01");
  assert.equal(normalizeLegacyDates(normalized), normalized);
});

test("supports multiple owners and shows the manager field only when owners exceed one", () => {
  const sectionC = formSections.find((section) => section.id === "C");
  const pemilik = sectionC?.fields.find((definition) => definition.key === "pemilik_nama");
  const kontak = sectionC?.fields.find((definition) => definition.key === "pemilik_kontak");
  const pengelola = sectionC?.fields.find((definition) => definition.key === "pengelola_nama");
  assert.ok(pemilik && kontak && pengelola);
  assert.equal(pemilik.type, "list");
  assert.equal(kontak.required, undefined);
  assert.equal(sectionC?.fields.some((definition) => definition.key === "petugas_keswan"), false);

  const investigation = validInvestigation();
  investigation.fields.pemilik_nama = ["Pemilik A"];
  investigation.fields.pemilik_kontak = "";
  investigation.fields.pengelola_nama = "";
  assert.equal(isFieldVisible(pengelola, investigation.fields), false);
  assert.deepEqual(validationIssues(investigation), []);

  investigation.fields.pemilik_nama = ["Pemilik A", ""];
  assert.deepEqual(textListValues(investigation.fields.pemilik_nama), ["Pemilik A"]);
  assert.equal(isFieldVisible(pengelola, investigation.fields), false);

  investigation.fields.pemilik_nama = ["Pemilik A", "Pemilik B"];
  assert.equal(isFieldVisible(pengelola, investigation.fields), true);

  investigation.fields.pemilik_nama = ["   ", ""];
  assert.ok(validationIssues(investigation).includes("Nama pemilik wajib diisi."));

  const legacy = validInvestigation();
  legacy.fields.pemilik_nama = "Pemilik Lama";
  assert.deepEqual(normalizeLegacyDates(legacy).fields.pemilik_nama, ["Pemilik Lama"]);
});

test("treats whitespace-only required values as missing", () => {
  const investigation = validInvestigation();
  investigation.fields.pemilik_nama = "   ";
  assert.ok(validationIssues(investigation).includes("Nama pemilik wajib diisi."));

  investigation.fields.pemilik_nama = "Pemilik Uji";
  investigation.fields.tgl_hewan_pertama_sakit = " ";
  assert.ok(validationIssues(investigation).includes("Tanggal hewan pertama sakit wajib diisi."));
});

test("does not crash when stored table rows miss optional keys", () => {
  const investigation = validInvestigation();
  investigation.tables.pengesahan = [{ peran: "ketua_tim" }] as unknown as Record<string, string>[];
  investigation.tables.spesimen = [{ kode_sampel: undefined }] as unknown as Record<string, string>[];
  assert.doesNotThrow(() => validationFindings(investigation));
  assert.ok(validationIssues(investigation).includes("Tambahkan pengesahan ketua tim."));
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

test("shows similar-disease details only when Ya is selected instead of Tidak ada", () => {
  const sectionE = formSections.find((section) => section.id === "E");
  const recent = sectionE?.fields.find((definition) => definition.key === "penyakit_serupa_12bln");
  const recentDetail = sectionE?.fields.find((definition) => definition.key === "penyakit_serupa_12bln_detail");
  const nearby = sectionE?.fields.find((definition) => definition.key === "penyakit_serupa_sekitar");
  const nearbyDetail = sectionE?.fields.find((definition) => definition.key === "penyakit_serupa_sekitar_detail");
  assert.ok(recent && recentDetail && nearby && nearbyDetail);
  assert.equal(recent.type, "choice");
  assert.deepEqual(recent.options, ["Ya", "Tidak ada"]);

  const investigation = validInvestigation();
  investigation.fields.penyakit_serupa_12bln = "";
  investigation.fields.penyakit_serupa_sekitar = "";
  assert.equal(isFieldVisible(recentDetail, investigation.fields), true);
  assert.equal(isFieldVisible(nearbyDetail, investigation.fields), true);

  investigation.fields.penyakit_serupa_12bln = "Tidak ada";
  investigation.fields.penyakit_serupa_sekitar = "Tidak ada";
  assert.equal(isFieldVisible(recentDetail, investigation.fields), false);
  assert.equal(isFieldVisible(nearbyDetail, investigation.fields), false);

  investigation.fields.penyakit_serupa_12bln = "Ya";
  investigation.fields.penyakit_serupa_sekitar = "Ya";
  assert.equal(isFieldVisible(recentDetail, investigation.fields), true);
  assert.equal(isFieldVisible(nearbyDetail, investigation.fields), true);

  const legacy = validInvestigation();
  legacy.fields.penyakit_serupa_12bln = true;
  legacy.fields.penyakit_serupa_sekitar = false;
  const normalized = normalizeLegacyDates(legacy);
  assert.equal(normalized.fields.penyakit_serupa_12bln, "Ya");
  assert.equal(normalized.fields.penyakit_serupa_sekitar, "Tidak ada");
});

test("shows and validates custom biosecurity details only when Lainnya is selected", () => {
  const sectionC = formSections.find((section) => section.id === "C");
  const biosecurity = sectionC?.fields.find((definition) => definition.key === "biosekuriti");
  const detail = sectionC?.fields.find((definition) => definition.key === "biosekuriti_lain");
  assert.deepEqual(biosecurity?.options, ["Pagar", "Desinfeksi", "Kandang isolasi", "Ganti pakaian", "Lainnya"]);
  assert.equal(detail?.required, undefined);
  assert.deepEqual(detail?.showWhen, { key: "biosekuriti", includes: "Lainnya" });

  const investigation = validInvestigation();
  investigation.fields.biosekuriti = ["Pagar"];
  investigation.fields.biosekuriti_lain = "";
  assert.deepEqual(validationIssues(investigation), []);

  investigation.fields.biosekuriti = ["Pagar", "Lainnya"];
  assert.deepEqual(validationIssues(investigation), []);

  investigation.fields.biosekuriti_lain = "Sanitasi kandang";
  assert.deepEqual(validationIssues(investigation), []);
  assert.deepEqual(
    fieldSelectionValues(investigation.fields, "biosekuriti", "biosekuriti_lain", "Lainnya"),
    ["Pagar", "Lainnya (Sanitasi kandang)"],
  );
});

test("shows and validates location/environment details only when Lain is selected", () => {
  const sectionB = formSections.find((section) => section.id === "B");
  assert.ok(sectionB?.fields.find((definition) => definition.key === "kondisi_lingkungan")?.options?.includes("Lain"));

  const investigation = validInvestigation();
  investigation.fields.tipe_lokasi = ["Kandang rakyat"];
  investigation.fields.tipe_lokasi_lain = "";
  investigation.fields.kondisi_lingkungan = ["Sawah"];
  investigation.fields.kondisi_lingkungan_lain = "";
  assert.deepEqual(validationIssues(investigation), []);

  investigation.fields.tipe_lokasi = ["Kandang rakyat", "Lain"];
  investigation.fields.kondisi_lingkungan = ["Sawah", "Lain"];
  const missing = validationIssues(investigation);
  assert.ok(missing.includes("Tipe lokasi lainnya wajib diisi."));
  assert.ok(missing.includes("Kondisi lingkungan lainnya wajib diisi."));

  investigation.fields.tipe_lokasi_lain = "Pasar tradisional";
  investigation.fields.kondisi_lingkungan_lain = "Pesisir";
  assert.deepEqual(validationIssues(investigation), []);
  assert.deepEqual(fieldSelectionValues(investigation.fields, "tipe_lokasi", "tipe_lokasi_lain"), [
    "Kandang rakyat",
    "Lain (Pasar tradisional)",
  ]);
  assert.deepEqual(fieldSelectionValues(investigation.fields, "kondisi_lingkungan", "kondisi_lingkungan_lain"), [
    "Sawah",
    "Lain (Pesisir)",
  ]);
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

test("points every date finding at the form section that needs fixing", () => {
  const investigation = validInvestigation();
  investigation.fields.tgl_hewan_pertama_sakit = "2026-01-10";
  investigation.fields.tgl_kasus_terakhir = "2026-01-05";
  investigation.fields.tgl_pemberitahuan = "2999-01-01";
  investigation.tables.timeline = [{ tgl: "2999-01-01", kejadian: "Kasus baru" }];
  investigation.tables.vaksinasi = [{ jenis_vaksin: "PMK", tgl_vaksinasi: "2999-01-02", batch_produsen: "", jml_hewan: "", cakupan_pct: "" }];
  investigation.tables.tindakan_detail = [{ nama: "Isolasi", dilakukan: "Ya", tgl: "2999-01-03", keterangan: "" }];

  const findings = validationFindings(investigation);
  const find = (sectionId: string, needle: string) => findings.find(
    (finding) => finding.sectionId === sectionId && finding.message.includes(needle),
  );

  assert.equal(find("D", "Tanggal kasus terakhir tidak boleh sebelum tanggal pertama sakit.")?.fieldKey, "tgl_kasus_terakhir");
  assert.equal(find("M", "Tanggal pemberitahuan")?.fieldKey, "tgl_pemberitahuan");
  assert.equal(find("E", "Perkembangan kasus")?.tableKey, "timeline");
  assert.equal(find("E", "Riwayat vaksinasi")?.tableKey, "vaksinasi");
  assert.equal(find("M", "Rincian tindakan pengendalian")?.tableKey, "tindakan_detail");
  assert.ok(findings.every((finding) => Number.isInteger(finding.sectionIndex)));
});

test("offers shipping method options in section I", () => {
  const sectionI = formSections.find((section) => section.id === "I");
  const shipping = sectionI?.fields.find((item) => item.key === "cara_kirim");
  assert.equal(shipping?.type, "select");
  assert.deepEqual(shipping?.options, ["Diantar langsung", "Kurir / ekspedisi", "Penjemputan oleh petugas BVet"]);
  assert.equal(sectionI?.fields.some((item) => item.key === "kondisi_sampel_diterima"), false);
});

test("offers laboratory unit options as repeatable destination rows in section I", () => {
  const sectionI = formSections.find((section) => section.id === "I");
  assert.equal(sectionI?.fields.some((item) => item.key === "lab_tujuan"), false);
  const destinationTable = sectionI?.tables?.find((table) => table.key === "lab_tujuan");
  const lab = destinationTable?.columns.find((column) => column.key === "lab_tujuan");
  assert.equal(destinationTable?.columns.length, 1);
  assert.equal(lab?.type, "select");
  assert.deepEqual(lab?.options, ["Bakteriologi", "Bioteknologi", "Parasitologi", "Patologi", "Virologi", "Kesmavet", "Epidemiologi"]);
});

test("uses normal shipping temperature instead of ambient", () => {
  const shippingTemp = formSections
    .find((section) => section.id === "I")
    ?.tables?.find((table) => table.key === "spesimen")
    ?.columns.find((column) => column.key === "suhu_kirim");
  assert.deepEqual(shippingTemp?.options, ["normal", "dingin_2_8C", "beku_min20C"]);

  const animalType = formSections
    .find((section) => section.id === "I")
    ?.tables?.find((table) => table.key === "spesimen")
    ?.columns.find((column) => column.key === "jenis_hewan");
  assert.equal(animalType?.type, "select");
  assert.equal(animalType?.optionsFrom, "populationSpecies");

  const specimenType = formSections
    .find((section) => section.id === "I")
    ?.tables?.find((table) => table.key === "spesimen")
    ?.columns.find((column) => column.key === "jenis_spesimen");
  assert.equal(specimenType?.type, "select");
  assert.ok(specimenType?.options?.includes("Swab mukosa"));
  assert.ok(specimenType?.options?.includes("Darah"));
  assert.ok(specimenType?.options?.includes("Serum"));

  const investigation = validInvestigation();
  investigation.tables.spesimen = [{ kode_sampel: "S-01", suhu_kirim: "ambient" }];
  const normalized = normalizeLegacyDates(investigation);
  assert.equal(normalized.tables.spesimen[0].suhu_kirim, "normal");
});

test("migrates legacy single destination lab into repeatable destination rows", () => {
  const investigation = validInvestigation();
  investigation.fields.lab_tujuan = "Virologi";
  investigation.tables.lab_tujuan = [];
  const normalized = normalizeLegacyDates(investigation);
  assert.equal(normalized.fields.lab_tujuan, undefined);
  assert.deepEqual(normalized.tables.lab_tujuan, [{ lab_tujuan: "Virologi" }]);
  assert.deepEqual(normalizeLegacyDates(normalized), normalized);
});

test("offers requested specimen tests grouped by laboratory in section I", () => {
  const requestedTests = formSections
    .find((section) => section.id === "I")
    ?.tables?.find((table) => table.key === "spesimen")
    ?.columns.find((column) => column.key === "uji_diminta");

  assert.equal(requestedTests?.type, "select");
  assert.deepEqual(requestedTests?.optionGroups?.map((group) => group.label), [
    "Virologi",
    "Bakteriologi",
    "Bioteknologi (PCR)",
    "Patologi",
    "Parasitologi",
    "Kesmavet",
  ]);
  assert.ok(requestedTests?.optionGroups?.find((group) => group.label === "Virologi")?.options.includes("Rabies Pewarnaan Seller's"));
  assert.ok(requestedTests?.optionGroups?.find((group) => group.label === "Bioteknologi (PCR)")?.options.includes("SARS-CoV-2 qRT-PCR"));
  assert.ok(requestedTests?.optionGroups?.find((group) => group.label === "Kesmavet")?.options.includes("Uji Awal Kebusukan (Postma)"));
});

test("stores grouped specimen tests with a unique laboratory prefix", () => {
  const groups = formSections
    .find((section) => section.id === "I")
    ?.tables?.find((table) => table.key === "spesimen")
    ?.columns.find((column) => column.key === "uji_diminta")
    ?.optionGroups ?? [];

  const options = groupedTableOptions(groups);
  const values = options.map((option) => option.value);

  assert.equal(new Set(values).size, values.length);
  assert.ok(values.includes("Virologi · Rabies ELISA Ab"));
  assert.ok(values.includes("Bakteriologi · ALT Enumerasi"));
  assert.ok(values.includes("Kesmavet · ALT Enumerasi"));
  assert.ok(options.every((option) => option.value === `${option.group} · ${option.label}`));
});

test("removes the main finding column and adds year/month units for age in section G", () => {
  const table = formSections.find((section) => section.id === "G")?.tables?.find((item) => item.key === "pemeriksaan_fisik");
  assert.ok(table);
  assert.equal(table.columns.some((column) => column.key === "temuan_utama"), false);
  assert.deepEqual(table.columns.find((column) => column.key === "satuan_umur")?.options, ["tahun", "bulan"]);
});

test("removes the dominant-sign animal count from section F", () => {
  const sectionF = formSections.find((section) => section.id === "F");
  assert.equal(sectionF?.fields.some((definition) => definition.key === "jml_hewan_tanda_dominan"), false);
  assert.ok(sectionF?.fields.some((definition) => definition.key === "tanda_paling_menonjol"));
});

test("removes the treatment result column from section E", () => {
  const treatment = formSections.find((section) => section.id === "E")?.tables?.find((table) => table.key === "pengobatan");
  assert.ok(treatment);
  assert.equal(treatment.columns.some((column) => column.key === "hasil"), false);
});

test("syncs line listing onset dates with the first sick date without overwriting custom dates", () => {
  const rows = [
    { id_hewan: "SP-001", tgl_sakit: "" },
    { id_hewan: "SP-002", tgl_sakit: "2026-01-10" },
    { id_hewan: "SP-003", tgl_sakit: "2026-01-12" },
  ];
  const first = syncLineListingFirstSickDate(rows, "", "2026-01-10");
  assert.deepEqual(first.map((row) => row.tgl_sakit), ["2026-01-10", "2026-01-10", "2026-01-12"]);

  const moved = syncLineListingFirstSickDate(first, "2026-01-10", "2026-01-11");
  assert.deepEqual(moved.map((row) => row.tgl_sakit), ["2026-01-11", "2026-01-11", "2026-01-12"]);

  const cleared = syncLineListingFirstSickDate(moved, "2026-01-11", "");
  assert.equal(cleared, moved);

  const ended = syncLineListingDate(
    [
      { id_hewan: "SP-001", tgl_mati_sembuh: "" },
      { id_hewan: "SP-002", tgl_mati_sembuh: "2026-01-15" },
    ],
    "tgl_mati_sembuh",
    "",
    "2026-01-14",
  );
  assert.deepEqual(ended.map((row) => row.tgl_mati_sembuh), ["2026-01-14", "2026-01-15"]);
});

test("line listing rows still drive the curve when the aggregate table is empty", () => {
  const investigation = createInvestigation();
  investigation.tables.line_listing = [
    { id_hewan: "H-001", tgl_sakit: "2026-12-16", status: "sakit" },
    { id_hewan: "H-002", tgl_sakit: "2026-12-17", status: "sakit" },
    { id_hewan: "H-003", tgl_sakit: "2026-12-17", status: "mati" },
    { id_hewan: "H-004", tgl_sakit: "2026-12-18", status: "sembuh" },
    { id_hewan: "H-005", tgl_sakit: "2026-12-18", status: "sehat" },
  ];
  const curve = buildEpidemicCurve(investigation);
  assert.equal(curve.source, "line_listing");
  assert.equal(curve.datedCases, 4);
  assert.equal(curve.undatedCases, 0);
  assert.equal(curve.excludedHealthy, 1);
});

test("adds animal ID, status, and destination columns to the case timeline", () => {
  const timeline = formSections.find((section) => section.id === "E")?.tables?.find((table) => table.key === "timeline");
  assert.ok(timeline);
  const animalId = timeline.columns.find((column) => column.key === "id_hewan");
  const status = timeline.columns.find((column) => column.key === "status");
  const destination = timeline.columns.find((column) => column.key === "dijual_kemana");
  assert.equal(animalId?.type, "select");
  assert.equal(animalId?.optionsFrom, "animalIds");
  assert.deepEqual(status?.options, ["sembuh", "sakit", "mati", "dijual"]);
  assert.deepEqual(destination?.showWhenRow, { key: "status", equals: "dijual" });

  const investigation = validInvestigation();
  investigation.tables.line_listing = [
    { id_hewan: "SP-001", spesies: "sapi" },
    { id_hewan: "SP-002", spesies: "sapi" },
    { id_hewan: "SP-001", spesies: "sapi" },
  ];
  // Tabel turunan tidak menjadi sumber ID baru; hanya line listing dan field
  // "ID hewan pertama sakit" di Bagian D.
  investigation.tables.pemeriksaan_fisik = [{ id_hewan: "SP-003" }];
  investigation.fields.id_hewan_pertama_sakit = "SP-004";
  assert.deepEqual(getAnimalIds(investigation), ["SP-001", "SP-002", "SP-004"]);
  assert.equal(nextUnusedAnimalId(getAnimalIds(investigation), ["SP-001", "SP-004"]), "SP-002");
  assert.equal(nextUnusedAnimalId(getAnimalIds(investigation), ["SP-001", "SP-002", "SP-004"]), undefined);

  const physical = formSections.find((section) => section.id === "G")?.tables?.find((table) => table.key === "pemeriksaan_fisik");
  const physicalId = physical?.columns.find((column) => column.key === "id_hewan");
  assert.equal(physicalId?.type, "select");
  assert.equal(physicalId?.optionsFrom, "animalIds");
  assert.equal(physicalId?.allowCustom, true);
  assert.equal(physical?.columns.find((column) => column.key === "spesies_ras")?.allowCustom, true);
});

test("syncs animal ID rows into timeline and physical exam tables automatically", () => {
  const investigation = validInvestigation();
  investigation.tables.line_listing = [
    { id_hewan: "SP-001", spesies: "sapi" },
    { id_hewan: "SP-002", spesies: "sapi" },
    { id_hewan: "SP-001", spesies: "sapi" },
  ];

  const synced = syncAnimalIdTables(investigation);
  assert.deepEqual(synced.tables.timeline?.map((row) => row.id_hewan), ["SP-001", "SP-002"]);
  assert.deepEqual(synced.tables.pemeriksaan_fisik?.map((row) => row.id_hewan), ["SP-001", "SP-002"]);
  // Baris hasil sinkronisasi hanya terisi ID hewan.
  assert.ok(synced.tables.timeline?.every((row) => Object.entries(row).every(([key, value]) => key === "id_hewan" || value === "")));

  // Idempoten: sinkronisasi ulang tidak menambah baris baru.
  assert.equal(syncAnimalIdTables(synced), synced);

  // Isian manual pada tabel turunan tidak tertimpa atau terhapus.
  synced.tables.pemeriksaan_fisik = [
    { ...synced.tables.pemeriksaan_fisik![0], suhu_c: "39.5" },
    synced.tables.pemeriksaan_fisik![1],
  ];
  investigation.tables.line_listing = [{ id_hewan: "SP-001", spesies: "sapi" }];
  synced.tables.line_listing = investigation.tables.line_listing;
  const cleaned = syncAnimalIdTables(synced);
  assert.deepEqual(cleaned.tables.pemeriksaan_fisik?.map((row) => row.id_hewan), ["SP-001"]);
  assert.equal(cleaned.tables.pemeriksaan_fisik?.[0].suhu_c, "39.5");

  // Field "ID hewan pertama sakit" juga menjadi sumber ID hewan.
  investigation.fields.id_hewan_pertama_sakit = "SP-009";
  const fromField = syncAnimalIdTables(investigation);
  assert.ok(getAnimalIds(fromField).includes("SP-009"));
  assert.ok(fromField.tables.timeline?.some((row) => row.id_hewan === "SP-009"));
  assert.ok(fromField.tables.pemeriksaan_fisik?.some((row) => row.id_hewan === "SP-009"));
});

test("links species choices in later tables to the population per species table", () => {
  const investigation = validInvestigation();
  investigation.tables.populasi = [
    { spesies: "sapi", spesies_lain: "", populasi_berisiko: "10" },
    { spesies: "kambing", spesies_lain: "", populasi_berisiko: "5" },
    { spesies: "sapi", spesies_lain: "", populasi_berisiko: "3" },
    { spesies: "lain", spesies_lain: "kuda", populasi_berisiko: "2" },
    { spesies: "lain", spesies_lain: "", populasi_berisiko: "0" },
  ];
  assert.deepEqual(getPopulationSpecies(investigation), ["sapi", "kambing", "kuda"]);

  const lineListing = formSections.find((section) => section.id === "D")?.tables?.find((table) => table.key === "line_listing");
  const lineSpecies = lineListing?.columns.find((column) => column.key === "spesies");
  assert.equal(lineSpecies?.type, "select");
  assert.equal(lineSpecies?.optionsFrom, "populationSpecies");

  const physical = formSections.find((section) => section.id === "G")?.tables?.find((table) => table.key === "pemeriksaan_fisik");
  assert.equal(physical?.columns.find((column) => column.key === "spesies_ras")?.suggestionsFrom, "species");

  const nearby = formSections.find((section) => section.id === "J")?.tables?.find((table) => table.key === "peternakan_sekitar");
  assert.equal(nearby?.columns.find((column) => column.key === "spesies")?.suggestionsFrom, "species");
});

test("adds year/month units next to age in the section D line listing", () => {
  const table = formSections.find((section) => section.id === "D")?.tables?.find((item) => item.key === "line_listing");
  assert.ok(table);
  assert.equal(table.columns.some((column) => column.key === "desa_lokasi"), false);
  assert.equal(table.columns.some((column) => column.key === "hasil_lab"), false);
  const ageIndex = table.columns.findIndex((column) => column.key === "umur");
  const unit = table.columns.find((column) => column.key === "satuan_umur");
  assert.ok(ageIndex >= 0);
  assert.equal(table.columns[ageIndex + 1]?.key, "satuan_umur");
  assert.equal(unit?.type, "select");
  assert.deepEqual(unit?.options, ["tahun", "bulan"]);
});

test("computes vaccination coverage automatically from the same-species population at risk", () => {
  const investigation = validInvestigation();
  investigation.tables.vaksinasi = [
    { jenis_vaksin: "PMK", tgl_vaksinasi: "", batch_produsen: "", jml_hewan: "30", cakupan_pct: "999" },
    { jenis_vaksin: "Antraks", tgl_vaksinasi: "", batch_produsen: "", jml_hewan: "10", cakupan_pct: "" },
  ];

  // Populasi tunggal (sapi 100); baris tanpa spesies memakai populasi satu-satunya.
  const synced = syncVaccinationCoverage(investigation);
  assert.equal(synced.tables.vaksinasi[0].cakupan_pct, "30");
  assert.equal(synced.tables.vaksinasi[1].cakupan_pct, "10");
  assert.equal(investigation.tables.vaksinasi[0].cakupan_pct, "999");

  // Penyebut adalah populasi berisiko, bukan "Sehat saat ini".
  synced.tables.populasi = [{ ...synced.tables.populasi[0], jml_sehat_saat_ini: "0", populasi_berisiko: "100" }];
  const withoutHealthy = syncVaccinationCoverage(synced);
  assert.equal(withoutHealthy.tables.vaksinasi[0].cakupan_pct, "30");

  // Populasi 0 → cakupan kosong (ditampilkan "—").
  withoutHealthy.tables.populasi = [{ ...synced.tables.populasi[0], populasi_berisiko: "0" }];
  const zeroPopulation = syncVaccinationCoverage(withoutHealthy);
  assert.equal(zeroPopulation.tables.vaksinasi[0].cakupan_pct, "");

  // Banyak spesies: baris tanpa spesies tidak dapat ditentukan penyebutnya.
  const multi = validInvestigation();
  multi.tables.populasi = [
    { spesies: "sapi", spesies_lain: "", populasi_berisiko: "100", jml_sakit: "20", jml_mati: "5", jml_dipotong_paksa: "0", jml_sehat_saat_ini: "80" },
    { spesies: "kambing", spesies_lain: "", populasi_berisiko: "50", jml_sakit: "5", jml_mati: "0", jml_dipotong_paksa: "0", jml_sehat_saat_ini: "45" },
  ];
  multi.tables.vaksinasi = [
    { jenis_vaksin: "PMK", jml_hewan: "60", cakupan_pct: "" },
    { spesies: "sapi", jenis_vaksin: "PMK", jml_hewan: "60", cakupan_pct: "" },
  ];
  const multiSynced = syncVaccinationCoverage(multi);
  assert.equal(multiSynced.tables.vaksinasi[0].cakupan_pct, "");
  assert.equal(multiSynced.tables.vaksinasi[1].cakupan_pct, "60");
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

test("skips the zoonosis section only when the case is explicitly not zoonotic", () => {
  const investigation = validInvestigation();
  assert.equal(investigation.fields.zoonosis_terkait, undefined);
  assert.equal(isZoonosisCase(investigation), false);

  investigation.fields.zoonosis_terkait = true;
  assert.equal(isZoonosisCase(investigation), true);

  investigation.fields.diagnosis_kerja = "Rabies";
  investigation.fields.zoonosis_kontak_orang = 3;
  investigation.fields.zoonosis_terkait = false;

  assert.equal(hasZoonosisDetails(investigation), true);
  assert.equal(isZoonosisCase(investigation), false);
  assert.equal(isZoonosisAlert(investigation), false);

  const recommendations = generateRecommendations(investigation);
  assert.equal(recommendations.shortTerm.some((item) => item.includes("Dinas Kesehatan")), false);
  assert.equal(recommendations.longTerm.some((item) => item.includes("One Health")), false);
});

test("keeps legacy zoonosis details visible without rewriting the draft", () => {
  const investigation = validInvestigation();
  investigation.fields.diagnosis_kerja = "Rabies";
  investigation.fields.zoonosis_kontak_orang = 2;
  const before = { ...investigation.fields };

  assert.equal(isZoonosisCase(investigation), true);
  assert.equal(isZoonosisAlert(investigation), true);
  assert.equal(investigation.fields.zoonosis_terkait, undefined);
  assert.deepEqual(investigation.fields, before);
});

test("does not validate skipped zoonosis details", () => {
  const investigation = validInvestigation();
  investigation.fields.zoonosis_terkait = false;
  investigation.fields.zoonosis_kontak_orang = -2;
  investigation.fields.zoonosis_lapor_tgl = "2999-01-01";

  const skipped = validationIssues(investigation);
  assert.equal(skipped.some((message) => message.includes("Jumlah orang kontak")), false);
  assert.equal(skipped.some((message) => message.includes("Tanggal laporan Dinkes")), false);

  investigation.fields.zoonosis_terkait = true;
  const enabled = validationIssues(investigation);
  assert.ok(enabled.some((message) => message.includes("Jumlah orang kontak")));
  assert.ok(enabled.some((message) => message.includes("Tanggal laporan Dinkes")));
});

test("generates poisoning-focused recommendations for a poisoning case", () => {
  const investigation = validInvestigation();
  investigation.fields.diagnosis_kerja = "Keracunan rodentisida";
  investigation.fields.penyakit_dicurigai_awal = "Keracunan";

  const recommendations = generateRecommendations(investigation);

  assert.ok(recommendations.shortTerm.some((item) => item.includes("jenis keracunan")));
  assert.ok(recommendations.longTerm.some((item) => item.includes("keracunan")));
});
