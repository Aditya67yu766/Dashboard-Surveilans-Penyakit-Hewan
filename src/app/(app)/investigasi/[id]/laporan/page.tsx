"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { Activity, ArrowLeft, FileDown, ShieldAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { calculateHealthyPopulation, fieldSelectionValues, formatAttachmentSize, formatPercent, generateRecommendations, getEpidemiology, getSirAnchorDate, isImageAttachment, isZoonosisCase, parseAttachments, textListValues, type FieldValue, type FormRow, type Investigation } from "@/lib/investigations";
import { apiGetInvestigation } from "@/lib/api";
import { useInvestigationsStore } from "@/lib/use-investigations";
import { RecommendationLists } from "@/components/recommendation-lists";

const SirLineChart = dynamic(
  () => import("@/components/charts/sir-line-chart").then((mod) => mod.SirLineChart),
  { ssr: false, loading: () => <div className="chart-empty"><span className="skeleton-line skeleton-chart" /></div> },
);

export default function InvestigationReportPage() {
  const params = useParams<{ id: string }>();
  const { investigations, loading } = useInvestigationsStore();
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

  if (loading || (!summary && !full && detailLoading)) return <div className="report-page"><div className="chart-empty">Memuat laporan...</div></div>;
  if (!investigation || investigation.status !== "validated") {
    return (
      <div className="report-page">
        <div className="empty-state panel">
          <div className="empty-state-icon"><ShieldAlert size={18} /></div>
          <h3>Laporan belum tersedia</h3>
          <p>Hanya investigasi tervalidasi yang dapat dicetak sebagai laporan.</p>
          <Link className="button button-secondary button-small" href={`/investigasi/${params.id}`}><ArrowLeft size={13} /> Kembali ke investigasi</Link>
        </div>
      </div>
    );
  }

  const fields = investigation.fields;
  const stats = getEpidemiology(investigation);
  const recommendations = generateRecommendations(investigation);
  const zoonosisCase = isZoonosisCase(investigation);
  const location = [fields.desa, fields.kecamatan, fields.kabupaten, fields.provinsi].filter(Boolean).join(", ");
  const sirAnchor = getSirAnchorDate(fields);
  const value = (key: string) => formatValue(
    key === "pemilik_nama"
      ? textListValues(fields.pemilik_nama)
      : key === "biosekuriti"
        ? fieldSelectionValues(fields, "biosekuriti", "biosekuriti_lain", "Lainnya")
        : key === "tipe_lokasi"
          ? fieldSelectionValues(fields, "tipe_lokasi", "tipe_lokasi_lain")
          : key === "kondisi_lingkungan"
            ? fieldSelectionValues(fields, "kondisi_lingkungan", "kondisi_lingkungan_lain")
            : fields[key],
  );

  return (
    <div className="report-page">
      <div className="report-top print-hide">
        <Link className="button button-secondary" href={`/investigasi/${params.id}`}><ArrowLeft size={13} /> Kembali</Link>
        <button className="button button-primary" onClick={() => window.print()}><FileDown size={14} /> Cetak / simpan PDF</button>
      </div>
      <article className="report-paper">
        <div className="report-cover">
          <div className="brand-mark"><Activity size={21} /></div>
          <div className="eyebrow">Balai Veteriner Lampung · Laporan tervalidasi</div>
          <h2>Laporan Investigasi Penyakit Hewan</h2>
          <p>{investigation.nomorFormulir} · {value("diagnosis_kerja")}</p>
          <div className="report-meta">
            <div><span>Lokasi</span><strong>{location || "—"}</strong></div>
            <div><span>Pemilik peternakan</span><strong>{value("pemilik_nama")}</strong></div>
            <div><span>Tanggal investigasi</span><strong>{value("tgl_investigasi_mulai")}</strong></div>
            <div><span>Status kasus</span><strong>{value("status_kasus")}</strong></div>
            <div><span>Ketua tim</span><strong>{value("ketua_tim_nama")}</strong></div>
            <div><span>Status laporan</span><strong>TERVALIDASI</strong></div>
          </div>
        </div>

        <h3>1. Ringkasan eksekutif</h3>
        <p>Investigasi {value("jenis_investigasi")} dilakukan di {location || "lokasi yang belum dicantumkan"} dengan diagnosis kerja {value("diagnosis_kerja")} dan status kasus {value("status_kasus")}. Populasi berisiko {stats.population.toLocaleString("id-ID")}, sakit {stats.sick.toLocaleString("id-ID")}, dan mati {stats.dead.toLocaleString("id-ID")} ekor.</p>
        <div className="calculation-grid">
          <ReportMetric label="Morbiditas" value={formatPercent(stats.morbidity)} />
          <ReportMetric label="Mortalitas" value={formatPercent(stats.mortality)} />
          <ReportMetric label="CFR" value={formatPercent(stats.cfr)} />
          <ReportMetric label="Estimasi R₀" value={stats.r0 === null ? "—" : stats.r0.toFixed(2)} />
        </div>
        {stats.sir.length > 0 ? (
          <div className="report-chart">
            <h3>Proyeksi simulasi epidemiologi (SIR · 30 hari)</h3>
            <p className="panel-subtitle">Estimasi ilustratif, bukan peramalan resmi</p>
            <div className="chart-wrap">
              <SirLineChart
                data={stats.sir}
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
            </div>
          </div>
        ) : (
          <p className="panel-subtitle">{stats.sirReason ?? "Model SIR tidak berlaku untuk data ini."}</p>
        )}

        <h3>2. Latar belakang & identitas</h3>
        <DetailGrid entries={[
          ["Sumber informasi", value("sumber_informasi")],
          ["Pelapor", `${value("nama_pelapor")} · ${value("kontak_pelapor")}`],
          ["Tanggal laporan diterima", value("tgl_laporan_diterima")],
          ["Penyakit yang dicurigai", value("penyakit_dicurigai_awal")],
          ["Ketua tim", `${value("ketua_tim_nama")} · ${value("ketua_tim_instansi")}`],
          ["Anggota tim", tableSummary(investigation.tables.anggota_tim, ["nama", "instansi", "jabatan"])],
        ]} />
        <h3>3. Tujuan & metode</h3>
        <p>Investigasi dilakukan untuk mendeskripsikan kejadian penyakit, menilai faktor risiko, mengidentifikasi dugaan sumber penularan, dan menyusun rekomendasi pengendalian. Metode dan dasar penetapan: {value("dasar_penetapan")}. Definisi kasus: {value("definisi_kasus")}.</p>
        <h3>4. Lokasi & peternakan</h3>
        <DetailGrid entries={[
          ["Alamat lengkap", value("alamat_lengkap")],
          ["Koordinat", fields.koordinat_lat && fields.koordinat_lng ? `${value("koordinat_lat")}, ${value("koordinat_lng")}` : "—"],
          ["Tipe lokasi", value("tipe_lokasi")],
          ["Kondisi lingkungan", value("kondisi_lingkungan")],
          ["Tipe usaha", value("tipe_usaha")],
          ["Sistem pemeliharaan", value("sistem_pemeliharaan")],
          ["Biosekuriti", value("biosekuriti")],
          ["Sumber pakan / air", `${value("sumber_pakan")} / ${value("sumber_air")}`],
        ]} />
        <h3>5. Populasi & distribusi kasus</h3>
        <RowsTable rows={(investigation.tables.populasi ?? []).map((row) => ({ ...row, jml_sehat_saat_ini: String(calculateHealthyPopulation(row)) }))} columns={[
          ["spesies_lain", "Spesies lain"], ["spesies", "Spesies"], ["populasi_berisiko", "Berisiko"],
          ["jml_sakit", "Sakit"], ["jml_mati", "Mati"], ["jml_dipotong_paksa", "Dipotong"], ["jml_sehat_saat_ini", "Sehat"],
        ]} />
        <h3>6. Kronologi & riwayat</h3>
        <DetailGrid entries={[
          ["Hewan pertama sakit", value("tgl_hewan_pertama_sakit")],
          ["Hewan pertama mati", value("tgl_hewan_pertama_mati")],
          ["Kasus terakhir", value("tgl_kasus_terakhir")],
          ["Pola penyebaran", value("pola_penyebaran")],
          ["Penyakit serupa 12 bulan terakhir", value("penyakit_serupa_12bln")],
          ["Penyakit serupa sekitar lokasi", value("penyakit_serupa_sekitar")],
        ]} />
        <RowsTable rows={investigation.tables.timeline} columns={[["tgl", "Tanggal"], ["id_hewan", "ID hewan"], ["status", "Status"], ["dijual_kemana", "Dijual ke mana"], ["kejadian", "Perkembangan kasus"]]} />
        <h3>7. Klinis & patologi</h3>
        <DetailGrid entries={[
          ["Tanda klinis", value("tanda_klinis")],
          ["Tanda paling menonjol", value("tanda_paling_menonjol")],
          ["Catatan pemeriksaan fisik", value("ringkasan_pemeriksaan_fisik")],
          ["Kondisi nekropsi", value("nekropsi_kondisi")],
          ["Temuan nekropsi", ["nekropsi_kulit", "nekropsi_mulut", "nekropsi_napas", "nekropsi_jantung", "nekropsi_hati", "nekropsi_limpa", "nekropsi_ginjal", "nekropsi_lambung_usus", "nekropsi_kelenjar_limfe", "nekropsi_otak", "nekropsi_reproduksi", "nekropsi_lainnya"].map((key) => `${key.replace("nekropsi_", "")}: ${value(key)}`).filter((line) => !line.endsWith("—")).join("; ") || "—"],
        ]} />
        <RowsTable rows={investigation.tables.pemeriksaan_fisik} columns={[
          ["id_hewan", "ID hewan"], ["spesies_ras", "Spesies/ras"], ["umur", "Umur"], ["satuan_umur", "Satuan umur"], ["jenis_kelamin", "Kelamin"],
          ["bcs", "BCS"], ["suhu_c", "Suhu °C"], ["denyut_nadi", "Nadi"], ["frek_napas", "Napas"],
        ]} />
        <h3>8. Laboratorium & diagnosis</h3>
        <DetailGrid entries={[
          ["Diagnosis kerja", value("diagnosis_kerja")],
          ["Diagnosis banding", value("diagnosis_banding")],
          ["Status kasus", value("status_kasus")],
          ["Hasil laboratorium", value("hasil_lab")],
          ["Uji cepat lapangan", value("uji_cepat_lapangan")],
          ["Tanggal pengiriman", value("tgl_kirim_sampel")],
        ]} />
        <RowsTable rows={investigation.tables.lab_tujuan} columns={[["lab_tujuan", "Laboratorium tujuan"]]} />
        <RowsTable rows={investigation.tables.spesimen} columns={[
          ["kode_sampel", "Kode sampel"], ["jenis_hewan", "Jenis hewan"], ["jenis_spesimen", "Jenis spesimen"],
          ["jumlah", "Jumlah"], ["media_pengawet", "Media/pengawet"], ["uji_diminta", "Uji diminta"], ["suhu_kirim", "Suhu kirim"],
        ]} />
        <h3>9. Faktor risiko & penelusuran</h3>
        <DetailGrid entries={[
          ["Faktor risiko", value("faktor_risiko")],
          ["Faktor risiko lainnya", value("faktor_lain")],
          ["Dugaan sumber penularan", value("dugaan_sumber_penularan")],
        ]} />
        <RowsTable rows={investigation.tables.lalu_lintas} columns={[["tgl", "Tanggal"], ["arah", "Arah"], ["jenis_jumlah", "Jenis/jumlah"], ["asal_tujuan", "Asal/tujuan"], ["keterangan", "Keterangan"]]} />
        <RowsTable rows={investigation.tables.peternakan_sekitar} columns={[["pemilik_lokasi", "Peternakan/lokasi"], ["jarak_m", "Jarak (m)"], ["spesies", "Spesies"], ["populasi", "Populasi"], ["ada_hewan_sakit", "Ada sakit?"]]} />
        <h3>10. Zoonosis & kesehatan masyarakat</h3>
        {zoonosisCase ? (
          <DetailGrid entries={[
            ["Jumlah orang kontak", value("zoonosis_kontak_orang")],
            ["Orang bergejala", value("zoonosis_orang_bergejala")],
            ["APD", value("zoonosis_apd")],
            ["Dilaporkan ke Dinkes", value("zoonosis_lapor_dinkes")],
            ["Tindak lanjut", value("zoonosis_tindak_lanjut")],
          ]} />
        ) : (
          <p className="field-hint">Bagian ini dilewati karena kasus tidak dikategorikan sebagai zoonosis.</p>
        )}
        <h3>11. Tindakan & rekomendasi otomatis</h3>
        <DetailGrid entries={[
          ["Tindakan", value("tindakan")],
          ["Pemberitahuan kepada", value("pemberitahuan_kepada")],
          ["Pembahasan", value("pembahasan")],
        ]} />
        <RowsTable rows={investigation.tables.tindakan_detail} columns={[["nama", "Tindakan"], ["dilakukan", "Dilakukan"], ["tgl", "Tanggal"], ["keterangan", "Keterangan"]]} />
        <RecommendationLists recommendations={recommendations} />
        <h3>12. Lampiran & parameter</h3>
        <DetailGrid entries={[
          ["Keterangan lampiran", value("lampiran_catatan")],
        ]} />
        <AttachmentSection value={fields.lampiran_foto} loading={!full && detailLoading} />
        <h3>13. Pengesahan</h3>
        <RowsTable rows={investigation.tables.pengesahan} columns={[["peran", "Peran"], ["nama", "Nama"], ["jabatan", "Jabatan"], ["instansi", "Instansi"], ["tgl", "Tanggal"]]} />
        <p className="field-hint">Divalidasi pada {formatDateTime(investigation.validatedAt) ?? "—"}. Estimasi R₀ dan simulasi epidemiologi bersifat ilustratif, bukan pengganti konfirmasi diagnostik atau penilaian epidemiolog.</p>
      </article>
    </div>
  );
}

function formatValue(value: FieldValue | undefined) {
  if (Array.isArray(value)) return value.join(", ") || "—";
  if (value === true) return "Ya";
  if (value === false || value === undefined || value === "") return "—";
  return String(value);
}

function formatDateTime(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(date);
}

function ReportMetric({ label, value }: { label: string; value: string }) {
  return <div className="calculation-card"><span>{label}</span><strong>{value}</strong></div>;
}

function tableSummary(rows: FormRow[] | undefined, columns: string[]) {
  const populated = rows?.filter((row) => Object.values(row).some(Boolean)) ?? [];
  return populated.length
    ? populated.map((row) => columns.map((key) => row[key]).filter(Boolean).join(" · ")).join("; ")
    : "—";
}

function DetailGrid({ entries }: { entries: [string, string][] }) {
  return <div className="detail-grid">{entries.map(([label, content]) => <div key={label} className="detail-block"><span>{label}</span><strong>{content}</strong></div>)}</div>;
}

function RowsTable({ rows, columns }: { rows: FormRow[] | undefined; columns: [string, string][] }) {
  if (!rows?.some((row) => Object.values(row).some(Boolean))) return null;
  return (
    <div className="data-table-wrap" style={{ marginTop: 10 }}>
      <table className="data-table">
        <thead><tr>{columns.map(([, label]) => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{rows.filter((row) => Object.values(row).some(Boolean)).map((row, index) => <tr key={index}>{columns.map(([key]) => <td key={key}>{row[key] || "—"}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function AttachmentSection({ value, loading }: { value: FieldValue | undefined; loading: boolean }) {
  if (loading) {
    return <p className="field-hint" style={{ marginTop: 8 }}>Memuat lampiran...</p>;
  }
  const files = parseAttachments(value);
  if (files.length === 0) {
    return <p className="field-hint" style={{ marginTop: 8 }}>Tidak ada lampiran foto / sketsa.</p>;
  }
  return (
    <div className="attachment-grid" style={{ marginTop: 10 }}>
      {files.map((file, index) => (
        <div key={`${file.name}-${index}`} className="attachment-card">
          {isImageAttachment(file) ? (
            <a href={file.dataUrl} target="_blank" rel="noreferrer" download={file.name}>
              <Image className="attachment-preview" src={file.dataUrl} alt={file.name} width={800} height={600} unoptimized />
            </a>
          ) : (
            <a className="attachment-doc" href={file.dataUrl} target="_blank" rel="noreferrer" download={file.name}>
              <span className="attachment-doc-badge">PDF</span>
              <span style={{ fontSize: 12, color: "#64748b" }}>Dokumen lampiran</span>
            </a>
          )}
          <div className="attachment-body">
            <div style={{ minWidth: 0 }}>
              <div className="attachment-name" title={file.name}>{file.name}</div>
              <div className="attachment-meta">{formatAttachmentSize(file.size)} · {isImageAttachment(file) ? "Foto / sketsa" : "Dokumen PDF"}</div>
            </div>
            <a className="attachment-open" href={file.dataUrl} download={file.name} target="_blank" rel="noreferrer">Buka</a>
          </div>
        </div>
      ))}
    </div>
  );
}
