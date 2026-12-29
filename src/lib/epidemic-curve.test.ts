import assert from "node:assert/strict";
import test from "node:test";
import { buildEpidemicCurve, EPIDEMIC_PATTERNS } from "./epidemic-curve";
import { createInvestigation, type Investigation } from "./investigations";

function investigationWithSeries(series: [string, number][]): Investigation {
  const investigation = createInvestigation();
  let index = 0;
  investigation.tables.line_listing = series.flatMap(([date, cases]) =>
    Array.from({ length: cases }, () => {
      index += 1;
      return {
        id_hewan: `H-${index}`,
        spesies: "sapi",
        umur: "2",
        satuan_umur: "tahun",
        jenis_kelamin: "J",
        tgl_sakit: date,
        tgl_mati_sembuh: "",
        status: "sakit",
        divaksin: "Tidak",
      };
    }),
  );
  return investigation;
}

test("classifies a single sharp peak as point source and fills zero-case gaps", () => {
  const curve = buildEpidemicCurve(investigationWithSeries([
    ["2026-01-01", 1],
    ["2026-01-02", 3],
    ["2026-01-03", 7],
    ["2026-01-04", 5],
    ["2026-01-05", 2],
    ["2026-01-06", 1],
  ]));
  assert.equal(curve.patternKey, "point_source");
  assert.equal(curve.totalCases, 19);
  assert.equal(curve.peakCases, 7);
  assert.equal(curve.peaks.length, 1);
  assert.equal(curve.points.length, 6);
  assert.equal(curve.durationDays, 6);
  assert.equal(curve.granularity, "day");
  assert.equal(curve.pattern?.label, "Point source");
});

test("classifies four or more days at 60% of the peak as continuous common source", () => {
  const curve = buildEpidemicCurve(investigationWithSeries([
    ["2026-02-01", 5],
    ["2026-02-02", 6],
    ["2026-02-03", 5],
    ["2026-02-04", 6],
    ["2026-02-05", 5],
  ]));
  assert.equal(curve.patternKey, "continuous_common_source");
  assert.equal(curve.elevatedCount, 5);
  assert.equal(curve.pattern?.label, "Continuous common source");
});

test("classifies rising multiple peaks as propagated", () => {
  const curve = buildEpidemicCurve(investigationWithSeries([
    ["2026-03-01", 2],
    ["2026-03-03", 4],
    ["2026-03-05", 8],
  ]));
  assert.equal(curve.patternKey, "propagated");
  assert.deepEqual(curve.peaks.map((peak) => peak.cases), [2, 4, 8]);
  assert.equal(curve.points[1].cases, 0);
  assert.equal(curve.totalCases, 14);
});

test("classifies multiple peaks with a lower later peak as intermittent", () => {
  const curve = buildEpidemicCurve(investigationWithSeries([
    ["2026-04-01", 4],
    ["2026-04-03", 8],
    ["2026-04-05", 3],
    ["2026-04-07", 8],
  ]));
  assert.equal(curve.patternKey, "intermittent");
  assert.deepEqual(curve.peaks.map((peak) => peak.cases), [4, 8, 3, 8]);
  assert.equal(curve.points[1].cases, 0);
});

test("ignores healthy rows and counts rows without a valid onset date separately", () => {
  const investigation = investigationWithSeries([["2026-05-01", 2]]);
  investigation.tables.line_listing.push(
    { id_hewan: "H-S", spesies: "sapi", status: "sehat", tgl_sakit: "2026-05-02" },
    { id_hewan: "H-U", spesies: "sapi", status: "sakit", tgl_sakit: "" },
    { id_hewan: "", spesies: "", status: "", tgl_sakit: "" },
  );
  const curve = buildEpidemicCurve(investigation);
  assert.equal(curve.totalCases, 2);
  assert.equal(curve.excludedHealthy, 1);
  assert.equal(curve.undatedCases, 1);

  const empty = buildEpidemicCurve(createInvestigation());
  assert.equal(empty.patternKey, "no_data");
  assert.equal(empty.points.length, 0);
  assert.equal(empty.pattern, null);
});

test("reports insufficient data when fewer than five cases exist", () => {
  const curve = buildEpidemicCurve(investigationWithSeries([
    ["2026-06-01", 2],
    ["2026-06-02", 2],
  ]));
  assert.equal(curve.totalCases, 4);
  assert.equal(curve.patternKey, "insufficient");
  assert.equal(curve.pattern, null);
  assert.ok(curve.insufficientReason);
  assert.match(curve.insufficientReason ?? "", /4 dari minimal 5 hewan kasus/);
  assert.match(curve.insufficientReason ?? "", /formulir ini/);
  assert.equal(curve.points.length, 2);
  assert.equal(curve.peaks.length, 1);
});

test("requires four consecutive elevated days for continuous common source", () => {
  const curve = buildEpidemicCurve(investigationWithSeries([
    ["2026-07-01", 6],
    ["2026-07-02", 6],
    ["2026-07-03", 6],
    ["2026-07-05", 6],
    ["2026-07-07", 6],
  ]));
  // 5 hari ≥60% puncak tetapi tidak berturut-turut (ada hari 0 kasus).
  assert.equal(curve.elevatedCount, 5);
  assert.equal(curve.longestElevatedRun, 3);
  assert.equal(curve.patternKey, "propagated");
});

test("counts equal-value plateau as a single peak", () => {
  const curve = buildEpidemicCurve(investigationWithSeries([
    ["2026-08-01", 5],
    ["2026-08-02", 5],
    ["2026-08-03", 5],
  ]));
  assert.equal(curve.totalCases, 15);
  assert.equal(curve.peaks.length, 1);
  assert.equal(curve.patternKey, "point_source");
});

test("classifies the prompt reference series (2,9,6,4,3,1) as point source", () => {
  const curve = buildEpidemicCurve(investigationWithSeries([
    ["2026-12-16", 2],
    ["2026-12-17", 9],
    ["2026-12-18", 6],
    ["2026-12-19", 4],
    ["2026-12-20", 3],
    ["2026-12-21", 1],
  ]));
  assert.equal(curve.totalCases, 25);
  assert.equal(curve.peakCases, 9);
  assert.equal(curve.peaks.length, 1);
  assert.equal(curve.patternKey, "point_source");
  assert.equal(curve.durationDays, 6);
  assert.deepEqual(curve.points.map((point) => point.cases), [2, 9, 6, 4, 3, 1]);
});

test("uses the Bagian D aggregate curve table as primary source and falls back to line listing", () => {
  const investigation = createInvestigation();
  investigation.tables.kurva_epidemik = [
    { tanggal: "2026-12-16", jumlah_kasus: "2" },
    { tanggal: "2026-12-17", jumlah_kasus: "9" },
    { tanggal: "2026-12-18", jumlah_kasus: "6" },
    { tanggal: "2026-12-19", jumlah_kasus: "4" },
    { tanggal: "2026-12-20", jumlah_kasus: "3" },
    { tanggal: "2026-12-21", jumlah_kasus: "1" },
  ];
  investigation.tables.line_listing = [{ tgl_sakit: "2026-12-01", status: "sakit" }];

  const curve = buildEpidemicCurve(investigation);
  assert.equal(curve.source, "kurva_epidemik");
  assert.equal(curve.totalCases, 25);
  assert.equal(curve.datedCases, 25);
  assert.equal(curve.peakCases, 9);
  assert.equal(curve.patternKey, "point_source");
  assert.deepEqual(curve.points.map((point) => point.cases), [2, 9, 6, 4, 3, 1]);

  investigation.tables.kurva_epidemik = [
    { tanggal: "", jumlah_kasus: "" },
    { tanggal: "2026-12-17", jumlah_kasus: "0" },
  ];
  investigation.tables.line_listing = [
    { tgl_sakit: "2026-12-16", status: "sakit" },
    { tgl_sakit: "2026-12-17", status: "mati" },
  ];
  const fallback = buildEpidemicCurve(investigation);
  assert.equal(fallback.source, "line_listing");
  assert.equal(fallback.totalCases, 2);
  assert.equal(fallback.undatedCases, 0);
});

test("aggregates long spans weekly and keeps all four pattern definitions available", () => {
  const curve = buildEpidemicCurve(investigationWithSeries([
    ["2025-01-01", 1],
    ["2026-06-01", 6],
  ]));
  assert.equal(curve.granularity, "week");
  assert.equal(curve.patternKey, "point_source");
  assert.ok(curve.points.length > 0 && curve.points.length < 100);
  assert.deepEqual(
    EPIDEMIC_PATTERNS.map((pattern) => pattern.key),
    ["point_source", "continuous_common_source", "propagated", "intermittent"],
  );
});
