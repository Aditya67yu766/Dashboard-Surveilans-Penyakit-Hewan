"use client";

import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  ChartSpline,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Download,
  Filter,
  Info,
  Layers,
  MapPin,
  PawPrint,
  RotateCcw,
  Search,
  Table2,
  Users,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AnimatedNumber } from "@/components/animated-number";
import { EpidemicCurvePanel } from "@/components/epidemic-curve-panel";

const SirLineChart = dynamic(
  () => import("@/components/charts/sir-line-chart").then((mod) => mod.SirLineChart),
  { ssr: false, loading: () => <div className="chart-empty" style={{ height: 220 }}><span className="skeleton-line skeleton-chart" /></div> },
);
const CaseBarChart = dynamic(
  () => import("@/components/charts/case-bar-chart").then((mod) => mod.CaseBarChart),
  { ssr: false, loading: () => <div className="chart-empty"><span className="skeleton-line skeleton-chart" /></div> },
);
const SpeciesRateChart = dynamic(
  () => import("@/components/charts/species-rate-chart").then((mod) => mod.SpeciesRateChart),
  { ssr: false, loading: () => <div className="chart-empty" style={{ height: 220 }}><span className="skeleton-line skeleton-chart" /></div> },
);

import {
  DEFAULT_PARAMETER_NOTE,
  fieldSelectionValues,
  getCasesPerVillage,
  getEpidemiology,
  getInvestigationTime,
  getLineListingSummary,
  getSirAnchorDate,
  getSpeciesTable,
  getVaccinationRowCoverage,
  isZoonosisCase,
  severityForR0,
  textListValues,
  type FieldValue,
  type FormRow,
  type Investigation,
  type ParameterState,
} from "@/lib/investigations";

const TABS = [
  { id: "3p", label: "3P Insight", icon: Layers },
  { id: "species", label: "Spesies", icon: PawPrint },
  { id: "epidemic", label: "Kurva Epidemik", icon: ChartSpline },
  { id: "sir", label: "Model SIR", icon: Activity },
  { id: "history", label: "Riwayat", icon: ClipboardList },
  { id: "listing", label: "Line listing", icon: Table2 },
] as const;

type TabId = (typeof TABS)[number]["id"];

const LISTING_PAGE_SIZE = 10;
const SIR_HORIZON_DAYS = 30;

const LISTING_COLUMNS = [
  { key: "id_hewan", label: "ID hewan" },
  { key: "spesies", label: "Spesies" },
  { key: "umur", label: "Umur" },
  { key: "satuan_umur", label: "Satuan umur" },
  { key: "jenis_kelamin", label: "Kelamin" },
  { key: "tgl_sakit", label: "Tanggal sakit" },
  { key: "tgl_mati_sembuh", label: "Tanggal mati/sembuh" },
  { key: "status", label: "Status" },
  { key: "divaksin", label: "Divaksin" },
  { key: "desa_kasus", label: "Desa kasus" },
] as const;

type ListingSortKey = (typeof LISTING_COLUMNS)[number]["key"];

const LISTING_SORT_OPTIONS = [
  { value: "default", label: "Urutan asli" },
  { value: "tgl_sakit:asc", label: "Tanggal sakit (terlama)" },
  { value: "tgl_sakit:desc", label: "Tanggal sakit (terbaru)" },
  { value: "id_hewan:asc", label: "ID hewan (A–Z)" },
  { value: "spesies:asc", label: "Spesies (A–Z)" },
  { value: "status:asc", label: "Status (A–Z)" },
  { value: "desa_kasus:asc", label: "Desa kasus (A–Z)" },
] as const;

type ListingEntry = { row: FormRow; village: string };

const filledRow = (row: FormRow) => Object.values(row).some((value) => text(value) !== "—");

function formSectionLink(investigationId: string, section: string) {
  return `/investigasi/baru?id=${encodeURIComponent(investigationId)}&section=${encodeURIComponent(section)}`;
}

function rawText(value: FieldValue | undefined): string {
  if (Array.isArray(value)) return value.join(", ");
  if (value === undefined || value === null || value === false) return "";
  if (value === true) return "Ya";
  return String(value).trim();
}

function numberOrNull(value: FieldValue | undefined): number | null {
  if (value === "" || value === undefined || value === null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function lineListingVillage(row: FormRow, fallbackVillage: string): string {
  const desa = text(row.desa_kasus);
  if (desa !== "—") return desa;
  // Data lama dapat memakai desa_lokasi; kolom baru adalah desa_kasus.
  const legacy = text(row.desa_lokasi);
  if (legacy !== "—") return legacy;
  return fallbackVillage !== "—" ? fallbackVillage : "—";
}

function sortListing(entries: ListingEntry[], sort: string): ListingEntry[] {
  if (sort === "default") return entries;
  const [key, direction] = sort.split(":") as [ListingSortKey, "asc" | "desc"];
  const factor = direction === "desc" ? -1 : 1;
  const valueFor = (entry: ListingEntry) => {
    if (key === "desa_kasus") return entry.village === "—" ? "" : entry.village;
    const value = text(entry.row[key]);
    return value === "—" ? "" : value;
  };
  return [...entries].sort((a, b) => {
    const left = valueFor(a);
    const right = valueFor(b);
    if (left === "" && right === "") return 0;
    if (left === "") return 1;
    if (right === "") return -1;
    return left.localeCompare(right, "id-ID", { numeric: true, sensitivity: "base" }) * factor;
  });
}

function csvEscape(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function htmlEscape(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function listingExportRows(entries: ListingEntry[]): string[][] {
  return entries.map((entry) => [
    rawText(entry.row.id_hewan),
    rawText(entry.row.spesies),
    rawText(entry.row.umur),
    rawText(entry.row.satuan_umur),
    rawText(entry.row.jenis_kelamin),
    rawText(entry.row.tgl_sakit),
    rawText(entry.row.tgl_mati_sembuh),
    rawText(entry.row.status),
    rawText(entry.row.divaksin),
    entry.village === "—" ? "" : entry.village,
  ]);
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportLineListing(entries: ListingEntry[], format: "csv" | "xls", formNumber: string) {
  const headers = LISTING_COLUMNS.map((column) => column.label);
  const rows = listingExportRows(entries);
  const safeNumber = (formNumber || "investigasi").replace(/[^\w.-]+/g, "-");
  if (format === "csv") {
    const body = [headers, ...rows].map((row) => row.map(csvEscape).join(",")).join("\r\n");
    downloadFile(`line-listing-${safeNumber}.csv`, `\uFEFF${body}`, "text/csv;charset=utf-8");
    return;
  }
  const tableRows = [headers, ...rows]
    .map((row) => `<tr>${row.map((cell) => `<td>${htmlEscape(cell)}</td>`).join("")}</tr>`)
    .join("");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><table border="1">${tableRows}</table></body></html>`;
  downloadFile(`line-listing-${safeNumber}.xls`, `\uFEFF${html}`, "application/vnd.ms-excel;charset=utf-8");
}

export function InvestigationInsights({ investigation }: { investigation: Investigation }) {
  const [tab, setTab] = useState<TabId>("3p");
  const [listingSearch, setListingSearch] = useState("");
  const [listingSpecies, setListingSpecies] = useState("semua");
  const [listingStatus, setListingStatus] = useState("semua");
  const [listingSort, setListingSort] = useState("default");
  const [listingPage, setListingPage] = useState(1);

  const detail = useMemo(() => {
    const stats = getEpidemiology(investigation);
    const fields = investigation.fields;
    const speciesTable = getSpeciesTable(investigation);
    const speciesRows = speciesTable.rows.filter(
      (row) => row.population > 0 || row.sick > 0 || row.dead > 0 || row.culled > 0 || row.healthy > 0 || row.vaccinated !== null || row.species !== "Belum dipilih",
    );
    const pengobatan = (investigation.tables.pengobatan ?? []).filter(filledRow);
    const vaksinasi = (investigation.tables.vaksinasi ?? []).filter(filledRow).map((row) => ({
      row,
      coverage: getVaccinationRowCoverage(investigation, row),
    }));
    const timeline = (investigation.tables.timeline ?? []).filter(filledRow);
    const villageField = text(fields.desa);
    const lineListing: ListingEntry[] = (investigation.tables.line_listing ?? []).filter(filledRow).map((row) => ({
      row,
      village: lineListingVillage(row, villageField),
    }));
    const hasPopulation = stats.population > 0;

    const speciesTop = [...speciesRows].sort((a, b) => b.population - a.population).slice(0, 3);
    const speciesMax = Math.max(speciesTop[0]?.population ?? 0, 1);
    const caseEntries = lineListing.filter((entry) => text(entry.row.status).toLowerCase() !== "sehat");

    const placeParts = {
      desa: text(fields.desa),
      kecamatan: text(fields.kecamatan),
      kabupaten: text(fields.kabupaten),
      provinsi: text(fields.provinsi),
    };
    const placeName = placeParts.desa !== "—"
      ? placeParts.desa
      : placeParts.kecamatan !== "—"
        ? placeParts.kecamatan
        : placeParts.kabupaten !== "—"
          ? placeParts.kabupaten
          : placeParts.provinsi !== "—"
            ? placeParts.provinsi
            : "Lokasi belum diisi";
    const placeKnown = placeName !== "Lokasi belum diisi";
    const placePath = [placeParts.kecamatan, placeParts.kabupaten, placeParts.provinsi].filter((value) => value !== "—");
    const locationTypes = fieldSelectionValues(fields, "tipe_lokasi", "tipe_lokasi_lain");
    const environment = fieldSelectionValues(fields, "kondisi_lingkungan", "kondisi_lingkungan_lain");

    const villageCases = getCasesPerVillage(investigation);
    const villageList = villageCases.length
      ? villageCases
      : stats.sick > 0 && placeKnown
        ? [{ name: placeName, cases: stats.sick }]
        : [];
    const villages = villageList.slice(0, 4);
    const villageMax = Math.max(villages[0]?.cases ?? 0, 1);

    const lat = numberOrNull(fields.koordinat_lat);
    const lng = numberOrNull(fields.koordinat_lng);
    const coordsFilled = rawText(fields.koordinat_lat) !== "" || rawText(fields.koordinat_lng) !== "";
    const coordsValid = lat !== null && lng !== null && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
    const coordsInvalid = coordsFilled && !coordsValid;
    const coords = coordsValid ? { lat: lat as number, lng: lng as number } : null;

    const farmRows = (investigation.tables.peternakan_sekitar ?? []).filter(filledRow);
    const farmCountField = numberOrNull(fields.jml_peternakan_sekitar);
    const farmCount = farmCountField !== null ? farmCountField : farmRows.length;
    const farmRadius = numberOrNull(fields.radius_peternakan_km);

    const time = getInvestigationTime(investigation);
    const firstSick = toDate(time.firstSick ?? undefined);
    const lastCase = toDate(time.lastCase ?? undefined);
    const firstDead = toDate(time.firstDead ?? undefined);
    const reported = toDate(time.reported ?? undefined);
    const investigationStart = toDate(fields.tgl_investigasi_mulai);

    const curveMap = new Map<string, number>();
    for (const entry of caseEntries) {
      const day = toDate(entry.row.tgl_sakit);
      if (!day) continue;
      const key = dateKey(day);
      curveMap.set(key, (curveMap.get(key) ?? 0) + 1);
    }
    const curve = [...curveMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, cases]) => ({ label: dayLabel(key), cases }));

    const zoonosisAssessed = isZoonosisCase(investigation);
    const humanContact = zoonosisAssessed ? numberOrNull(fields.zoonosis_kontak_orang) : null;
    const humanSymptom = zoonosisAssessed ? numberOrNull(fields.zoonosis_orang_bergejala) : null;
    const owners = textListValues(fields.pemilik_nama);

    const summary = getLineListingSummary(investigation);

    const similar = {
      recentFlag: text(fields.penyakit_serupa_12bln),
      recentDetail: text(fields.penyakit_serupa_12bln_detail),
      nearbyFlag: text(fields.penyakit_serupa_sekitar),
      nearbyDetail: text(fields.penyakit_serupa_sekitar_detail),
    };

    const rateChart = speciesRows
      .filter((row) => row.morbidity !== null || row.cfr !== null)
      .map((row) => ({
        species: row.species,
        morbidity: round1(row.morbidity ?? 0),
        cfr: round1(row.cfr ?? 0),
      }));

    return {
      stats,
      fields,
      speciesTable,
      speciesRows,
      hasPopulation,
      pengobatan,
      vaksinasi,
      timeline,
      lineListing,
      caseEntries,
      placeParts,
      placeName,
      placeKnown,
      placePath,
      locationTypes,
      environment,
      villages,
      villageCount: villageList.length,
      villageMax,
      coords,
      coordsInvalid,
      farmRows,
      farmCount,
      farmRadius,
      time,
      firstSick,
      lastCase,
      firstDead,
      reported,
      investigationStart,
      curve,
      zoonosisAssessed,
      humanContact,
      humanSymptom,
      reporterName: text(fields.nama_pelapor),
      reporterContact: text(fields.kontak_pelapor),
      ownerNames: owners.join(", "),
      ownerContact: text(fields.pemilik_kontak),
      speciesTop,
      speciesMax,
      summary,
      similar,
      rateChart,
      hasMultipleSpecies: speciesRows.length > 1,
    };
  }, [investigation]);

  const sirAnchor = useMemo(() => getSirAnchorDate(investigation.fields), [investigation.fields]);

  const listingSpeciesOptions = useMemo(
    () => [...new Set(detail.lineListing.map((entry) => text(entry.row.spesies)).filter((species) => species !== "—"))].sort(),
    [detail.lineListing],
  );
  const listingCandidates = useMemo(() => {
    const query = listingSearch.trim().toLowerCase();
    return detail.lineListing.filter((entry) => {
      const row = entry.row;
      if (listingSpecies !== "semua" && text(row.spesies) !== listingSpecies) return false;
      if (listingStatus !== "semua" && text(row.status).toLowerCase() !== listingStatus) return false;
      if (!query) return true;
      return [
        row.id_hewan,
        row.spesies,
        row.status,
        row.divaksin,
        row.tgl_sakit,
        row.tgl_mati_sembuh,
        entry.village,
      ].some((value) => text(value).toLowerCase().includes(query));
    });
  }, [detail.lineListing, listingSearch, listingSpecies, listingStatus]);
  const sortedListing = useMemo(() => sortListing(listingCandidates, listingSort), [listingCandidates, listingSort]);
  const listingTotalPages = Math.max(1, Math.ceil(sortedListing.length / LISTING_PAGE_SIZE));
  const listingCurrentPage = Math.min(listingPage, listingTotalPages);
  const listingPageRows = sortedListing.slice(
    (listingCurrentPage - 1) * LISTING_PAGE_SIZE,
    listingCurrentPage * LISTING_PAGE_SIZE,
  );
  const listingChart = useMemo(() => {
    const casesByDate = new Map<string, number>();
    for (const entry of sortedListing) {
      if (text(entry.row.status).toLowerCase() === "sehat") continue;
      const onset = toDate(entry.row.tgl_sakit);
      if (!onset) continue;
      const key = dateKey(onset);
      casesByDate.set(key, (casesByDate.get(key) ?? 0) + 1);
    }
    return [...casesByDate.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([key, cases]) => ({ label: dayLabel(key), cases }));
  }, [sortedListing]);
  const listingStatusCounts = useMemo(() => sortedListing.reduce(
    (counts, entry) => {
      const status = text(entry.row.status).toLowerCase();
      if (status === "sakit") counts.sakit += 1;
      else if (status === "mati") counts.mati += 1;
      else if (status === "sembuh") counts.sembuh += 1;
      else if (status === "sehat") counts.sehat += 1;
      return counts;
    },
    { sakit: 0, mati: 0, sembuh: 0, sehat: 0 },
  ), [sortedListing]);

  const severity = severityForR0(detail.stats.r0);
  const stats = detail.stats;
  const params = stats.params;
  const sirApplicable = stats.sirApplicable && stats.initial !== null;
  const draft = investigation.status === "draft";

  const contactFootLabel = !detail.zoonosisAssessed
    ? "Tidak dinilai"
    : detail.humanContact === null
      ? "Kontak belum diisi"
      : detail.humanContact > 0
        ? `${num(detail.humanContact)} orang kontak`
        : "Tanpa kontak";
  const symptomFootChip = detail.zoonosisAssessed && detail.humanSymptom !== null && detail.humanSymptom > 0
    ? `${num(detail.humanSymptom)} bergejala`
    : null;
  const humanContactText = !detail.zoonosisAssessed
    ? "Tidak dinilai"
    : detail.humanContact === null
      ? "Belum diisi"
      : `${num(detail.humanContact)} orang`;
  const humanSymptomText = !detail.zoonosisAssessed
    ? "Tidak dinilai"
    : detail.humanSymptom === null
      ? "Belum diisi"
      : `${num(detail.humanSymptom)} orang`;

  const delay = detail.time.reportDelay;
  const delayText = delay === null
    ? "—"
    : delay === 0
      ? "Hari sama"
      : delay > 0
        ? `+${num(delay)} hari`
        : `${num(delay)} hari`;
  const incubationText = `${formatParamValue(params.incubationMin.value)}–${formatParamValue(params.incubationMax.value)} hari`;
  const incubationDefault = params.incubationMin.isDefault || params.incubationMax.isDefault;

  const sirFormLink = !stats.r0Applicable && (detail.fields.kategori_penyebab ?? "") !== "Infeksius"
    ? formSectionLink(investigation.id, "A")
    : !detail.hasPopulation
      ? formSectionLink(investigation.id, "D")
      : formSectionLink(investigation.id, "lampiran");
  const sirFormLabel = !stats.r0Applicable && (detail.fields.kategori_penyebab ?? "") !== "Infeksius"
    ? "Buka Bagian A · kategori penyebab"
    : !detail.hasPopulation
      ? "Buka Bagian D · populasi"
      : "Buka Lampiran & parameter";

  return (
    <div className="analytics-workspace" key={investigation.id}>
      <div className="insight-metrics anim-rise" style={{ "--d": "120ms" } as React.CSSProperties}>
        <Metric label="Populasi berisiko" value={stats.population} caption="ekor" />
        <Metric label="Hewan sakit" value={stats.sick} caption="ekor" />
        <Metric label="Kematian" value={stats.dead} caption="ekor" />
        <Metric
          label="Morbiditas"
          value={stats.morbidity ?? "—"}
          caption={stats.morbidity === null ? stats.morbidityReason ?? "Penyebut kosong." : "sakit ÷ populasi berisiko"}
          format={pctFixed}
        />
        <Metric
          label="CFR"
          value={stats.cfr ?? "—"}
          caption={stats.cfr === null ? stats.cfrReason ?? "Belum ada hewan sakit." : "mati ÷ sakit"}
          format={pctFixed}
        />
        <Metric
          label="Estimasi R₀"
          value={stats.r0 === null ? "—" : stats.r0}
          format={(value) => value.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          caption={stats.r0 === null
            ? stats.r0Reason ?? "Belum dihitung"
            : `${severity.label}${stats.r0UsesDefault ? ` · ${DEFAULT_PARAMETER_NOTE}` : ""}`}
          tone={stats.r0 === null ? "neutral" : severity.tone}
        />
      </div>

      <section className="panel analytics-card anim-rise" style={{ "--d": "200ms" } as React.CSSProperties}>
        <div className="analytics-card-head">
          <div className="insight-segments" role="tablist" aria-label="Tampilan analitik">
            {TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`insight-segment${active ? " active" : ""}`}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={14} /> {item.label}
                </button>
              );
            })}
          </div>
          <div className="analytics-card-tags">
            {draft && <span className="insight-tag insight-tag-draft">Draft</span>}
            <span className="insight-tag">{detail.lineListing.length > 0 ? `${num(detail.lineListing.length)} baris line listing` : "Belum ada line listing"}</span>
          </div>
        </div>

        <div className="insight-body">
          {tab === "3p" && (
            <div className="insight-pane" role="tabpanel">
              <div className="p3-grid">
                <P3Card
                  tone="person"
                  icon={Users}
                  title="Person"
                  subtitle="Hewan & manusia"
                  foot={
                    <>
                      <span className="p3-foot-item">
                        <Users size={11} /> {contactFootLabel}
                      </span>
                      {symptomFootChip && <span className="p3-foot-chip">{symptomFootChip}</span>}
                    </>
                  }
                >
                  <div className="p3-hero">
                    <strong>
                      <AnimatedNumber value={stats.population} format={(value) => num(Math.round(value))} />
                    </strong>
                    <span>ekor berisiko</span>
                  </div>
                  <div className="p3-chips">
                    <span className="p3-chip">{num(stats.sick)} sakit</span>
                    <span className="p3-chip">{num(stats.dead)} mati</span>
                    <span className="p3-chip">{detail.speciesRows.length} spesies</span>
                  </div>
                  <div className="p3-block">
                    <span className="p3-label">Spesies</span>
                    {detail.speciesTop.length ? (
                      <P3Bars
                        rows={detail.speciesTop.map((row) => ({ label: row.species, value: row.population }))}
                        max={detail.speciesMax}
                      />
                    ) : (
                      <p className="p3-empty">
                        Belum ada data populasi.{" "}
                        <Link href={formSectionLink(investigation.id, "D")}>Isi Bagian D</Link>
                      </p>
                    )}
                  </div>
                  <div className="p3-block p3-block-grow">
                    <span className="p3-label">Pelapor, pemilik &amp; kontak manusia</span>
                    <dl className="p3-kv">
                      <div>
                        <dt>Pelapor</dt>
                        <dd>
                          {detail.reporterName === "—" ? "Belum diisi" : detail.reporterName}
                          {detail.reporterContact !== "—" && <small>{detail.reporterContact}</small>}
                        </dd>
                      </div>
                      <div>
                        <dt>Pemilik</dt>
                        <dd>
                          {detail.ownerNames || "Belum diisi"}
                          {detail.ownerContact !== "—" && <small>{detail.ownerContact}</small>}
                        </dd>
                      </div>
                      <div>
                        <dt>Orang kontak</dt>
                        <dd>{humanContactText}</dd>
                      </div>
                      <div>
                        <dt>Orang bergejala</dt>
                        <dd>{humanSymptomText}</dd>
                      </div>
                    </dl>
                    {!detail.zoonosisAssessed && (
                      <p className="p3-empty p3-empty-note">
                        Bagian K (zoonosis) dilewati atau belum dinilai — data kontak manusia ditampilkan &ldquo;Tidak dinilai&rdquo;.{" "}
                        <Link href={formSectionLink(investigation.id, "K")}>Buka Bagian K</Link>
                      </p>
                    )}
                  </div>
                </P3Card>

                <P3Card
                  tone="place"
                  icon={MapPin}
                  title="Place"
                  subtitle="Lokasi & sebaran"
                  foot={
                    <>
                      <span className="p3-foot-item">
                        <MapPin size={11} />{" "}
                        {detail.coords
                          ? `${detail.coords.lat.toFixed(4)}, ${detail.coords.lng.toFixed(4)}`
                          : detail.coordsInvalid
                            ? "Koordinat tidak valid"
                            : "Tanpa koordinat"}
                      </span>
                      <span className="p3-foot-item">{num(detail.farmCount)} peternakan sekitar</span>
                    </>
                  }
                >
                  <div className="p3-hero p3-hero-place">
                    <strong title={detail.placeName}>{detail.placeName}</strong>
                    <span>{detail.placePath.join(" · ") || "Wilayah belum lengkap"}</span>
                  </div>
                  <div className="p3-chips">
                    {detail.locationTypes.slice(0, 3).map((type) => (
                      <span className="p3-chip" key={type}>{type}</span>
                    ))}
                    <span className="p3-chip">{detail.locationTypes.length} tipe lokasi</span>
                    <span className="p3-chip">{num(detail.villageCount)} desa/lokasi kasus</span>
                  </div>
                  <div className="p3-block">
                    <span className="p3-label">Wilayah administrasi</span>
                    <dl className="p3-kv">
                      <div><dt>Desa/Kelurahan</dt><dd>{detail.placeParts.desa === "—" ? "Belum diisi" : detail.placeParts.desa}</dd></div>
                      <div><dt>Kecamatan</dt><dd>{detail.placeParts.kecamatan === "—" ? "Belum diisi" : detail.placeParts.kecamatan}</dd></div>
                      <div><dt>Kabupaten/Kota</dt><dd>{detail.placeParts.kabupaten === "—" ? "Belum diisi" : detail.placeParts.kabupaten}</dd></div>
                      <div><dt>Provinsi</dt><dd>{detail.placeParts.provinsi === "—" ? "Belum diisi" : detail.placeParts.provinsi}</dd></div>
                    </dl>
                  </div>
                  <div className="p3-block">
                    <span className="p3-label">Kasus per desa</span>
                    {detail.villages.length ? (
                      <P3Bars
                        rows={detail.villages.map((row) => ({ label: row.name, value: row.cases }))}
                        max={detail.villageMax}
                      />
                    ) : (
                      <p className="p3-empty">
                        Belum ada sebaran kasus.{" "}
                        <Link href={formSectionLink(investigation.id, "D")}>Isi desa kasus di Bagian D</Link>
                      </p>
                    )}
                  </div>
                  {detail.coordsInvalid && (
                    <div className="p3-block">
                      <p className="p3-empty p3-empty-note">
                        Koordinat di luar rentang valid (latitude −90 s.d. 90, longitude −180 s.d. 180).{" "}
                        <Link href={formSectionLink(investigation.id, "B")}>Perbaiki di Bagian B</Link>
                      </p>
                    </div>
                  )}
                  <div className="p3-block p3-block-grow">
                    <span className="p3-label">Peternakan sekitar &amp; lingkungan</span>
                    <dl className="p3-kv">
                      <div><dt>Jumlah peternakan</dt><dd>{num(detail.farmCount)}</dd></div>
                      <div><dt>Radius</dt><dd>{detail.farmRadius === null ? "—" : `${num(detail.farmRadius)} km`}</dd></div>
                      <div><dt>Kondisi lingkungan</dt><dd>{detail.environment.length ? detail.environment.join(", ") : "Belum diisi"}</dd></div>
                    </dl>
                    {detail.farmRows.length === 0 && detail.farmCount === 0 && (
                      <p className="p3-empty p3-empty-note">
                        Belum ada data peternakan sekitar.{" "}
                        <Link href={formSectionLink(investigation.id, "J")}>Isi Bagian J</Link>
                      </p>
                    )}
                  </div>
                </P3Card>

                <P3Card
                  tone="time"
                  icon={Clock3}
                  title="Time"
                  subtitle="Kronologi kasus"
                  foot={
                    <>
                      <span className="p3-foot-item">
                        Kasus → lapor <strong>{delayText}</strong>
                      </span>
                      <span className="p3-foot-item">
                        Mati pertama <strong>{detail.firstDead ? fullDay(detail.firstDead) : "—"}</strong>
                      </span>
                    </>
                  }
                >
                  <div className="p3-hero">
                    <strong>{detail.time.durationDays === null ? "—" : num(detail.time.durationDays)}</strong>
                    <span>{detail.time.durationDays === null ? "rentang kasus" : "hari"}</span>
                  </div>
                  <div className="p3-chips">
                    <span className="p3-chip">Awal {detail.firstSick ? fullDay(detail.firstSick) : "—"}</span>
                    <span className="p3-chip">Akhir {detail.lastCase ? fullDay(detail.lastCase) : "—"}</span>
                    <span className="p3-chip">Lapor {detail.reported ? fullDay(detail.reported) : "—"}</span>
                  </div>
                  <div className="p3-block">
                    <span className="p3-label">Rincian waktu</span>
                    <dl className="p3-kv">
                      <div><dt>Pertama sakit</dt><dd>{detail.firstSick ? fullDay(detail.firstSick) : "Belum diisi"}</dd></div>
                      <div>
                        <dt>Kasus terakhir</dt>
                        <dd>
                          {detail.lastCase ? fullDay(detail.lastCase) : "Belum diisi"}
                          {detail.time.lastCaseSource === "line_listing" && <small>dari tanggal sakit terbaru line listing</small>}
                          {detail.time.lastCaseSource === "kurva_epidemik" && <small>dari tanggal terbaru tabel kurva epidemik</small>}
                        </dd>
                      </div>
                      <div><dt>Laporan diterima</dt><dd>{detail.reported ? fullDay(detail.reported) : "Belum diisi"}</dd></div>
                      <div><dt>Investigasi mulai</dt><dd>{detail.investigationStart ? fullDay(detail.investigationStart) : "Belum diisi"}</dd></div>
                      <div>
                        <dt>Jeda lapor</dt>
                        <dd>
                          {delayText}
                          {delay !== null && delay < 0 && <small>laporan tercatat sebelum tanggal sakit pertama</small>}
                        </dd>
                      </div>
                    </dl>
                    {delay !== null && delay < 0 && (
                      <p className="p3-empty p3-empty-note">Periksa kembali tanggal laporan diterima atau tanggal pertama sakit.</p>
                    )}
                  </div>
                  <div className="p3-block p3-block-chart p3-block-grow">
                    <span className="p3-label">Kurva kasus</span>
                    {detail.curve.length ? (
                      <div className="p3-chart">
                        <CaseBarChart data={detail.curve} variant="mini" />
                      </div>
                    ) : (
                      <p className="p3-empty">
                        Belum ada tanggal kasus.{" "}
                        <Link href={formSectionLink(investigation.id, "D")}>Isi tanggal sakit di Bagian D</Link>
                      </p>
                    )}
                  </div>
                </P3Card>
              </div>
            </div>
          )}

          {tab === "species" && (
            <div className="insight-pane" role="tabpanel">
              <div className="insight-pane-head">
                <div>
                  <h3>Angka serangan per spesies</h3>
                  <p>
                    Morbiditas = sakit ÷ populasi berisiko · Mortalitas = mati ÷ populasi berisiko · CFR = mati ÷ sakit ·
                    Cakupan vaksinasi = divaksin ÷ populasi berisiko spesies yang sama
                  </p>
                </div>
                <span className="insight-tag">{detail.speciesRows.length} spesies</span>
              </div>
              {detail.speciesRows.length === 0 ? (
                <InsightEmpty
                  icon={PawPrint}
                  text="Belum ada data populasi per spesies pada investigasi ini."
                  href={formSectionLink(investigation.id, "D")}
                  linkLabel="Buka Bagian D"
                />
              ) : (
                <>
                  <div className="insight-table-wrap">
                    <table className="insight-table">
                      <thead>
                        <tr>
                          <th>Spesies</th>
                          <th className="num">Populasi berisiko</th>
                          <th className="num">Sakit</th>
                          <th className="num">Mati</th>
                          <th className="num">Dipotong paksa</th>
                          <th className="num">Sehat saat ini</th>
                          <th>Morbiditas</th>
                          <th>Mortalitas</th>
                          <th>CFR</th>
                          <th>Cakupan vaksinasi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.speciesRows.map((row, index) => (
                          <tr key={`${row.species}-${index}`}>
                            <td className="insight-species">{row.species}</td>
                            <td className="num">{num(row.population)}</td>
                            <td className="num">{num(row.sick)}</td>
                            <td className="num">{num(row.dead)}</td>
                            <td className="num">{num(row.culled)}</td>
                            <td className="num">{num(row.healthy)}</td>
                            <td><RateCell value={row.morbidity} reason={row.morbidityReason} /></td>
                            <td><RateCell value={row.mortality} reason={row.mortalityReason} /></td>
                            <td><RateCell value={row.cfr} reason={row.cfrReason} tone="danger" /></td>
                            <td>
                              <CoverageCell
                                value={row.vaccinationCoverage}
                                reason={row.vaccinationReason}
                                excess={row.vaccinationExcess}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="insight-total-row">
                          <td className="insight-species">{detail.speciesTable.total.species}</td>
                          <td className="num">{num(detail.speciesTable.total.population)}</td>
                          <td className="num">{num(detail.speciesTable.total.sick)}</td>
                          <td className="num">{num(detail.speciesTable.total.dead)}</td>
                          <td className="num">{num(detail.speciesTable.total.culled)}</td>
                          <td className="num">{num(detail.speciesTable.total.healthy)}</td>
                          <td><RateCell value={detail.speciesTable.total.morbidity} reason={detail.speciesTable.total.morbidityReason} /></td>
                          <td><RateCell value={detail.speciesTable.total.mortality} reason={detail.speciesTable.total.mortalityReason} /></td>
                          <td><RateCell value={detail.speciesTable.total.cfr} reason={detail.speciesTable.total.cfrReason} tone="danger" /></td>
                          <td>
                            <CoverageCell
                              value={detail.speciesTable.total.vaccinationCoverage}
                              reason={detail.speciesTable.total.vaccinationReason}
                              excess={detail.speciesTable.total.vaccinationExcess}
                            />
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <p className="insight-footnote">
                    Total dihitung dari jumlah semua baris spesies (bukan rata-rata persentase). Tanda &ldquo;—&rdquo; berarti penyebut kosong atau 0;
                    arahkan kursor untuk melihat alasannya. Cakupan &gt;100% ditandai agar diperiksa kembali.
                  </p>
                  {detail.rateChart.length > 0 && (
                    <section className="species-chart-card" aria-label="Grafik perbandingan morbiditas dan CFR per spesies">
                      <div className="species-chart-head">
                        <div>
                          <strong>Perbandingan morbiditas dan CFR</strong>
                          <span>Nilai spesies dengan penyebut 0 ditampilkan 0 pada grafik dan &ldquo;—&rdquo; pada tabel.</span>
                        </div>
                      </div>
                      <div className="species-chart">
                        <SpeciesRateChart data={detail.rateChart} />
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>
          )}

          {tab === "epidemic" && (
            <div className="insight-pane" role="tabpanel">
              <EpidemicCurvePanel investigation={investigation} />
            </div>
          )}

          {tab === "sir" && (
            <div className="insight-pane" role="tabpanel">
              <div className="insight-pane-head">
                <div>
                  <h3>Model SIR · {SIR_HORIZON_DAYS} hari</h3>
                  <p>Estimasi ilustratif, bukan peramalan resmi</p>
                </div>
                <span className="insight-tag">{sirApplicable ? "Aktif · penyebab infeksius" : "Model SIR tidak berlaku"}</span>
              </div>
              {sirApplicable && stats.initial ? (
                <>
                  <div className="insight-sir-grid">
                    <div className="insight-chart">
                      <SirLineChart
                        data={stats.sir}
                        anchor={sirAnchor}
                        peakDay={stats.peakDay}
                        peakAtBoundary={stats.peakDay >= SIR_HORIZON_DAYS}
                        showLegend
                        removedLabel="Removed (pulih/keluar)"
                      />
                    </div>
                    <aside className="insight-params">
                      <div className="peak-card">
                        <span>{stats.peakDay >= SIR_HORIZON_DAYS ? `Tertinggi · ${SIR_HORIZON_DAYS} hari` : "Puncak proyeksi I"}</span>
                        <strong>Hari {num(stats.peakDay)}</strong>
                        <small>{num(stats.peak)} hewan terinfeksi</small>
                      </div>
                      <dl className="param-list">
                        <ParamRow label="N · populasi berisiko" value={num(stats.initial.N)} />
                        <ParamRow label="I₀ · sakit aktif" value={num(stats.initial.I0)} />
                        <ParamRow label="R₀ awal · removed" value={num(stats.initial.R0awal)} />
                        <ParamRow label="S₀ · rentan" value={num(stats.initial.S0)} />
                        <ParamRow label="β · kontak × transmisi" value={formatParamValue(stats.initial.beta, 3)} />
                        <ParamRow label="γ · 1 ÷ periode infeksius" value={formatParamValue(stats.initial.gamma, 4)} />
                        <ParamRow
                          label="R₀ = β ÷ γ"
                          value={stats.r0 === null ? "—" : stats.r0.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        />
                      </dl>
                      <dl className="param-list">
                        <ParamRow
                          label="Inkubasi"
                          value={incubationText}
                          note={incubationDefault ? DEFAULT_PARAMETER_NOTE : undefined}
                        />
                        <ParamRow
                          label="Periode infeksius"
                          value={paramValueWithUnit(params.infectiousPeriod, "hari")}
                          note={params.infectiousPeriod.isDefault ? DEFAULT_PARAMETER_NOTE : undefined}
                        />
                        <ParamRow
                          label="Laju kontak"
                          value={paramValueWithUnit(params.contactRate, "/ hari")}
                          note={params.contactRate.isDefault ? DEFAULT_PARAMETER_NOTE : undefined}
                        />
                        <ParamRow
                          label="Prob. transmisi"
                          value={params.transmission.value === null ? "—" : pct(params.transmission.value * 100)}
                          note={params.transmission.isDefault ? DEFAULT_PARAMETER_NOTE : undefined}
                        />
                      </dl>
                    </aside>
                  </div>
                  <div className="sir-notes">
                    <p className="sir-disclaimer">
                      <Info size={13} aria-hidden="true" />
                      <span>
                        Estimasi ilustratif, bukan peramalan resmi. β = laju kontak × probabilitas transmisi; γ = 1 ÷ periode infeksius;
                        I₀ = hewan sakit aktif (minimal 1); R₀ awal = mati + dipotong paksa + sembuh; S₀ = max(0, N − I₀ − R₀ awal).
                      </span>
                    </p>
                    {detail.hasMultipleSpecies && (
                      <p className="sir-disclaimer">
                        <AlertTriangle size={13} aria-hidden="true" />
                        <span>
                          Terdapat {detail.speciesRows.length} spesies pada data populasi: model menganggap populasi tercampur homogen
                          (homogeneous mixing) lintas spesies.
                        </span>
                      </p>
                    )}
                    {params.usesDefault && (
                      <p className="sir-disclaimer">
                        <Info size={13} aria-hidden="true" />
                        <span>Parameter bertanda &ldquo;{DEFAULT_PARAMETER_NOTE}&rdquo; memakai nilai bawaan formulir sampai diverifikasi petugas.</span>
                      </p>
                    )}
                  </div>
                </>
              ) : (
                <div className="insight-empty insight-sir-empty insight-sir-blocked">
                  <span><Activity size={16} /></span>
                  <div>
                    <p><strong>Model SIR tidak berlaku.</strong> {stats.sirReason ?? "Model SIR memerlukan penyebab Infeksius, populasi berisiko, dan parameter penularan yang valid."}</p>
                    <p>
                      Model SIR hanya dihitung untuk penyakit berkategori <strong>Infeksius</strong> dengan populasi berisiko dan parameter
                      penularan lengkap. Untuk keracunan atau penyebab non-infeksius, R₀ dan SIR dinonaktifkan.
                    </p>
                    <p className="insight-empty-action">
                      <Link href={sirFormLink}>{sirFormLabel}</Link>
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "history" && (
            <div className="insight-pane" role="tabpanel">
              <div className="insight-history-grid">
                <section className="insight-subcard">
                  <div className="subcard-head">
                    <h3>Pengobatan sebelum investigasi</h3>
                    <span className="insight-tag">{detail.pengobatan.length} catatan</span>
                  </div>
                  {detail.pengobatan.length === 0 ? (
                    <InsightEmpty
                      icon={ClipboardList}
                      text="Belum ada catatan pengobatan pada Bagian E."
                      href={formSectionLink(investigation.id, "E")}
                      linkLabel="Buka Bagian E"
                      compact
                    />
                  ) : (
                    <div className="insight-table-wrap insight-subtable">
                      <table className="insight-table">
                        <thead>
                          <tr><th>Obat</th><th>Dosis / cara</th><th>Satuan</th><th>Tanggal</th><th>Pemberi</th></tr>
                        </thead>
                        <tbody>
                          {detail.pengobatan.map((row, index) => (
                            <tr key={index}>
                              <td><span className="insight-species">{text(row.jenis_obat)}</span></td>
                              <td>{text(row.dosis_cara)}</td>
                              <td>{text(row.satuan_dosis)}</td>
                              <td>{date(row.tgl_pemberian)}</td>
                              <td>{text(row.diberikan_oleh)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="insight-subcard">
                  <div className="subcard-head">
                    <h3>Riwayat vaksinasi</h3>
                    <span className="insight-tag">{detail.vaksinasi.length} catatan</span>
                  </div>
                  {detail.vaksinasi.length === 0 ? (
                    <InsightEmpty
                      icon={Activity}
                      text="Belum ada catatan vaksinasi pada Bagian E."
                      href={formSectionLink(investigation.id, "E")}
                      linkLabel="Buka Bagian E"
                      compact
                    />
                  ) : (
                    <>
                      <div className="insight-table-wrap insight-subtable">
                        <table className="insight-table">
                          <thead>
                            <tr><th>Spesies</th><th>Vaksin</th><th>Tanggal</th><th>Batch / produsen</th><th className="num">Hewan</th><th className="num">Cakupan</th></tr>
                          </thead>
                          <tbody>
                            {detail.vaksinasi.map(({ row, coverage }, index) => {
                              const speciesLabel = text(row.spesies) !== "—"
                                ? text(row.spesies)
                                : detail.speciesRows.length === 1
                                  ? detail.speciesRows[0].species
                                  : "—";
                              return (
                                <tr key={index}>
                                  <td>{speciesLabel}</td>
                                  <td><span className="insight-species">{text(row.jenis_vaksin)}</span></td>
                                  <td>{date(row.tgl_vaksinasi)}</td>
                                  <td>{text(row.batch_produsen)}</td>
                                  <td className="num">{text(row.jml_hewan)}</td>
                                  <td className="num">
                                    <CoverageCell value={coverage} excess={coverage !== null && coverage > 100} />
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <p className="insight-footnote insight-footnote-inset">
                        Cakupan = jumlah hewan divaksin ÷ populasi berisiko spesies yang sama (Bagian D) × 100. Tanda &ldquo;—&rdquo; berarti
                        spesies belum dipilih, populasi belum diisi, atau jumlah vaksin kosong.
                      </p>
                    </>
                  )}
                </section>

                <section className="insight-subcard insight-subcard-wide">
                  <div className="subcard-head">
                    <h3>Linimasa perkembangan kasus</h3>
                    <span className="insight-tag">{detail.timeline.length} kejadian</span>
                  </div>
                  {detail.timeline.length === 0 ? (
                    <InsightEmpty
                      icon={Clock3}
                      text="Belum ada linimasa perkembangan kasus pada Bagian E."
                      href={formSectionLink(investigation.id, "E")}
                      linkLabel="Buka Bagian E"
                      compact
                    />
                  ) : (
                    <div className="insight-table-wrap insight-subtable">
                      <table className="insight-table">
                        <thead>
                          <tr><th>Tanggal</th><th>ID hewan</th><th>Status</th><th>Kejadian</th><th>Dijual ke mana</th></tr>
                        </thead>
                        <tbody>
                          {detail.timeline.map((row, index) => (
                            <tr key={index}>
                              <td>{date(row.tgl)}</td>
                              <td className="insight-species">{text(row.id_hewan)}</td>
                              <td>{text(row.status) === "—" ? "—" : <StatusChip value={text(row.status)} />}</td>
                              <td>{text(row.kejadian)}</td>
                              <td>{text(row.status).toLowerCase() === "dijual" ? text(row.dijual_kemana) : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="insight-subcard insight-subcard-wide">
                  <div className="subcard-head">
                    <h3>Penyakit serupa</h3>
                    <span className="insight-tag">Bagian E</span>
                  </div>
                  <div className="similar-grid">
                    <div className="similar-item">
                      <span className="p3-label">12 bulan terakhir</span>
                      <strong>{detail.similar.recentFlag === "—" ? "Belum diisi" : detail.similar.recentFlag}</strong>
                      <p>{detail.similar.recentDetail === "—" ? "Tidak ada rincian." : detail.similar.recentDetail}</p>
                    </div>
                    <div className="similar-item">
                      <span className="p3-label">Di sekitar lokasi</span>
                      <strong>{detail.similar.nearbyFlag === "—" ? "Belum diisi" : detail.similar.nearbyFlag}</strong>
                      <p>{detail.similar.nearbyDetail === "—" ? "Tidak ada rincian." : detail.similar.nearbyDetail}</p>
                    </div>
                  </div>
                  {(detail.similar.recentFlag === "—" || detail.similar.nearbyFlag === "—") && (
                    <p className="insight-footnote insight-footnote-inset">
                      Lengkapi riwayat penyakit serupa di{" "}
                      <Link href={formSectionLink(investigation.id, "E")}>Bagian E</Link>.
                    </p>
                  )}
                </section>
              </div>
            </div>
          )}

          {tab === "listing" && (
            <div className="insight-pane" role="tabpanel">
              <div className="insight-pane-head">
                <div>
                  <h3>Line listing per hewan</h3>
                  <p>Semua kolom Bagian D: identitas hewan, tanggal, status, vaksinasi, dan desa kasus.</p>
                </div>
                <span className="insight-tag">{num(sortedListing.length)} dari {num(detail.lineListing.length)} hewan</span>
              </div>
              {detail.summary.warnings.map((warning, index) => (
                <div className="insight-warning" role="status" key={index}>
                  <AlertTriangle size={14} aria-hidden="true" />
                  <span>{warning}</span>
                </div>
              ))}
              {detail.lineListing.length === 0 ? (
                <InsightEmpty
                  icon={Table2}
                  text="Line listing belum diisi pada investigasi ini."
                  href={formSectionLink(investigation.id, "D")}
                  linkLabel="Buka Bagian D"
                />
              ) : (
                <div className="line-listing-dashboard">
                  <div className="listing-filter-panel">
                    <div className="listing-filter-heading">
                      <span className="listing-filter-icon"><Filter size={14} /></span>
                      <div><strong>Filter &amp; ekspor data</strong><small>Memperbarui ringkasan, grafik, dan tabel sekaligus</small></div>
                      <div className="listing-actions">
                        <button
                          type="button"
                          className="button button-secondary button-small"
                          onClick={() => exportLineListing(sortedListing, "csv", investigation.nomorFormulir)}
                          disabled={sortedListing.length === 0}
                        >
                          <Download size={12} /> CSV
                        </button>
                        <button
                          type="button"
                          className="button button-secondary button-small"
                          onClick={() => exportLineListing(sortedListing, "xls", investigation.nomorFormulir)}
                          disabled={sortedListing.length === 0}
                        >
                          <Download size={12} /> Excel
                        </button>
                        <button
                          type="button"
                          className="listing-reset"
                          onClick={() => {
                            setListingSearch("");
                            setListingSpecies("semua");
                            setListingStatus("semua");
                            setListingSort("default");
                            setListingPage(1);
                          }}
                          disabled={!listingSearch && listingSpecies === "semua" && listingStatus === "semua" && listingSort === "default"}
                        >
                          <RotateCcw size={12} /> Reset
                        </button>
                      </div>
                    </div>
                    <div className="listing-filter-controls listing-filter-controls-compact">
                      <label className="listing-search">
                        <Search size={14} aria-hidden="true" />
                        <input
                          type="search"
                          value={listingSearch}
                          onChange={(event) => {
                            setListingSearch(event.target.value);
                            setListingPage(1);
                          }}
                          placeholder="Cari ID, desa, status, tanggal..."
                          aria-label="Cari ID, desa, status, atau tanggal"
                        />
                      </label>
                      <label className="listing-filter">
                        <span>Spesies</span>
                        <select
                          value={listingSpecies}
                          onChange={(event) => {
                            setListingSpecies(event.target.value);
                            setListingPage(1);
                          }}
                          aria-label="Filter spesies"
                        >
                          <option value="semua">Semua spesies</option>
                          {listingSpeciesOptions.map((species) => <option key={species} value={species}>{species}</option>)}
                        </select>
                      </label>
                      <label className="listing-filter">
                        <span>Status</span>
                        <select
                          value={listingStatus}
                          onChange={(event) => {
                            setListingStatus(event.target.value);
                            setListingPage(1);
                          }}
                          aria-label="Filter status"
                        >
                          <option value="semua">Semua status</option>
                          <option value="sakit">Sakit</option>
                          <option value="mati">Mati</option>
                          <option value="sembuh">Sembuh</option>
                          <option value="sehat">Sehat</option>
                        </select>
                      </label>
                      <label className="listing-filter">
                        <span><ArrowUpDown size={10} aria-hidden="true" /> Urutan</span>
                        <select
                          value={listingSort}
                          onChange={(event) => {
                            setListingSort(event.target.value);
                            setListingPage(1);
                          }}
                          aria-label="Urutkan line listing"
                        >
                          {LISTING_SORT_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>{option.label}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  <div className="listing-summary-grid" aria-label="Ringkasan line listing terfilter">
                    <ListingSummary label="Tampil" value={sortedListing.length} tone="indigo" />
                    <ListingSummary label="Sakit" value={listingStatusCounts.sakit} tone="amber" />
                    <ListingSummary label="Mati" value={listingStatusCounts.mati} tone="red" />
                    <ListingSummary label="Sembuh" value={listingStatusCounts.sembuh} tone="green" />
                    <ListingSummary label="Sehat" value={listingStatusCounts.sehat} tone="neutral" />
                  </div>

                  <section className="listing-chart-card" aria-label="Grafik kasus berdasarkan tanggal sakit">
                    <div className="listing-chart-heading">
                      <div><strong>Kasus per tanggal sakit</strong><span>Jumlah hewan dengan status kasus, dikelompokkan per hari</span></div>
                      <span className="listing-chart-period">
                        {sortedListing.length === 0 ? "Tidak ada data terfilter" : `${num(listingChart.reduce((sum, point) => sum + point.cases, 0))} kasus bertanggal`}
                      </span>
                    </div>
                    {listingChart.length === 0 ? (
                      <div className="listing-chart-empty">
                        <Activity size={17} />
                        <span>{sortedListing.length ? "Tidak ada tanggal sakit untuk digrafikkan pada filter ini." : "Tidak ada data yang cocok dengan filter."}</span>
                      </div>
                    ) : (
                      <div className="listing-chart">
                        <CaseBarChart data={listingChart} />
                      </div>
                    )}
                  </section>

                  {sortedListing.length === 0 ? (
                    <div className="listing-table-empty">Tidak ada baris line listing yang cocok dengan filter.</div>
                  ) : (
                    <>
                      <div className="insight-listing-wrap">
                        <table className="insight-table">
                          <thead>
                            <tr>
                              {LISTING_COLUMNS.map((column) => <th key={column.key}>{column.label}</th>)}
                            </tr>
                          </thead>
                          <tbody>
                            {listingPageRows.map((entry, index) => {
                              const row = entry.row;
                              return (
                                <tr key={`${rawText(row.id_hewan)}-${listingCurrentPage}-${index}`}>
                                  <td className="insight-species">{text(row.id_hewan)}</td>
                                  <td>{text(row.spesies)}</td>
                                  <td>{text(row.umur)}</td>
                                  <td>{text(row.satuan_umur)}</td>
                                  <td>{sex(row.jenis_kelamin)}</td>
                                  <td>{date(row.tgl_sakit)}</td>
                                  <td>{date(row.tgl_mati_sembuh)}</td>
                                  <td>{text(row.status) === "—" ? "—" : <StatusChip value={text(row.status)} />}</td>
                                  <td>{text(row.divaksin)}</td>
                                  <td>{entry.village}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <div className="listing-pagination">
                        <span>
                          Menampilkan {num((listingCurrentPage - 1) * LISTING_PAGE_SIZE + 1)}–{num(Math.min(listingCurrentPage * LISTING_PAGE_SIZE, sortedListing.length))} dari{" "}
                          {num(sortedListing.length)} hewan
                        </span>
                        <div className="listing-pagination-controls">
                          <button
                            type="button"
                            className="button button-secondary button-small"
                            onClick={() => setListingPage(Math.max(1, listingCurrentPage - 1))}
                            disabled={listingCurrentPage <= 1}
                          >
                            <ChevronLeft size={12} /> Sebelumnya
                          </button>
                          <span className="listing-page-indicator">Halaman {num(listingCurrentPage)} dari {num(listingTotalPages)}</span>
                          <button
                            type="button"
                            className="button button-secondary button-small"
                            onClick={() => setListingPage(Math.min(listingTotalPages, listingCurrentPage + 1))}
                            disabled={listingCurrentPage >= listingTotalPages}
                          >
                            Berikutnya <ChevronRight size={12} />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function Metric({
  label,
  value,
  caption,
  tone,
  format,
}: {
  label: string;
  value: number | string;
  caption?: string;
  tone?: string;
  format?: (value: number) => string;
}) {
  return (
    <div className="insight-metric">
      <span>{label}</span>
      <strong>
        {typeof value === "number" ? (
          <AnimatedNumber value={value} format={format ?? ((number) => num(Math.round(number)))} />
        ) : (
          value
        )}
      </strong>
      {caption && <small className={tone ? `tone-text-${tone}` : undefined}>{caption}</small>}
    </div>
  );
}

function ParamRow({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt>
        {label}
        {note && <span className="param-default-tag">{note}</span>}
      </dt>
      <dd>{value}</dd>
    </div>
  );
}

function ListingSummary({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className={`listing-summary listing-summary-${tone}`}>
      <span>{label}</span>
      <strong>{num(value)}</strong>
      <small>hewan</small>
    </div>
  );
}

function RateCell({ value, reason, tone }: { value: number | null; reason?: string | null; tone?: "danger" }) {
  if (value === null) {
    return <span className="rate-missing" title={reason ?? undefined}>—</span>;
  }
  return (
    <div className="rate-cell" title={reason ?? undefined}>
      <span className="rate-value">{pctFixed(value)}</span>
      <span className="rate-track" aria-hidden="true">
        <span className={`rate-fill${tone === "danger" ? " rate-fill-danger" : ""}`} style={{ width: `${Math.max(0, Math.min(value, 100))}%` }} />
      </span>
    </div>
  );
}

function CoverageCell({ value, reason, excess }: { value: number | null; reason?: string | null; excess?: boolean }) {
  if (value === null) {
    return <span className="rate-missing" title={reason ?? undefined}>—</span>;
  }
  return (
    <span
      className={`coverage-value${excess ? " coverage-excess" : ""}`}
      title={excess ? "Cakupan melebihi 100% — periksa jumlah divaksin atau populasi berisiko." : reason ?? undefined}
    >
      {pct(value)}
      {excess && <em>&gt;100% · periksa</em>}
    </span>
  );
}

function InsightEmpty({
  icon: Icon,
  text: message,
  compact,
  href,
  linkLabel,
}: {
  icon: typeof PawPrint;
  text: string;
  compact?: boolean;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className={`insight-empty${compact ? " compact" : ""}`}>
      <span><Icon size={16} /></span>
      <p>
        {message}
        {href && (
          <>
            {" "}
            <Link href={href}>{linkLabel ?? "Buka formulir"}</Link>
          </>
        )}
      </p>
    </div>
  );
}

function P3Card({
  tone,
  icon: Icon,
  title,
  subtitle,
  foot,
  children,
}: {
  tone: "person" | "place" | "time";
  icon: typeof Users;
  title: string;
  subtitle: string;
  foot?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={`p3-card p3-card-${tone}`}>
      <div className="p3-head">
        <span className="p3-icon"><Icon size={15} /></span>
        <div>
          <h3>{title}</h3>
          <small>{subtitle}</small>
        </div>
      </div>
      {children}
      {foot && <div className="p3-foot">{foot}</div>}
    </section>
  );
}

function P3Bars({ rows, max }: { rows: { label: string; value: number }[]; max: number }) {
  return (
    <div className="p3-bars">
      {rows.map((row, index) => (
        <div className="p3-bar" key={`${row.label}-${index}`}>
          <div className="p3-bar-head">
            <span title={row.label}>{row.label}</span>
            <strong>{num(row.value)}</strong>
          </div>
          <span className="p3-bar-track">
            <span
              className="p3-bar-fill"
              style={{ width: `${Math.max(3, Math.min(100, (row.value / max) * 100))}%` }}
            />
          </span>
        </div>
      ))}
    </div>
  );
}

function StatusChip({ value }: { value: string }) {
  const key = value.toLowerCase();
  const tone = key === "sakit" ? "sakit" : key === "mati" ? "mati" : key === "sembuh" ? "sembuh" : key === "sehat" ? "sehat" : "neutral";
  return <span className={`status-chip status-chip-${tone}`}>{value}</span>;
}

function text(value: FieldValue | undefined) {
  if (Array.isArray(value)) return value.join(", ") || "—";
  if (value === true) return "Ya";
  if (value === false || value === undefined || value === null || value === "") return "—";
  return String(value);
}

function sex(value: FieldValue | undefined) {
  const raw = text(value);
  if (raw === "J") return "Jantan";
  if (raw === "B") return "Betina";
  return raw;
}

function num(value: number) {
  return value.toLocaleString("id-ID");
}

function round1(value: number) {
  return Math.round(value * 10) / 10;
}

function formatParamValue(value: number | null, digits = 2) {
  if (value === null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("id-ID", { maximumFractionDigits: digits });
}

function paramValueWithUnit(state: ParameterState, unit: string) {
  if (state.value === null) return "—";
  return `${formatParamValue(state.value)} ${unit}`;
}

function pct(value: number) {
  return `${value.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
}

function pctFixed(value: number) {
  return `${value.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
}

function date(value: FieldValue | undefined) {
  const raw = text(value);
  if (raw === "—") return "—";
  if (!/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw;
  const parsed = new Date(`${raw.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(parsed);
}

function toDate(value: FieldValue | undefined) {
  const raw = text(value);
  if (raw === "—" || !/^\d{4}-\d{2}-\d{2}/.test(raw)) return null;
  const parsed = new Date(`${raw.slice(0, 10)}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function dateKey(value: Date) {
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${value.getFullYear()}-${month}-${day}`;
}

function dayLabel(key: string) {
  const parsed = new Date(`${key}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return key;
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short" }).format(parsed);
}

function fullDay(value: Date) {
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric" }).format(value);
}
