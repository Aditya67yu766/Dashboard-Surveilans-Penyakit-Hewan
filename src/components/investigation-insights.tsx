"use client";

import {
  Activity,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Clock3,
  Filter,
  Layers,
  MapPin,
  PawPrint,
  RotateCcw,
  Search,
  Table2,
  Users,
} from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { AnimatedNumber } from "@/components/animated-number";
import { SirTooltip } from "@/components/sir-tooltip";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  calculateVaccinationCoverage,
  fieldSelectionValues,
  getEpidemiology,
  getHealthyPopulation,
  getIncubationPeriod,
  getSirAnchorDate,
  getSpeciesCalculations,
  isZoonosisCase,
  severityForR0,
  type FieldValue,
  type FormRow,
  type Investigation,
} from "@/lib/investigations";

const TABS = [
  { id: "3p", label: "3P Insight", icon: Layers },
  { id: "species", label: "Spesies", icon: PawPrint },
  { id: "sir", label: "Model SIR", icon: Activity },
  { id: "history", label: "Riwayat", icon: ClipboardList },
  { id: "listing", label: "Line listing", icon: Table2 },
] as const;

const SIR_HORIZONS = [
  { days: 7, label: "7 hari", group: "Jangka pendek" },
  { days: 14, label: "14 hari", group: "Jangka pendek" },
  { days: 30, label: "30 hari", group: "Jangka pendek" },
  { days: 60, label: "60 hari", group: "Jangka pendek" },
  { days: 90, label: "3 bulan", group: "Jangka panjang" },
  { days: 180, label: "6 bulan", group: "Jangka panjang" },
  { days: 270, label: "9 bulan", group: "Jangka panjang" },
  { days: 365, label: "1 tahun", group: "Jangka panjang" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const filledRow = (row: FormRow) => Object.values(row).some((value) => text(value) !== "—");

export function InvestigationInsights({ investigation }: { investigation: Investigation }) {
  const [tab, setTab] = useState<TabId>("3p");
  const [horizon, setHorizon] = useState<number>(30);
  const [listingSearch, setListingSearch] = useState("");
  const [listingSpecies, setListingSpecies] = useState("semua");
  const [listingStatus, setListingStatus] = useState("semua");
  const [listingAgeUnit, setListingAgeUnit] = useState("semua");
  const [listingPeriod, setListingPeriod] = useState("semua");
  const [rangeOpen, setRangeOpen] = useState(false);
  const rangeRef = useRef<HTMLDivElement>(null);
  const rangeTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!rangeOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rangeRef.current?.contains(event.target as Node)) setRangeOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setRangeOpen(false);
      rangeTriggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [rangeOpen]);

  const detail = useMemo(() => {
    const stats = getEpidemiology(investigation, horizon);
    const fields = investigation.fields;
    const species = getSpeciesCalculations(investigation).filter(
      (row) => row.population > 0 || row.sick > 0 || row.dead > 0,
    );
    const hasPopulation = stats.population > 0;
    const peak = stats.sir.reduce(
      (best, point) => (point.infected > best.infected ? point : best),
      stats.sir[0] ?? { day: 0, infected: 0 },
    );
    const pengobatan = (investigation.tables.pengobatan ?? []).filter(filledRow);
    const vaksinasi = (investigation.tables.vaksinasi ?? []).filter(filledRow);
    const lineListing = (investigation.tables.line_listing ?? []).filter(filledRow);
    const incubationPeriod = getIncubationPeriod(
      [String(fields.diagnosis_kerja ?? ""), String(fields.penyakit_dicurigai_awal ?? "")],
      fields.inkubasi_min_hari,
      fields.inkubasi_max_hari,
    );
    const coverage = vaksinasi
      .map((row) => calculateVaccinationCoverage(row.jml_hewan, getHealthyPopulation(investigation)))
      .filter((value): value is number => value !== null && value > 0);
    const avgCoverage = coverage.length
      ? Math.round((coverage.reduce((sum, value) => sum + value, 0) / coverage.length) * 10) / 10
      : null;

    const speciesTop = [...species].sort((a, b) => b.population - a.population).slice(0, 3);
    const speciesMax = Math.max(speciesTop[0]?.population ?? 0, 1);
    const caseRows = lineListing.filter((row) => text(row.status).toLowerCase() !== "sehat");

    const villageField = text(fields.desa);
    const villageMap = new Map<string, number>();
    for (const row of caseRows) {
      // Lokasi kasus mengikuti desa pada Bagian B; data lama yang punya desa_lokasi tetap dibaca bila desa kosong.
      const village = villageField !== "—" ? villageField : text(row.desa_lokasi);
      if (village === "—") continue;
      villageMap.set(village, (villageMap.get(village) ?? 0) + 1);
    }
    const placeName =
      text(fields.desa) !== "—"
        ? text(fields.desa)
        : text(fields.kecamatan) !== "—"
          ? text(fields.kecamatan)
          : text(fields.kabupaten) !== "—"
            ? text(fields.kabupaten)
            : "Lokasi belum diisi";
    const placeKnown = placeName !== "Lokasi belum diisi";
    const placePath = [fields.kecamatan, fields.kabupaten, fields.provinsi]
      .map((value) => text(value))
      .filter((value) => value !== "—");
    const villages = villageMap.size
      ? [...villageMap.entries()]
          .map(([name, cases]) => ({ name, cases }))
          .sort((a, b) => b.cases - a.cases)
          .slice(0, 3)
      : stats.sick > 0 && placeKnown
        ? [{ name: placeName, cases: stats.sick }]
        : [];
    const villageMax = Math.max(villages[0]?.cases ?? 0, 1);
    const locationTypes = fieldSelectionValues(fields, "tipe_lokasi", "tipe_lokasi_lain");
    const lat = Number(fields.koordinat_lat);
    const lng = Number(fields.koordinat_lng);
    const coords =
      text(fields.koordinat_lat) !== "—" && text(fields.koordinat_lng) !== "—" && Number.isFinite(lat) && Number.isFinite(lng)
        ? `${lat.toFixed(4)}, ${lng.toFixed(4)}`
        : null;
    const nearbyFarms = (investigation.tables.peternakan_sekitar ?? []).filter(filledRow);

    const firstSick = toDate(fields.tgl_hewan_pertama_sakit);
    const lastCase = toDate(fields.tgl_kasus_terakhir);
    const firstDead = toDate(fields.tgl_hewan_pertama_mati);
    const reported = toDate(fields.tgl_laporan_diterima);
    const durationDays =
      firstSick && lastCase
        ? Math.max(1, Math.round((lastCase.getTime() - firstSick.getTime()) / 86_400_000) + 1)
        : null;
    const reportDelay =
      firstSick && reported
        ? Math.max(0, Math.round((reported.getTime() - firstSick.getTime()) / 86_400_000))
        : null;

    const curveMap = new Map<string, number>();
    for (const row of caseRows) {
      const day = toDate(row.tgl_sakit);
      if (!day) continue;
      const key = dateKey(day);
      curveMap.set(key, (curveMap.get(key) ?? 0) + 1);
    }
    const curve = [...curveMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, cases]) => ({ key, label: dayLabel(key), cases }));

    const zoonosis = isZoonosisCase(investigation);
    const humanContact = zoonosis ? Number(fields.zoonosis_kontak_orang) || 0 : 0;
    const humanSymptom = zoonosis && text(fields.zoonosis_orang_bergejala) !== "—";

    return {
      stats,
      species,
      hasPopulation,
      peak,
      pengobatan,
      vaksinasi,
      lineListing,
      incubationPeriod,
      avgCoverage,
      speciesTop,
      speciesMax,
      placeName,
      placeKnown,
      placePath,
      villages,
      villageName: villageField === "—" ? "" : villageField,
      villageMax,
      locationTypes,
      coords,
      nearbyFarms,
      firstSick,
      lastCase,
      firstDead,
      durationDays,
      reportDelay,
      curve,
      humanContact,
      humanSymptom,
      period: Number(fields.infectious_period_hari) || 0,
      contact: Number(fields.contact_rate) || 0,
      transmission: Number(fields.prob_transmisi) || 0,
    };
  }, [investigation, horizon]);

  const sirAnchor = useMemo(() => getSirAnchorDate(investigation.fields), [investigation.fields]);

  const listingSpeciesOptions = useMemo(
    () => [...new Set(detail.lineListing.map((row) => text(row.spesies)).filter((species) => species !== "—"))].sort(),
    [detail.lineListing],
  );
  const listingCandidates = useMemo(() => {
    const query = listingSearch.trim().toLowerCase();
    return detail.lineListing.filter((row) => {
      if (listingSpecies !== "semua" && text(row.spesies) !== listingSpecies) return false;
      if (listingStatus !== "semua" && text(row.status).toLowerCase() !== listingStatus) return false;
      if (listingAgeUnit !== "semua" && text(row.satuan_umur) !== listingAgeUnit) return false;
      if (!query) return true;
      return [row.id_hewan, row.spesies, row.desa_lokasi, detail.villageName, row.status]
        .some((value) => text(value).toLowerCase().includes(query));
    });
  }, [detail.lineListing, detail.villageName, listingSearch, listingSpecies, listingStatus, listingAgeUnit]);
  const listingLatestDate = useMemo(
    () => listingCandidates.reduce<Date | null>((latest, row) => {
      const onset = toDate(row.tgl_sakit);
      return onset && (!latest || onset > latest) ? onset : latest;
    }, null),
    [listingCandidates],
  );
  const filteredLineListing = useMemo(() => {
    if (listingPeriod === "semua") return listingCandidates;
    if (!listingLatestDate) return [];
    const cutoff = new Date(listingLatestDate.getTime() - (Number(listingPeriod) - 1) * 86_400_000);
    return listingCandidates.filter((row) => {
      const onset = toDate(row.tgl_sakit);
      return onset !== null && onset >= cutoff;
    });
  }, [listingCandidates, listingLatestDate, listingPeriod]);
  const listingChart = useMemo(() => {
    const casesByDate = new Map<string, number>();
    for (const row of filteredLineListing) {
      if (text(row.status).toLowerCase() === "sehat") continue;
      const onset = toDate(row.tgl_sakit);
      if (!onset) continue;
      const key = dateKey(onset);
      casesByDate.set(key, (casesByDate.get(key) ?? 0) + 1);
    }
    return [...casesByDate.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([key, cases]) => ({ label: dayLabel(key), cases }));
  }, [filteredLineListing]);
  const listingStatusCounts = useMemo(() => filteredLineListing.reduce(
    (counts, row) => {
      const status = text(row.status).toLowerCase();
      if (status === "sakit") counts.sakit += 1;
      else if (status === "mati") counts.mati += 1;
      else if (status === "sembuh") counts.sembuh += 1;
      else if (status === "sehat") counts.sehat += 1;
      return counts;
    },
    { sakit: 0, mati: 0, sembuh: 0, sehat: 0 },
  ), [filteredLineListing]);

  const severity = severityForR0(detail.stats.r0);
  const horizonOption = SIR_HORIZONS.find((option) => option.days === horizon) ?? SIR_HORIZONS[0];
  const horizonLabel = horizonOption.label;
  const peakAtBoundary = detail.hasPopulation && detail.peak.day >= horizon;
  const incubation = detail.incubationPeriod
    ? detail.incubationPeriod.minDays !== detail.incubationPeriod.maxDays
      ? `${num(detail.incubationPeriod.minDays)}–${num(detail.incubationPeriod.maxDays)} hari`
      : `${num(detail.incubationPeriod.minDays)} hari`
    : "—";

  return (
    <div className="analytics-workspace" key={investigation.id}>
      <div className="insight-metrics anim-rise" style={{ "--d": "120ms" } as React.CSSProperties}>
        <Metric label="Populasi berisiko" value={detail.stats.population} caption="ekor" />
        <Metric label="Hewan sakit" value={detail.stats.sick} caption="ekor" />
        <Metric label="Kematian" value={detail.stats.dead} caption="ekor" />
        <Metric label="Morbiditas" value={detail.stats.morbidity} caption="dari populasi berisiko" format={pct} />
        <Metric label="CFR" value={detail.stats.cfr} caption="dari hewan sakit" format={pct} />
        <Metric
          label="Estimasi R₀"
          value={!detail.hasPopulation || detail.stats.r0 === null ? "—" : detail.stats.r0}
          format={(value) => value.toFixed(2)}
          caption={detail.hasPopulation ? severity.label : "Perlu data populasi"}
          tone={detail.hasPopulation ? severity.tone : "neutral"}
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
                  onClick={() => {
                    setTab(item.id);
                    setRangeOpen(false);
                  }}
                >
                  <Icon size={14} /> {item.label}
                </button>
              );
            })}
          </div>
          {tab === "sir" && detail.hasPopulation && (
            <div className="sir-range" aria-label="Rentang proyeksi SIR">
              <span className="sir-range-label">Rentang</span>
              <div className="sir-range-menu" ref={rangeRef}>
                <button
                  type="button"
                  ref={rangeTriggerRef}
                  className={`sir-range-trigger${rangeOpen ? " open" : ""}`}
                  aria-haspopup="listbox"
                  aria-expanded={rangeOpen}
                  onClick={() => setRangeOpen((open) => !open)}
                >
                  <CalendarDays size={13} className="sir-range-icon" aria-hidden="true" />
                  <span className="sir-range-value">{horizonLabel}</span>
                  <ChevronDown size={13} className="sir-range-caret" aria-hidden="true" />
                </button>
                {rangeOpen && (
                  <div className="sir-range-pop" role="listbox" aria-label="Pilih rentang proyeksi">
                    {SIR_HORIZONS.map((option, index) => {
                      const active = option.days === horizon;
                      const groupChanged =
                        index === 0 || SIR_HORIZONS[index - 1].group !== option.group;
                      return (
                        <Fragment key={option.days}>
                          {groupChanged && <span className="sir-range-group">{option.group}</span>}
                          <button
                            type="button"
                            role="option"
                            aria-selected={active}
                            className={`sir-range-option${active ? " active" : ""}`}
                            onClick={() => {
                              setHorizon(option.days);
                              setRangeOpen(false);
                            }}
                          >
                            <span>{option.label}</span>
                            {option.days >= 90 && <small>{option.days} hari</small>}
                            {active && <Check size={13} aria-hidden="true" />}
                          </button>
                        </Fragment>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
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
                        <Users size={11} /> {detail.humanContact > 0 ? `${num(detail.humanContact)} kontak` : "Tanpa kontak"}
                      </span>
                      {detail.humanSymptom && <span className="p3-foot-chip">Bergejala</span>}
                    </>
                  }
                >
                  <div className="p3-hero">
                    <strong>
                      <AnimatedNumber value={detail.stats.population} format={(value) => num(Math.round(value))} />
                    </strong>
                    <span>ekor berisiko</span>
                  </div>
                  <div className="p3-chips">
                    <span className="p3-chip">{num(detail.stats.sick)} sakit</span>
                    <span className="p3-chip">{num(detail.stats.dead)} mati</span>
                    <span className="p3-chip">{detail.species.length} spesies</span>
                  </div>
                  <div className="p3-block">
                    <span className="p3-label">Spesies</span>
                    {detail.speciesTop.length ? (
                      <P3Bars
                        rows={detail.speciesTop.map((row) => ({ label: row.species, value: row.population }))}
                        max={detail.speciesMax}
                      />
                    ) : (
                      <p className="p3-empty">Belum ada data populasi</p>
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
                        <MapPin size={11} /> {detail.coords ?? "Tanpa koordinat"}
                      </span>
                      <span className="p3-foot-item">{detail.nearbyFarms.length} peternakan sekitar</span>
                    </>
                  }
                >
                  <div className="p3-hero p3-hero-place">
                    <strong title={detail.placeName}>{detail.placeName}</strong>
                    <span>{detail.placePath.join(" · ") || "Wilayah belum lengkap"}</span>
                  </div>
                  <div className="p3-chips">
                    {detail.locationTypes.slice(0, 2).map((type) => (
                      <span className="p3-chip" key={type}>{type}</span>
                    ))}
                    <span className="p3-chip">{detail.placeKnown ? detail.villages.length || 1 : 0} lokasi</span>
                  </div>
                  <div className="p3-block">
                    <span className="p3-label">Kasus per desa</span>
                    {detail.villages.length ? (
                      <P3Bars
                        rows={detail.villages.map((row) => ({ label: row.name, value: row.cases }))}
                        max={detail.villageMax}
                      />
                    ) : (
                      <p className="p3-empty">Belum ada sebaran kasus</p>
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
                        Kasus → lapor{" "}
                        <strong>
                          {detail.reportDelay === null
                            ? "—"
                            : detail.reportDelay === 0
                              ? "Hari sama"
                              : `+${detail.reportDelay} hari`}
                        </strong>
                      </span>
                      <span className="p3-foot-item">
                        Mati pertama <strong>{detail.firstDead ? fullDay(detail.firstDead) : "—"}</strong>
                      </span>
                    </>
                  }
                >
                  <div className="p3-hero">
                    <strong>{detail.durationDays === null ? "—" : num(detail.durationDays)}</strong>
                    <span>{detail.durationDays === null ? "rentang kasus" : "hari"}</span>
                  </div>
                  <div className="p3-chips">
                    <span className="p3-chip">Awal {detail.firstSick ? fullDay(detail.firstSick) : "—"}</span>
                    <span className="p3-chip">Akhir {detail.lastCase ? fullDay(detail.lastCase) : "—"}</span>
                  </div>
                  <div className="p3-block p3-block-chart">
                    <span className="p3-label">Kurva kasus</span>
                    {detail.curve.length ? (
                      <div className="p3-chart">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={detail.curve} margin={{ top: 2, right: 0, bottom: 0, left: 0 }} barCategoryGap={3}>
                            <XAxis dataKey="label" hide />
                            <YAxis hide />
                            <Tooltip
                              cursor={{ fill: "#0f172a08" }}
                              contentStyle={{
                                border: "1px solid #e1e7f0",
                                borderRadius: 10,
                                fontSize: 10.5,
                                boxShadow: "0 10px 24px #0f172a14",
                              }}
                            />
                            <Bar dataKey="cases" name="Kasus" fill="#f59e0b" radius={[3, 3, 0, 0]} maxBarSize={22} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <p className="p3-empty">Belum ada tanggal kasus</p>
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
                  <p>Morbiditas = sakit / populasi berisiko · CFR = mati / sakit</p>
                </div>
                <span className="insight-tag">{detail.species.length} spesies</span>
              </div>
              {detail.species.length === 0 ? (
                <InsightEmpty icon={PawPrint} text="Belum ada data populasi per spesies pada investigasi ini." />
              ) : (
                <div className="insight-table-wrap">
                  <table className="insight-table">
                    <thead>
                      <tr>
                        <th>Spesies</th>
                        <th className="num">Populasi</th>
                        <th className="num">Sakit</th>
                        <th className="num">Mati</th>
                        <th>Morbiditas</th>
                        <th>CFR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.species.map((row, index) => (
                        <tr key={`${row.species}-${index}`}>
                          <td className="insight-species">{row.species}</td>
                          <td className="num">{num(row.population)}</td>
                          <td className="num">{num(row.sick)}</td>
                          <td className="num">{num(row.dead)}</td>
                          <td><RateCell value={row.morbidity} /></td>
                          <td><RateCell value={row.cfr} tone="danger" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === "sir" && (
            <div className="insight-pane" role="tabpanel">
              <div className="insight-pane-head">
                <div>
                  <h3>Proyeksi model SIR · {horizonLabel}</h3>
                  <p>Estimasi ilustratif dari parameter formulir, bukan peramalan resmi</p>
                </div>
                <span className="insight-tag">{detail.hasPopulation ? "Aktif" : "Perlu data populasi"}</span>
              </div>
              <div className="insight-sir-grid">
                {detail.hasPopulation ? (
                  <div className="insight-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={detail.stats.sir} margin={{ top: 12, right: 18, bottom: 4, left: -18 }}>
                        <XAxis
                          dataKey="day"
                          tick={{ fill: "#94a3b8", fontSize: 10.5 }}
                          axisLine={false}
                          tickLine={false}
                          tickMargin={8}
                          tickFormatter={(day) => `H${day}`}
                          stroke="transparent"
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fill: "#94a3b8", fontSize: 10.5 }}
                          axisLine={false}
                          tickLine={false}
                          width={38}
                          stroke="transparent"
                        />
                        <Tooltip
                          content={<SirTooltip anchor={sirAnchor} />}
                          cursor={{ stroke: "#c7d2fe", strokeWidth: 1, strokeDasharray: "3 4" }}
                          isAnimationActive={false}
                          wrapperStyle={{ zIndex: 30, pointerEvents: "none", outline: "none" }}
                        />
                        <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 10.5, paddingTop: 4, color: "#64748b" }} />
                        {detail.peak.day > 0 && (
                          <ReferenceLine
                            x={detail.peak.day}
                            stroke="#f59e0b"
                            strokeDasharray="4 4"
                            strokeWidth={1.2}
                            label={{ value: peakAtBoundary ? "Tertinggi" : "Puncak", position: "insideTopRight", fill: "#b45309", fontSize: 10 }}
                          />
                        )}
                        <Line type="monotone" dataKey="susceptible" name="Rentan" stroke="#a5b4fc" strokeWidth={2.2} dot={false} isAnimationActive={false} strokeLinecap="round" />
                        <Line type="monotone" dataKey="infected" name="Terinfeksi" stroke="#f59e0b" strokeWidth={2.6} dot={false} isAnimationActive={false} strokeLinecap="round" />
                        <Line type="monotone" dataKey="removed" name="Pulih / keluar" stroke="#14b8a6" strokeWidth={2.2} dot={false} isAnimationActive={false} strokeLinecap="round" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="insight-empty insight-sir-empty">
                    <span><Activity size={16} /></span>
                    <p>Belum ada data populasi berisiko. Lengkapi bagian populasi agar proyeksi SIR dapat dihitung.</p>
                  </div>
                )}
                <aside className="insight-params">
                  <div className="peak-card">
                    <span>{peakAtBoundary ? `Tertinggi · ${horizonLabel}` : "Puncak proyeksi"}</span>
                    <strong>{detail.hasPopulation ? `Hari ${num(detail.peak.day)}` : "—"}</strong>
                    <small>{detail.hasPopulation ? `${num(detail.peak.infected)} hewan terinfeksi` : "Perlu data populasi"}</small>
                  </div>
                  <dl className="param-list">
                    <div><dt>Inkubasi</dt><dd>{incubation}</dd></div>
                    <div><dt>Periode infeksius</dt><dd>{detail.period ? `${num(detail.period)} hari` : "—"}</dd></div>
                    <div><dt>Laju kontak</dt><dd>{detail.contact ? `${num(detail.contact)} / hari` : "—"}</dd></div>
                    <div><dt>Prob. transmisi</dt><dd>{detail.transmission ? pct(detail.transmission * 100) : "—"}</dd></div>
                    <div><dt>R₀</dt><dd>{detail.hasPopulation && detail.stats.r0 !== null ? detail.stats.r0.toFixed(2) : "—"}</dd></div>
                  </dl>
                  <p className="insight-note">R₀ = laju kontak × probabilitas transmisi × periode infeksius.</p>
                </aside>
              </div>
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
                    <InsightEmpty icon={ClipboardList} text="Belum ada catatan pengobatan." compact />
                  ) : (
                    <div className="insight-table-wrap insight-subtable">
                      <table className="insight-table">
                        <thead>
                          <tr><th>Obat</th><th>Tanggal</th><th>Oleh</th></tr>
                        </thead>
                        <tbody>
                          {detail.pengobatan.map((row, index) => {
                            const dose = [text(row.dosis_cara), text(row.satuan_dosis)].filter((part) => part !== "—").join(" ");
                            return (
                              <tr key={index}>
                                <td>
                                  <span className="insight-species">{text(row.jenis_obat)}</span>
                                  {dose && <span className="cell-sub">{dose}</span>}
                                </td>
                                <td>{date(row.tgl_pemberian)}</td>
                                <td>{text(row.diberikan_oleh)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="insight-subcard">
                  <div className="subcard-head">
                    <h3>Riwayat vaksinasi</h3>
                    {detail.avgCoverage === null ? (
                      <span className="insight-tag">Belum ada cakupan</span>
                    ) : (
                      <span className="coverage-chip">Rata-rata {pct(detail.avgCoverage)}</span>
                    )}
                  </div>
                  {detail.vaksinasi.length === 0 ? (
                    <InsightEmpty icon={Activity} text="Belum ada catatan vaksinasi." compact />
                  ) : (
                    <div className="insight-table-wrap insight-subtable">
                      <table className="insight-table">
                        <thead>
                          <tr><th>Vaksin</th><th>Tanggal</th><th className="num">Hewan</th><th className="num">Cakupan</th></tr>
                        </thead>
                        <tbody>
                          {detail.vaksinasi.map((row, index) => {
                            const coverage = calculateVaccinationCoverage(row.jml_hewan, getHealthyPopulation(investigation));
                            return (
                              <tr key={index}>
                                <td>
                                  <span className="insight-species">{text(row.jenis_vaksin)}</span>
                                  {text(row.batch_produsen) !== "—" && <span className="cell-sub">{text(row.batch_produsen)}</span>}
                                </td>
                                <td>{date(row.tgl_vaksinasi)}</td>
                                <td className="num">{text(row.jml_hewan)}</td>
                                <td className="num">{coverage === null ? "—" : pct(coverage)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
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
                  <p>Tren kasus, jendela paparan, dan detail tiap hewan dalam satu tampilan.</p>
                </div>
                <span className="insight-tag">{num(filteredLineListing.length)} dari {num(detail.lineListing.length)} hewan</span>
              </div>
              {detail.lineListing.length === 0 ? (
                <InsightEmpty icon={Table2} text="Line listing belum diisi pada investigasi ini." />
              ) : (
                <div className="line-listing-dashboard">
                  <div className="listing-filter-panel">
                    <div className="listing-filter-heading">
                      <span className="listing-filter-icon"><Filter size={14} /></span>
                      <div><strong>Filter data</strong><small>Perbarui grafik dan tabel sekaligus</small></div>
                      <button
                        type="button"
                        className="listing-reset"
                        onClick={() => {
                          setListingSearch("");
                          setListingSpecies("semua");
                          setListingStatus("semua");
                          setListingAgeUnit("semua");
                          setListingPeriod("semua");
                        }}
                        disabled={!listingSearch && listingSpecies === "semua" && listingStatus === "semua" && listingAgeUnit === "semua" && listingPeriod === "semua"}
                      >
                        <RotateCcw size={12} /> Reset
                      </button>
                    </div>
                    <div className="listing-filter-controls">
                      <label className="listing-search">
                        <Search size={14} aria-hidden="true" />
                        <input
                          type="search"
                          value={listingSearch}
                          onChange={(event) => setListingSearch(event.target.value)}
                          placeholder="Cari ID atau desa..."
                          aria-label="Cari ID atau desa"
                        />
                      </label>
                      <label className="listing-filter">
                        <span>Spesies</span>
                        <select value={listingSpecies} onChange={(event) => setListingSpecies(event.target.value)} aria-label="Filter spesies">
                          <option value="semua">Semua spesies</option>
                          {listingSpeciesOptions.map((species) => <option key={species} value={species}>{species}</option>)}
                        </select>
                      </label>
                      <label className="listing-filter">
                        <span>Status</span>
                        <select value={listingStatus} onChange={(event) => setListingStatus(event.target.value)} aria-label="Filter status">
                          <option value="semua">Semua status</option>
                          <option value="sakit">Sakit</option>
                          <option value="mati">Mati</option>
                          <option value="sembuh">Sembuh</option>
                          <option value="sehat">Sehat</option>
                        </select>
                      </label>
                      <label className="listing-filter">
                        <span>Satuan umur</span>
                        <select value={listingAgeUnit} onChange={(event) => setListingAgeUnit(event.target.value)} aria-label="Filter satuan umur">
                          <option value="semua">Semua satuan</option>
                          <option value="tahun">Tahun</option>
                          <option value="bulan">Bulan</option>
                        </select>
                      </label>
                      <label className="listing-filter">
                        <span>Rentang tanggal</span>
                        <select value={listingPeriod} onChange={(event) => setListingPeriod(event.target.value)} aria-label="Filter rentang tanggal">
                          <option value="semua">Semua tanggal</option>
                          <option value="7">7 hari terakhir data</option>
                          <option value="14">14 hari terakhir data</option>
                          <option value="30">30 hari terakhir data</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  <div className="listing-summary-grid" aria-label="Ringkasan line listing terfilter">
                    <ListingSummary label="Tampil" value={filteredLineListing.length} tone="indigo" />
                    <ListingSummary label="Sakit" value={listingStatusCounts.sakit} tone="amber" />
                    <ListingSummary label="Mati" value={listingStatusCounts.mati} tone="red" />
                    <ListingSummary label="Sembuh" value={listingStatusCounts.sembuh} tone="green" />
                    <ListingSummary label="Sehat" value={listingStatusCounts.sehat} tone="neutral" />
                  </div>

                  <section className="listing-chart-card" aria-label="Grafik kasus berdasarkan tanggal sakit">
                    <div className="listing-chart-heading">
                      <div><strong>Kasus per tanggal sakit</strong><span>Jumlah hewan dengan status kasus, dikelompokkan per hari</span></div>
                      <span className="listing-chart-period">
                        {listingPeriod === "semua"
                          ? "Semua tanggal"
                          : listingLatestDate
                            ? `${listingPeriod} hari hingga ${fullDay(listingLatestDate)}`
                            : "Belum ada tanggal"}
                      </span>
                    </div>
                    {listingChart.length === 0 ? (
                      <div className="listing-chart-empty">
                        <Activity size={17} />
                        <span>{filteredLineListing.length ? "Tidak ada tanggal sakit untuk digrafikkan pada filter ini." : "Tidak ada data yang cocok dengan filter."}</span>
                      </div>
                    ) : (
                      <div className="listing-chart">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={listingChart} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
                            <CartesianGrid stroke="#eef1f8" strokeDasharray="3 4" vertical={false} />
                            <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#8792a5", fontSize: 10 }} />
                            <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#8792a5", fontSize: 10 }} />
                            <Tooltip cursor={{ fill: "#f8faff" }} />
                            <Bar dataKey="cases" name="Hewan" fill="#4f46e5" radius={[6, 6, 0, 0]} maxBarSize={42} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </section>

                  {filteredLineListing.length === 0 ? (
                    <div className="listing-table-empty">Tidak ada baris line listing yang cocok dengan filter.</div>
                  ) : (
                    <div className="insight-listing-wrap">
                      <table className="insight-table">
                        <thead>
                          <tr>
                            <th>ID hewan</th><th>Spesies</th><th>Umur</th><th>Kelamin</th>
                            <th>Tanggal sakit</th><th>Status</th><th>Divaksin</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredLineListing.map((row, index) => (
                            <tr key={`${row.id_hewan}-${index}`}>
                              <td className="insight-species">{text(row.id_hewan)}</td>
                              <td>{text(row.spesies)}</td>
                              <td>{ageWithUnit(row.umur, row.satuan_umur)}</td>
                              <td>{sex(row.jenis_kelamin)}</td>
                              <td>{date(row.tgl_sakit)}</td>
                              <td><StatusChip value={text(row.status)} /></td>
                              <td>{text(row.divaksin)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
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

function ListingSummary({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className={`listing-summary listing-summary-${tone}`}>
      <span>{label}</span>
      <strong>{num(value)}</strong>
      <small>hewan</small>
    </div>
  );
}

function RateCell({ value, tone }: { value: number; tone?: "danger" }) {
  return (
    <div className="rate-cell">
      <span className="rate-value">{pct(value)}</span>
      <span className="rate-track" aria-hidden="true">
        <span className={`rate-fill${tone === "danger" ? " rate-fill-danger" : ""}`} style={{ width: `${Math.max(0, Math.min(value, 100))}%` }} />
      </span>
    </div>
  );
}

function InsightEmpty({ icon: Icon, text: message, compact }: { icon: typeof PawPrint; text: string; compact?: boolean }) {
  return (
    <div className={`insight-empty${compact ? " compact" : ""}`}>
      <span><Icon size={16} /></span>
      <p>{message}</p>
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

function ageWithUnit(value: FieldValue | undefined, unit: FieldValue | undefined) {
  const raw = text(value);
  if (raw === "—") return "—";
  const suffix = text(unit);
  if (suffix === "—") return raw;
  // Data lama dapat berisi satuan langsung pada kolom umur ("2 tahun").
  if (/\b(tahun|thn|th|bulan|bln)\b/i.test(raw)) return raw;
  return `${raw} ${suffix}`;
}

function num(value: number) {
  return value.toLocaleString("id-ID");
}

function pct(value: number) {
  return `${value.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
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
