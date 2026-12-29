"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Activity, Check, Info, Waves, Zap, GitBranch } from "lucide-react";
import { useMemo } from "react";
import {
  buildEpidemicCurve,
  EPIDEMIC_MIN_CASES_NOTE,
  EPIDEMIC_PATTERNS,
  type EpidemicPatternKey,
  type EpidemicPatternStatus,
} from "@/lib/epidemic-curve";
import {
  getPopulationCompartments,
  type Investigation,
} from "@/lib/investigations";

const EpidemicCurveChart = dynamic(
  () => import("@/components/charts/epidemic-curve-chart").then((mod) => mod.EpidemicCurveChart),
  {
    ssr: false,
    loading: () => (
      <div className="chart-empty epi-chart-loading" style={{ height: 300 }}>
        <span className="skeleton-line skeleton-chart" />
      </div>
    ),
  },
);

const PATTERN_ICONS: Record<EpidemicPatternKey, typeof Zap> = {
  point_source: Zap,
  continuous_common_source: Waves,
  propagated: GitBranch,
  intermittent: Activity,
};

const OFFICER_PATTERN_LABELS: Record<string, string> = {
  satu_kandang: "Satu kandang",
  antar_kandang: "Antar kandang",
  antar_peternakan: "Antar peternakan",
  antar_desa: "Antar desa",
};

const numberFormat = new Intl.NumberFormat("id-ID");
const thresholdFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });

function num(value: number) {
  return numberFormat.format(value);
}

function officerPatternLabel(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  return OFFICER_PATTERN_LABELS[value] ?? value.replaceAll("_", " ");
}

export function EpidemicCurvePanel({ investigation }: { investigation: Investigation }) {
  const curve = useMemo(() => buildEpidemicCurve(investigation), [investigation]);
  const compartments = useMemo(() => getPopulationCompartments(investigation), [investigation]);
  const pattern = curve.pattern;
  const tone: EpidemicPatternStatus = curve.patternKey;
  const hasPoints = curve.points.length > 0;
  const periodLabel = curve.granularity === "week" ? "minggu" : "hari";
  const officerLabel = officerPatternLabel(investigation.fields.pola_penyebaran);
  const formLink = `/investigasi/baru?id=${encodeURIComponent(investigation.id)}&section=D`;

  return (
    <div className="epi-panel">
      <div className="insight-pane-head epi-pane-head">
        <div>
          <h3>Kurva epidemik</h3>
          <p>
            Sumbu waktu memakai <b>tanggal mulai sakit (onset)</b>, bukan tanggal mati/sembuh. Dibentuk otomatis dari tabel{" "}
            <b>Kurva epidemik harian</b> di Bagian D (tanggal mulai sakit + jumlah hewan), atau dari tanggal sakit pada line
            listing bila tabel kurva belum diisi.
          </p>
        </div>
        <div className="epi-head-tags">
          <span className="insight-tag epi-tool-tag">Alat bantu · bukan diagnosis</span>
          {curve.source === "kurva_epidemik" && <span className="insight-tag">Sumber: tabel kurva harian Bagian D</span>}
          {curve.source === "line_listing" && <span className="insight-tag">Sumber: line listing Bagian D</span>}
          {curve.granularity === "week" && <span className="insight-tag">Agregasi mingguan</span>}
          <span className="insight-tag">
            {hasPoints ? `${num(curve.totalCases)} kasus · ${num(curve.durationDays)} hari` : "Belum ada tanggal kasus"}
          </span>
        </div>
      </div>

      {hasPoints ? (
        <>
          <div className="epi-layout">
            <section className="epi-chart-card" aria-label="Grafik kurva epidemik">
              <div className="epi-chart-head">
                <div>
                  <strong>Kasus baru per {periodLabel} menurut tanggal mulai sakit</strong>
                  <div className="epi-chart-sub">Hewan mati/sembuh tetap dihitung pada tanggal mulai sakitnya. Batang kuning menandai puncak lokal; garis putus-putus adalah ambang 60% puncak.</div>
                </div>
                <div className="epi-legend" aria-hidden="true">
                  <span className="epi-legend-item"><i className="epi-dot epi-dot-case" />Kasus</span>
                  <span className="epi-legend-item"><i className="epi-dot epi-dot-peak" />Puncak</span>
                  <span className="epi-legend-item"><i className="epi-dot epi-dot-threshold" />60% puncak</span>
                  {curve.points.length >= 3 && <span className="epi-legend-item"><i className="epi-dot epi-dot-trend" />Rerata 3 {periodLabel}</span>}
                </div>
              </div>
              <div className="epi-chart">
                <EpidemicCurveChart points={curve.points} threshold={curve.threshold} granularity={curve.granularity} />
              </div>
            </section>

            <aside className="epi-side">
              {pattern ? (
                <section className={`epi-pattern-card epi-tone-${tone}`} aria-label="Hasil deteksi pola kurva epidemik">
                  <div className="epi-pattern-eyebrow"><span className="epi-pulse" aria-hidden="true" />Pola terbaca · alat bantu</div>
                  <div className="epi-pattern-title-row">
                    <span className="epi-pattern-icon epi-pattern-icon-lg"><PatternIcon patternKey={pattern.key} size={17} /></span>
                    <div>
                      <strong className="epi-pattern-name">{pattern.label}</strong>
                      <div className="epi-pattern-cond">{pattern.condition}</div>
                    </div>
                  </div>
                  <dl className="epi-pattern-list">
                    <div>
                      <dt>Ciri kurva</dt>
                      <dd>{pattern.characteristic}</dd>
                    </div>
                    <div>
                      <dt>Dugaan sumber</dt>
                      <dd>{pattern.suspicion}</dd>
                    </div>
                  </dl>
                </section>
              ) : (
                <section className={`epi-pattern-card epi-tone-${tone}`} aria-label="Hasil deteksi pola kurva epidemik">
                  <div className="epi-pattern-eyebrow"><span className="epi-pulse" aria-hidden="true" />Hasil deteksi · alat bantu</div>
                  <div className="epi-pattern-title-row">
                    <span className="epi-pattern-icon epi-pattern-icon-lg"><Activity size={17} /></span>
                    <div>
                      <strong className="epi-pattern-name">Data belum cukup</strong>
                      <div className="epi-pattern-cond">
                        {curve.insufficientReason ?? "Minimal 5 kasus untuk mendeteksi pola kurva."}
                      </div>
                    </div>
                  </div>
                  <dl className="epi-pattern-list">
                    <div>
                      <dt>Yang diperlukan</dt>
                      <dd>
                        Minimal 5 ekor hewan di formulir ini berstatus sakit, mati, atau sembuh dengan tanggal sakit yang
                        valid. Investigasi tetap sah meski kurang dari 5; hanya pola otomatisnya belum ditampilkan.
                      </dd>
                    </div>
                  </dl>
                </section>
              )}

              <div className="epi-stats">
                <div className="epi-stat">
                  <div className="epi-stat-label">Total kasus</div>
                  <strong>{num(curve.totalCases)}</strong>
                  <div className="epi-stat-sub">hewan bergejala</div>
                </div>
                <div className="epi-stat">
                  <div className="epi-stat-label">Puncak tertinggi</div>
                  <strong>{num(curve.peakCases)}</strong>
                  <div className="epi-stat-sub">{curve.peakLabel ?? "—"}</div>
                </div>
                <div className="epi-stat">
                  <div className="epi-stat-label">Jumlah puncak</div>
                  <strong>{num(curve.peaks.length)}</strong>
                  <div className="epi-stat-sub">puncak lokal terdeteksi</div>
                </div>
                <div className="epi-stat">
                  <div className="epi-stat-label">{curve.granularity === "week" ? "Minggu" : "Hari"} ≥ 60% puncak</div>
                  <strong>{num(curve.elevatedCount)}</strong>
                  <div className="epi-stat-sub">≥ {thresholdFormat.format(curve.threshold)} kasus · beruntun {num(curve.longestElevatedRun)}</div>
                </div>
              </div>
            </aside>
          </div>

          <section className="epi-officer-pattern" aria-label="Pola penyebaran menurut petugas">
            <div>
              <span className="epi-officer-label">Pola penyebaran · pilihan petugas (Bagian D)</span>
              <strong>{officerLabel ?? "Belum diisi"}</strong>
            </div>
            <span className="insight-tag">{officerLabel ? "Pembanding pola otomatis" : "Isi di Bagian D"}</span>
          </section>

          <PatternReference activeKey={curve.patternKey} />

          <div className="epi-notes">
            <div className="epi-note">
              <Info size={13} aria-hidden="true" />
              <div>
                <strong>Catatan metode.</strong> {curve.note}
                {curve.granularity === "week" && " Rentang lebih dari setahun ditampilkan per minggu agar kurva tetap terbaca."}
              </div>
            </div>
            <div className="epi-note epi-note-source">
              <Info size={13} aria-hidden="true" />
              <div>
                <strong>Sumber data.</strong>{" "}
                {curve.source === "kurva_epidemik" ? (
                  <>
                    {num(curve.datedCases)} hewan kasus dari tabel <b>Kurva epidemik harian</b> Bagian D berdasarkan tanggal
                    mulai sakit
                    {curve.excludedHealthy > 0 ? ` · ${num(curve.excludedHealthy)} baris sehat di line listing tidak dihitung` : ""}.
                  </>
                ) : (
                  <>
                    {num(curve.datedCases)} tanggal sakit dari line listing
                    {curve.undatedCases > 0 ? ` · ${num(curve.undatedCases)} baris belum memiliki tanggal sakit` : ""}
                    {curve.excludedHealthy > 0 ? ` · ${num(curve.excludedHealthy)} hewan berstatus sehat tidak dihitung` : ""}.
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="epi-empty">
            <span className="epi-empty-icon"><Activity size={18} /></span>
            <div>
              <strong>Kurva epidemik harian belum dapat dibentuk</strong>
              <p>
                {compartments.sick > 0
                  ? `Tabel Populasi per spesies sudah mencatat ${num(compartments.sick)} hewan sakit, tetapi tabel itu tidak menyimpan tanggal kejadian sehingga belum bisa membentuk histogram harian.`
                  : "Isi tabel Populasi per spesies lalu masukkan jumlah kasus per tanggal."}{" "}
                Cara tercepat: isi tabel <b>Kurva epidemik harian</b> di Bagian D — cukup <b>tanggal mulai sakit</b> dan
                jumlah hewan, tanpa tanggal mati/sembuh per ekor. Alternatifnya isi <b>Tanggal sakit</b> di{" "}
                <b>Line listing</b>.
              </p>
              <p className="epi-empty-action"><Link href={formLink}>Buka Bagian D · Populasi &amp; kasus</Link></p>
              {curve.undatedCases > 0 && (
                <div className="epi-empty-meta">{num(curve.undatedCases)} baris line listing belum memiliki tanggal sakit yang valid.</div>
              )}
            </div>
          </div>
          <section className="epi-officer-pattern" aria-label="Pola penyebaran menurut petugas">
            <div>
              <span className="epi-officer-label">Pola penyebaran · pilihan petugas (Bagian D)</span>
              <strong>{officerLabel ?? "Belum diisi"}</strong>
            </div>
            <span className="insight-tag">{officerLabel ? "Pembanding pola otomatis" : "Isi di Bagian D"}</span>
          </section>
          <PatternReference activeKey={curve.patternKey} />
        </>
      )}

      <div className="epi-min-cases-note" role="note" aria-label="Penjelasan syarat minimal 5 kasus">
        <Info size={13} aria-hidden="true" />
        <div>
          <strong>Arti syarat &ldquo;minimal 5 kasus&rdquo;:</strong> {EPIDEMIC_MIN_CASES_NOTE}
        </div>
      </div>

      <section className="epi-compartment-card" aria-label="Kompartemen populasi dari tabel Populasi per spesies">
        <div className="epi-compartment-head">
          <div>
            <strong>Kompartemen populasi · Bagian D tabel Populasi per spesies</strong>
            <span>
              Total populasi berisiko, rentan, sakit aktif, mati, dipotong paksa, dan sembuh sebagai pembanding kurva.
              Histogram harian tetap memakai Tanggal sakit pada line listing karena tabel populasi tidak menyimpan tanggal.
            </span>
          </div>
          <span className="insight-tag">
            {compartments.population > 0 ? `${num(compartments.population)} ekor berisiko` : "Populasi belum diisi"}
          </span>
        </div>
        <div className="epi-compartment-grid">
          <CompartmentStat label="Populasi berisiko (N)" value={compartments.population} />
          <CompartmentStat label="Rentan (S₀)" value={compartments.susceptible} />
          <CompartmentStat label="Sakit aktif (I₀)" value={compartments.activeSick} />
          <CompartmentStat label="Mati" value={compartments.dead} tone="danger" />
          <CompartmentStat label="Dipotong paksa" value={compartments.culled} />
          <CompartmentStat label="Sembuh" value={compartments.recovered} tone="green" />
          <CompartmentStat label="Sehat saat ini" value={compartments.healthy} />
        </div>
        {compartments.sick > 0 && compartments.sick !== curve.datedCases && curve.datedCases > 0 && (
          <div className="epi-compartment-warning">
            <Info size={13} aria-hidden="true" />
            <span>
              Jumlah kasus bertanggal di line listing ({num(curve.datedCases)}) berbeda dengan total hewan sakit di tabel
              populasi ({num(compartments.sick)}). Data tidak diubah otomatis.
            </span>
          </div>
        )}
        <p className="epi-compartment-note">
          Rentan = populasi berisiko − sakit aktif − (mati + dipotong paksa + sembuh); sakit aktif = sakit kumulatif − mati −
          dipotong paksa − sembuh. Sembuh dihitung dari baris line listing berstatus <b>sembuh</b> karena tabel populasi per
          spesies tidak memiliki kolom sembuh.
        </p>
      </section>
    </div>
  );
}

function CompartmentStat({ label, value, tone }: { label: string; value: number; tone?: "danger" | "green" }) {
  return (
    <div className={`epi-compartment-stat${tone ? ` epi-compartment-${tone}` : ""}`}>
      <span>{label}</span>
      <strong>{num(value)}</strong>
      <small>ekor</small>
    </div>
  );
}

function PatternIcon({ patternKey, size }: { patternKey: EpidemicPatternKey; size: number }) {
  const Icon = PATTERN_ICONS[patternKey];
  return <Icon size={size} />;
}

function PatternReference({ activeKey }: { activeKey: EpidemicPatternStatus }) {
  return (
    <section className="epi-patterns-section" aria-label="Referensi pola kurva epidemik">
      <div className="epi-patterns-head">
        <div>
          <strong>Empat pola kurva epidemik</strong>
          <div className="epi-patterns-sub">Deteksi otomatis memakai aturan bawaan sebagai alat bantu, bukan diagnosis; pola yang sesuai dengan data disorot.</div>
        </div>
        <span className="insight-tag">Otomatis</span>
      </div>
      <div className="epi-patterns">
        {EPIDEMIC_PATTERNS.map((pattern) => {
          const active = activeKey === pattern.key;
          const Icon = PATTERN_ICONS[pattern.key];
          return (
            <div key={pattern.key} className={`epi-pattern-option epi-tone-${pattern.key}${active ? " is-active" : ""}`}>
              <div className="epi-pattern-option-top">
                <span className="epi-pattern-icon"><Icon size={14} /></span>
                <strong>{pattern.label}</strong>
                {active && <span className="epi-pattern-check" aria-label="Pola terdeteksi"><Check size={11} /></span>}
              </div>
              <div className="epi-pattern-option-cond">{pattern.condition}</div>
              <div className="epi-pattern-option-desc">{pattern.characteristic}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
