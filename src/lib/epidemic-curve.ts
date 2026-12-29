import type { Investigation } from "./investigations";

/**
 * Kurva epidemik disusun dari data yang sudah ada pada formulir investigasi:
 * tanggal sakit per hewan di tabel Line listing (Bagian D). Tidak ada field
 * atau formulir tambahan yang perlu diisi pengguna.
 */
export const EPIDEMIC_PEAK_RATIO = 0.2;
export const EPIDEMIC_CONTINUOUS_RATIO = 0.6;
export const EPIDEMIC_CONTINUOUS_MIN_DAYS = 4;
const MAX_DAILY_POINTS = 366;
const DAY_MS = 86_400_000;

export const EPIDEMIC_MIN_CASES = 5;
export const EPIDEMIC_CURVE_NOTE =
  "Ambang angka (20% dan 60% dari puncak) adalah alat bantu, bukan diagnosis, bukan baku dari Thrusfield, dan belum memperhitungkan masa inkubasi.";

export const EPIDEMIC_MIN_CASES_NOTE =
  "1 formulir investigasi = 1 lokasi/kejadian. Syarat minimal 5 kasus berarti 5 ekor hewan kasus (sakit, mati, atau sembuh) dengan tanggal sakit valid di formulir yang sama — bukan 5 lokasi, bukan 5 formulir, dan bukan syarat sahnya investigasi.";

export const INSUFFICIENT_DATA_REASON =
  "Pola penyebaran belum dapat ditentukan (minimal 5 hewan kasus bertanggal valid di formulir ini).";

export function insufficientDataReason(datedCases: number) {
  return `Pola penyebaran belum dapat ditentukan: baru ada ${datedCases} dari minimal ${EPIDEMIC_MIN_CASES} hewan kasus (sakit, mati, atau sembuh) dengan tanggal sakit valid di formulir ini.`;
}

export type EpidemicPatternKey =
  | "point_source"
  | "continuous_common_source"
  | "propagated"
  | "intermittent";

export type EpidemicPatternStatus = EpidemicPatternKey | "no_data" | "insufficient";

export type EpidemicPatternDefinition = {
  key: EpidemicPatternKey;
  label: string;
  condition: string;
  characteristic: string;
  suspicion: string;
};

export const EPIDEMIC_PATTERNS: EpidemicPatternDefinition[] = [
  {
    key: "point_source",
    label: "Point source",
    condition: "Satu puncak",
    characteristic: "Naik tajam, satu puncak, lalu turun dalam satu masa inkubasi",
    suspicion: "Paparan serentak dari satu sumber",
  },
  {
    key: "continuous_common_source",
    label: "Continuous common source",
    condition: "Minimal 4 hari mencapai 60% dari angka tertinggi",
    characteristic: "Mendatar atau bertahan lama",
    suspicion: "Sumber paparan terus ada, misalnya pakan atau air",
  },
  {
    key: "propagated",
    label: "Propagated",
    condition: "Beberapa puncak, tidak ada yang lebih rendah dari puncak sebelumnya",
    characteristic: "Beberapa puncak yang cenderung membesar",
    suspicion: "Penularan antarhewan",
  },
  {
    key: "intermittent",
    label: "Intermittent",
    condition: "Beberapa puncak, ada yang lebih rendah",
    characteristic: "Puncak tidak teratur",
    suspicion: "Paparan hilang timbul",
  },
];

export type EpidemicCurveGranularity = "day" | "week";

export type EpidemicCurvePoint = {
  key: string;
  date: string;
  label: string;
  fullLabel: string;
  cases: number;
  isPeak: boolean;
  isAboveThreshold: boolean;
};

export type EpidemicCurveSource = "kurva_epidemik" | "line_listing" | null;

export type EpidemicCurve = {
  source: EpidemicCurveSource;
  points: EpidemicCurvePoint[];
  totalCases: number;
  peakCases: number;
  peakDate: string | null;
  peakLabel: string | null;
  peaks: EpidemicCurvePoint[];
  elevatedCount: number;
  longestElevatedRun: number;
  threshold: number;
  durationDays: number;
  granularity: EpidemicCurveGranularity;
  patternKey: EpidemicPatternStatus;
  pattern: EpidemicPatternDefinition | null;
  insufficientReason: string | null;
  datedCases: number;
  undatedCases: number;
  excludedHealthy: number;
  note: string;
};

const shortDayFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });
const longDayFormat = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" });

function rowText(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function parseDay(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day, 12);
  if (
    Number.isNaN(parsed.getTime())
    || parsed.getFullYear() !== year
    || parsed.getMonth() !== month - 1
    || parsed.getDate() !== day
  ) return null;
  return parsed;
}

function isoDay(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(base: Date, offset: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, 12);
}

function diffDays(a: Date, b: Date): number {
  return Math.round((a.getTime() - b.getTime()) / DAY_MS);
}

export function getEpidemicPatternDefinition(key: EpidemicPatternStatus): EpidemicPatternDefinition | null {
  if (key === "no_data" || key === "insufficient") return null;
  return EPIDEMIC_PATTERNS.find((pattern) => pattern.key === key) ?? null;
}

/**
 * Menyusun kurva epidemik harian (atau mingguan bila rentang lebih dari
 * setahun) dan menentukan pola penyebaran otomatis dengan aturan yang sama
 * seperti lembar kerja "Kurva" dan "Aturan Pola".
 */
export function buildEpidemicCurve(investigation: Investigation): EpidemicCurve {
  const rows = investigation.tables?.line_listing ?? [];
  const aggregateRows = investigation.tables?.kurva_epidemik ?? [];
  const counts = new Map<string, number>();
  let datedCases = 0;
  let undatedCases = 0;
  let excludedHealthy = 0;
  let aggregateCases = 0;

  for (const row of aggregateRows) {
    if (Object.values(row).every((value) => rowText(value) === "")) continue;
    const cases = Math.floor(Number(row.jumlah_kasus));
    if (!Number.isFinite(cases) || cases <= 0) continue;
    const onset = parseDay(rowText(row.tanggal));
    if (!onset) continue;
    aggregateCases += cases;
    const key = isoDay(onset);
    counts.set(key, (counts.get(key) ?? 0) + cases);
  }

  // Tabel agregat (Bagian D) dipakai bila sudah berisi; bila kosong, kurva
  // disusun dari line listing seperti sebelumnya.
  let source: EpidemicCurveSource = aggregateCases > 0 ? "kurva_epidemik" : null;

  if (aggregateCases > 0) {
    datedCases = aggregateCases;
    for (const row of rows) {
      if (Object.values(row).every((value) => rowText(value) === "")) continue;
      if (rowText(row.status).toLowerCase() === "sehat") {
        excludedHealthy += 1;
      }
    }
  } else {
    for (const row of rows) {
      if (Object.values(row).every((value) => rowText(value) === "")) continue;
      const status = rowText(row.status).toLowerCase();
      if (status === "sehat") {
        excludedHealthy += 1;
        continue;
      }
      const onset = parseDay(rowText(row.tgl_sakit));
      if (!onset) {
        undatedCases += 1;
        continue;
      }
      datedCases += 1;
      const key = isoDay(onset);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    if (datedCases > 0) source = "line_listing";
  }

  if (datedCases === 0 || counts.size === 0) {
    return {
      source,
      points: [],
      totalCases: 0,
      peakCases: 0,
      peakDate: null,
      peakLabel: null,
      peaks: [],
      elevatedCount: 0,
      longestElevatedRun: 0,
      threshold: 0,
      durationDays: 0,
      granularity: "day",
      patternKey: "no_data",
      pattern: null,
      insufficientReason: null,
      datedCases,
      undatedCases,
      excludedHealthy,
      note: EPIDEMIC_CURVE_NOTE,
    };
  }

  const sortedKeys = [...counts.keys()].sort();
  const start = parseDay(sortedKeys[0]) ?? parseDay(sortedKeys[sortedKeys.length - 1]);
  const end = parseDay(sortedKeys[sortedKeys.length - 1]) ?? start;
  if (!start || !end) {
    return {
      source,
      points: [],
      totalCases: 0,
      peakCases: 0,
      peakDate: null,
      peakLabel: null,
      peaks: [],
      elevatedCount: 0,
      longestElevatedRun: 0,
      threshold: 0,
      durationDays: 0,
      granularity: "day",
      patternKey: "no_data",
      pattern: null,
      insufficientReason: null,
      datedCases,
      undatedCases,
      excludedHealthy,
      note: EPIDEMIC_CURVE_NOTE,
    };
  }

  const durationDays = Math.max(1, diffDays(end, start) + 1);
  const granularity: EpidemicCurveGranularity = durationDays <= MAX_DAILY_POINTS ? "day" : "week";
  const rawPoints: EpidemicCurvePoint[] = [];

  if (granularity === "day") {
    for (let offset = 0; offset < durationDays; offset += 1) {
      const date = addDays(start, offset);
      const key = isoDay(date);
      rawPoints.push({
        key,
        date: key,
        label: shortDayFormat.format(date),
        fullLabel: longDayFormat.format(date),
        cases: counts.get(key) ?? 0,
        isPeak: false,
        isAboveThreshold: false,
      });
    }
  } else {
    const weekCount = Math.ceil(durationDays / 7);
    const weekly = new Array<number>(weekCount).fill(0);
    for (const [key, cases] of counts) {
      const day = parseDay(key);
      if (!day) continue;
      const index = Math.floor(diffDays(day, start) / 7);
      if (index >= 0 && index < weekCount) weekly[index] += cases;
    }
    for (let index = 0; index < weekCount; index += 1) {
      const bucketStart = addDays(start, index * 7);
      const bucketEnd = addDays(start, Math.min(index * 7 + 6, durationDays - 1));
      const key = isoDay(bucketStart);
      rawPoints.push({
        key,
        date: key,
        label: shortDayFormat.format(bucketStart),
        fullLabel: `Minggu ${shortDayFormat.format(bucketStart)} – ${longDayFormat.format(bucketEnd)}`,
        cases: weekly[index],
        isPeak: false,
        isAboveThreshold: false,
      });
    }
  }

  const totalCases = rawPoints.reduce((sum, point) => sum + point.cases, 0);
  const peakCases = rawPoints.reduce((max, point) => Math.max(max, point.cases), 0);
  if (totalCases <= 0 || peakCases <= 0) {
    return {
      source,
      points: rawPoints,
      totalCases: 0,
      peakCases: 0,
      peakDate: null,
      peakLabel: null,
      peaks: [],
      elevatedCount: 0,
      longestElevatedRun: 0,
      threshold: 0,
      durationDays,
      granularity,
      patternKey: "no_data",
      pattern: null,
      insufficientReason: null,
      datedCases,
      undatedCases,
      excludedHealthy,
      note: EPIDEMIC_CURVE_NOTE,
    };
  }

  const threshold = peakCases * EPIDEMIC_CONTINUOUS_RATIO;
  const peakFloor = peakCases * EPIDEMIC_PEAK_RATIO;
  const peakIndices = new Set<number>();
  const peakList: EpidemicCurvePoint[] = [];
  let hasLowerPeak = false;
  let previousPeakValue: number | null = null;

  // Maksimum lokal: deret nilai sama (plateau) dihitung satu puncak.
  let runStart = 0;
  while (runStart < rawPoints.length) {
    const runValue = rawPoints[runStart].cases;
    let runEnd = runStart;
    while (runEnd + 1 < rawPoints.length && rawPoints[runEnd + 1].cases === runValue) {
      runEnd += 1;
    }
    const leftValue = runStart > 0 ? rawPoints[runStart - 1].cases : -1;
    const rightValue = runEnd < rawPoints.length - 1 ? rawPoints[runEnd + 1].cases : -1;
    const isLocalMax = runValue > 0 && runValue > leftValue && runValue > rightValue;
    if (isLocalMax && runValue >= peakFloor) {
      const representativeIndex = runStart;
      peakIndices.add(representativeIndex);
      const peakPoint = rawPoints[representativeIndex];
      if (previousPeakValue !== null && runValue < previousPeakValue) hasLowerPeak = true;
      previousPeakValue = runValue;
      peakList.push(peakPoint);
    }
    runStart = runEnd + 1;
  }

  const points = rawPoints.map((point, index) => ({
    ...point,
    isPeak: peakIndices.has(index),
    isAboveThreshold: point.cases >= threshold,
  }));
  const peaks = points.filter((point) => point.isPeak);
  const elevatedCount = points.filter((point) => point.isAboveThreshold).length;
  let longestElevatedRun = 0;
  let currentElevatedRun = 0;
  for (const point of points) {
    if (point.isAboveThreshold) {
      currentElevatedRun += 1;
      longestElevatedRun = Math.max(longestElevatedRun, currentElevatedRun);
    } else {
      currentElevatedRun = 0;
    }
  }
  const peakPoint = points.find((point) => point.cases === peakCases) ?? null;

  // Urutan deteksi: <5 kasus → data belum cukup; ≥4 hari berturut-turut ≥60%
  // nilai tertinggi → continuous common source; satu puncak → point source;
  // beberapa puncak dengan salah satu lebih rendah dari sebelumnya → intermittent;
  // selain itu → propagated.
  let patternKey: EpidemicPatternStatus;
  let insufficientReason: string | null = null;
  if (totalCases < EPIDEMIC_MIN_CASES) {
    patternKey = "insufficient";
    insufficientReason = insufficientDataReason(datedCases);
  } else if (longestElevatedRun >= EPIDEMIC_CONTINUOUS_MIN_DAYS) {
    patternKey = "continuous_common_source";
  } else if (peaks.length <= 1) {
    patternKey = "point_source";
  } else if (hasLowerPeak) {
    patternKey = "intermittent";
  } else {
    patternKey = "propagated";
  }

  return {
    source,
    points,
    totalCases,
    peakCases,
    peakDate: peakPoint?.date ?? null,
    peakLabel: peakPoint?.fullLabel ?? null,
    peaks,
    elevatedCount,
    longestElevatedRun,
    threshold,
    durationDays,
    granularity,
    patternKey,
    pattern: getEpidemicPatternDefinition(patternKey),
    insufficientReason,
    datedCases,
    undatedCases,
    excludedHealthy,
    note: EPIDEMIC_CURVE_NOTE,
  };
}
