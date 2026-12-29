"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowUpRight, CheckCircle2, Clock3, Copy, Eye, FileDown, Link2, LockKeyhole, Pencil, ShieldAlert, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  calculateHealthyPopulation,
  formatPercent,
  generateRecommendations,
  getEpidemiology,
  getSirAnchorDate,
  severityForR0,
  textListValues,
  type Investigation,
} from "@/lib/investigations";
import { apiCreateReportLink, apiDeleteInvestigation, apiGetInvestigation, apiRevokeReportLink, apiUpsertInvestigation, notifyInvestigationsChanged } from "@/lib/api";
import { useInvestigationsStore } from "@/lib/use-investigations";
import { RecommendationLists } from "@/components/recommendation-lists";
import { FormDetailSheet } from "@/components/form-detail-sheet";

const SirLineChart = dynamic(
  () => import("@/components/charts/sir-line-chart").then((mod) => mod.SirLineChart),
  { ssr: false, loading: () => <div className="chart-empty"><span className="skeleton-line skeleton-chart" /></div> },
);

export default function InvestigationDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const { investigations, loading, refresh } = useInvestigationsStore();
  const summary = investigations.find((item) => item.id === params.id) ?? null;
  const [full, setFull] = useState<Investigation | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);
  const loadedKey = useRef<string | null>(null);
  const summaryUpdatedAt = summary?.updatedAt ?? "";

  useEffect(() => {
    const id = params.id;
    if (!id) return;
    const key = `${id}:${summaryUpdatedAt}`;
    if (loadedKey.current === key) {
      setDetailLoading(false);
      return;
    }
    let active = true;
    setDetailLoading(true);
    apiGetInvestigation(id)
      .then((data) => {
        if (!active) return;
        if (data) {
          loadedKey.current = `${data.id}:${data.updatedAt}`;
          setFull(data);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.id, summaryUpdatedAt]);

  const investigation = full ?? summary;
  const epidemiology = useMemo(() => investigation ? getEpidemiology(investigation) : null, [investigation]);
  if (!investigation) {
    if (loading || detailLoading) {
      return <div className="empty-state panel"><p>Memuat investigasi...</p></div>;
    }
    return (
      <div className="empty-state panel">
        <div className="empty-state-icon"><ShieldAlert size={18} /></div>
        <h3>Investigasi tidak ditemukan</h3>
        <p>Data mungkin sudah dihapus.</p>
        <Link href="/investigasi" className="button button-secondary button-small"><ArrowLeft size={13} /> Kembali ke daftar</Link>
      </div>
    );
  }

  const f = investigation.fields;
  const totals = epidemiology!;
  const recommendations = generateRecommendations(investigation);
  const r0Status = severityForR0(totals.r0);
  const validated = investigation.status === "validated";
  const location = [f.desa, f.kecamatan, f.kabupaten, f.provinsi].filter(Boolean).join(", ");
  const sirAnchor = getSirAnchorDate(f);

  async function persist(next: Investigation) {
    try {
      await apiUpsertInvestigation(next);
      notifyInvestigationsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan perubahan.");
    }
  }

  async function generateToken() {
    if (!investigation || investigation.status !== "validated") {
      setError("Link laporan hanya dapat dibuat setelah laporan tervalidasi.");
      return;
    }
    setError("");
    try {
      const updated = await apiCreateReportLink(investigation.id);
      loadedKey.current = `${updated.id}:${updated.updatedAt}`;
      setFull(updated);
      notifyInvestigationsChanged();
      const token = updated.shareToken;
      if (!token) throw new Error("Token tidak dikembalikan server.");
      const link = `${window.location.origin}/laporan/${token}`;
      await navigator.clipboard.writeText(link).then(() => setNotice("Link laporan disalin. Berlaku selama 30 hari.")).catch(() => {
        setError(`Link dibuat. Salin manual: ${link}`);
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat link laporan.");
    }
  }

  async function revokeToken() {
    if (!investigation?.shareToken) return;
    try {
      const updated = await apiRevokeReportLink(investigation.id);
      loadedKey.current = `${updated.id}:${updated.updatedAt}`;
      setFull(updated);
      notifyInvestigationsChanged();
      refresh();
      setNotice("Akses link laporan telah dicabut.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mencabut akses link.");
    }
  }

  async function archive() {
    if (!investigation) return;
    await persist({ ...investigation, status: "archived" });
    setNotice("Investigasi dipindahkan ke arsip.");
  }

  async function remove() {
    if (!investigation || !window.confirm(`Hapus permanen ${investigation.nomorFormulir} dari database?`)) return;
    try {
      await apiDeleteInvestigation(investigation.id);
      notifyInvestigationsChanged();
      router.push("/investigasi");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus investigasi.");
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow"><Link href="/investigasi">Investigasi</Link> / Detail</div>
          <h1>{String(f.diagnosis_kerja || f.penyakit_dicurigai_awal || "Investigasi penyakit")}</h1>
          <p>{investigation.nomorFormulir} · {[location, textListValues(f.pemilik_nama).join(", ")].filter(Boolean).join(" · ") || "Lokasi belum diisi"}</p>
          <div className="record-meta">
            <Clock3 size={12} />
            <span>Diinput {formatRecordTime(investigation.createdAt)}</span>
            <span className="record-meta-sep" aria-hidden="true">·</span>
            <span>Terakhir diperbarui {formatRecordTime(investigation.updatedAt)}</span>
          </div>
        </div>
        <div className="heading-actions">
          <Link className="button button-secondary" href="/investigasi"><ArrowLeft size={14} /> Kembali</Link>
          <button className="button button-secondary icon-eye" onClick={() => setFormOpen(true)}><Eye size={14} /> Lihat isian</button>
          {!validated && <Link className="button button-primary" href={`/investigasi/baru?id=${investigation.id}`} prefetch={false}><Pencil size={14} /> Lanjutkan draft</Link>}
          {validated && <Link className="button button-primary" href={`/investigasi/${investigation.id}/laporan`}><FileDown size={14} /> Cetak / PDF</Link>}
        </div>
      </div>

      {searchParams.get("validated") === "1" && <div className="notice" style={{ marginBottom: 15 }}><CheckCircle2 size={15} /><div>Laporan berhasil divalidasi. Tinjau data lalu buat link read-only untuk distribusi.</div></div>}
      {notice && <div className="notice" style={{ marginBottom: 15 }}><CheckCircle2 size={15} /><div>{notice}</div></div>}
      {error && <div className="notice warning" style={{ marginBottom: 15 }}><ShieldAlert size={15} /><div>{error}</div></div>}

      <div className="metric-grid">
        <DetailMetric label="Status laporan" value={investigation.status === "validated" ? "Tervalidasi" : investigation.status === "archived" ? "Diarsipkan" : "Draft"} caption={investigation.validatedAt ? `Disahkan ${formatDateOnly(investigation.validatedAt)}` : "Belum disahkan"} />
        <DetailMetric label="Morbiditas" value={formatPercent(totals.morbidity)} caption={`${totals.sick.toLocaleString("id-ID")} dari ${totals.population.toLocaleString("id-ID")} hewan berisiko`} />
        <DetailMetric label="Mortalitas / CFR" value={`${formatPercent(totals.mortality)} / ${formatPercent(totals.cfr)}`} caption={`${totals.dead.toLocaleString("id-ID")} hewan mati`} />
        <DetailMetric label="Estimasi R₀" value={totals.r0 === null ? "—" : totals.r0.toFixed(2)} caption={totals.r0 === null ? (totals.r0Reason ?? "Belum dihitung") : r0Status.label} />
      </div>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-header"><div><h2 className="panel-title">Simulasi SIR · 30 hari</h2><p className="panel-subtitle">Estimasi ilustratif, bukan peramalan resmi</p></div><span className={`r0-badge tone-${r0Status.tone}`}>R₀ {totals.r0 === null ? "—" : totals.r0.toFixed(2)}</span></div>
          <div className="chart-wrap">
            {!totals.sirApplicable ? <div className="chart-empty">{totals.sirReason ?? "Model SIR tidak berlaku untuk data ini."}</div> : (
              <SirLineChart
                data={totals.sir}
                anchor={sirAnchor}
                margin={{ top: 8, right: 12, bottom: 0, left: -20 }}
                tickColor="#6f7c74"
                tickSize={9}
                gridColor="#e8ede8"
                colors={{ susceptible: "#7193b6", infected: "#d1784b", removed: "#3e8f5f" }}
                strokeWidths={{ susceptible: 2, infected: 2, removed: 2 }}
                removedLabel="Removed (pulih/keluar)"
                showGrid
              />
            )}
          </div>
          <div className="chart-legend"><span><i className="legend-dot" style={{ background: "#7193b6" }} />Rentan (S)</span><span><i className="legend-dot" style={{ background: "#d1784b" }} />Terinfeksi (I)</span><span><i className="legend-dot" style={{ background: "#3e8f5f" }} />Removed (R)</span></div>
        </section>
        <section className="panel">
          <div className="panel-header"><div><h2 className="panel-title">Akses laporan</h2><p className="panel-subtitle">Link read-only untuk dinas atau pemilik</p></div></div>
          <div style={{ padding: "0 16px 16px" }}>
            {!validated ? (
              <div className="notice warning"><LockKeyhole size={15} /><div>Laporan harus tervalidasi sebelum link eksternal dapat dibuat.</div></div>
            ) : !investigation.shareToken || investigation.shareRevoked ? (
              <div>
                <div className="notice"><Link2 size={15} /><div>Link token hanya menampilkan data baca-saja dan memiliki masa berlaku 30 hari.</div></div>
                <button className="button button-primary" style={{ width: "100%", marginTop: 12 }} onClick={generateToken}><Link2 size={14} /> Buat & salin link</button>
              </div>
            ) : (
              <div>
                <div className="notice"><CheckCircle2 size={15} /><div>Link aktif · berakhir {formatDateOnly(investigation.shareExpiresAt)}<br />Dibuka {investigation.viewCount ?? 0} kali{investigation.shareLastViewedAt ? ` · terakhir ${formatRecordTime(investigation.shareLastViewedAt)}` : ""}</div></div>
                <div style={{ display: "flex", gap: 7, marginTop: 11 }}>
                  <button className="button button-secondary" style={{ flex: 1 }} onClick={() => {
                    const link = `${window.location.origin}/laporan/${investigation.shareToken}`;
                    navigator.clipboard.writeText(link).then(() => setNotice("Link laporan disalin.")).catch(() => setError(`Salin manual: ${link}`));
                  }}><Copy size={13} /> Salin link</button>
                  <Link className="button button-secondary" href={`/laporan/${investigation.shareToken}`} target="_blank"><ArrowUpRight size={13} /> Pratinjau</Link>
                </div>
                <button className="button button-danger" style={{ width: "100%", marginTop: 8 }} onClick={revokeToken}><LockKeyhole size={13} /> Cabut akses link</button>
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-header"><div><h2 className="panel-title">Ringkasan formulir</h2><p className="panel-subtitle">Informasi dari bagian A–N yang telah diisi</p></div><button className="panel-action" onClick={() => setFormOpen(true)}>Buka semua isian <ArrowUpRight size={13} /></button></div>
        <div className="form-body">
          <div className="detail-grid">
            <Detail label="Jenis investigasi" value={f.jenis_investigasi} />
            <Detail label="Status kasus" value={f.status_kasus} />
            <Detail label="Lokasi" value={location} />
            <Detail label="Pemilik" value={f.pemilik_nama} />
            <Detail label="Kontak pemilik" value={f.pemilik_kontak} />
            <Detail label="Tanggal pertama sakit" value={f.tgl_hewan_pertama_sakit} />
            <Detail label="Pola penyebaran" value={f.pola_penyebaran} />
            <Detail label="Tanda klinis" value={f.tanda_klinis} />
            <Detail label="Faktor risiko" value={f.faktor_risiko} />
            <Detail label="Tindakan" value={f.tindakan} />
            <Detail label="Diagnosis kerja" value={f.diagnosis_kerja} />
          </div>
          <h3 style={{ margin: "21px 0 9px", fontSize: 11 }}>Populasi per spesies</h3>
          {(investigation.tables.populasi ?? []).length === 0 ? <p className="field-hint">Tidak ada data populasi.</p> : (
            <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Spesies</th><th>Berisiko</th><th>Sakit</th><th>Mati</th><th>Dipotong</th><th>Sehat</th></tr></thead><tbody>
              {(investigation.tables.populasi ?? []).map((row, index) => <tr key={index}><td>{row.spesies_lain || row.spesies || "—"}</td><td>{row.populasi_berisiko || "0"}</td><td>{row.jml_sakit || "0"}</td><td>{row.jml_mati || "0"}</td><td>{row.jml_dipotong_paksa || "0"}</td><td>{calculateHealthyPopulation(row)}</td></tr>)}
            </tbody></table></div>
          )}
          <h3 style={{ margin: "21px 0 9px", fontSize: 11 }}>Rekomendasi otomatis</h3>
          <RecommendationLists recommendations={recommendations} />
        </div>
      </section>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 14 }}>
        {validated ? <button className="button button-secondary" onClick={archive}><LockKeyhole size={13} /> Arsipkan</button> : <span />}
        <button className="button button-danger button-small" onClick={remove}><Trash2 size={13} /> Hapus investigasi</button>
      </div>

      <FormDetailSheet investigation={investigation} open={formOpen} onClose={() => setFormOpen(false)} />
    </>
  );
}

function formatRecordTime(iso?: string) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(date);
}

function formatDateOnly(iso?: string) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(date);
}

function DetailMetric({ label, value, caption }: { label: string; value: string; caption: string }) {
  return <div className="metric-card"><div className="metric-top">{label}</div><div className="metric-value" style={{ fontSize: 19 }}>{value}</div><div className="metric-caption">{caption}</div></div>;
}

function Detail({ label, value }: { label: string; value: unknown }) {
  const display = Array.isArray(value) ? value.join(", ") : value === false || value === undefined || value === "" || value === null ? "—" : String(value);
  return <div className="detail-block"><span>{label}</span><strong>{display}</strong></div>;
}
