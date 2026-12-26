import assert from "node:assert/strict";
import test from "node:test";
import {
  createInvestigation,
  estimateExposureWindow,
  fieldSelectionValues,
  formSections,
  generateRecommendations,
  getAnimalIds,
  getEpidemiology,
  getIncubationPeriod,
  getNewCaseTrend,
  getPopulationSpecies,
  getSpeciesCalculations,
  getSirAnchorDate,
  getTotals,
  groupedTableOptions,
  hasZoonosisDetails,
  isFieldVisible,
  isZoonosisAlert,
  isZoonosisCase,
  nextUnusedAnimalId,
  normalizeLegacyDates,
  syncAnimalIdTables,
  syncLineListingDate,
  syncLineListingFirstSickDate,
  syncVaccinationCoverage,
  textListValues,
  validationFindings,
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
  assert.equal(stats.population, 0);
  assert.equal(stats.sir.length, 30);
  assert.ok(stats.sir.every((point) => Number.isFinite(point.susceptible) && Number.isFinite(point.infected) && Number.isFinite(point.removed)));
  assert.ok(Number.isFinite(stats.morbidity));
  assert.ok(Number.isFinite(stats.peak));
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
  assert.equal(find("M", "Tanggal pemberitahuan"), undefined);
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

test("computes vaccination coverage automatically from the healthy population", () => {
  const investigation = validInvestigation();
  investigation.tables.vaksinasi = [
    { jenis_vaksin: "PMK", tgl_vaksinasi: "", batch_produsen: "", jml_hewan: "30", cakupan_pct: "999" },
    { jenis_vaksin: "Antraks", tgl_vaksinasi: "", batch_produsen: "", jml_hewan: "10", cakupan_pct: "" },
  ];

  const synced = syncVaccinationCoverage(investigation);
  assert.equal(synced.tables.vaksinasi[0].cakupan_pct, "40");
  assert.equal(synced.tables.vaksinasi[1].cakupan_pct, "13.3");
  assert.equal(investigation.tables.vaksinasi[0].cakupan_pct, "999");

  synced.tables.populasi = [{ ...synced.tables.populasi[0], jml_sehat_saat_ini: "0" }];
  const withoutHealthy = syncVaccinationCoverage(synced);
  assert.equal(withoutHealthy.tables.vaksinasi[0].cakupan_pct, "");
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
