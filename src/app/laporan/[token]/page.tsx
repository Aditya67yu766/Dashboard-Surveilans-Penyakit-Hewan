"use client";

import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { Activity, FileDown, ShieldAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiGetPublicReport } from "@/lib/api";
import { calculateHealthyPopulation, fieldSelectionValues, formatAttachmentSize, formatPercent, generateRecommendations, getEpidemiology, isImageAttachment, isZoonosisCase, parseAttachments, textListValues, type Investigation } from "@/lib/investigations";
import { RecommendationLists } from "@/components/recommendation-lists";

export default function PublicReportPage() {
  const params = useParams<{ token: string }>();
  const requestedToken = useRef("");
  const [investigation, setInvestigation] = useState<Investigation | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = params.token;
    if (!token || requestedToken.current === token) return;
    requestedToken.current = token;
    let active = true;
    setLoading(true);
    apiGetPublicReport(token)
      .then((report) => {
        if (active) setInvestigation(report);
      })
      .catch(() => {
        if (active) setInvestigation(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.token]);

  if (loading) return <div className="report-page"><div className="chart-empty">Memeriksa akses laporan...</div></div>;
  if (!investigation) {
    return (
      <div className="report-page">
        <div className="report-top"><div className="report-brand"><span className="brand-mark"><Activity size={18} /></span> BALAI VETERINER LAMPUNG</div></div>
        <div className="empty-state panel">
          <div className="empty-state-icon"><ShieldAlert size={18} /></div>
          <h3>Laporan tidak tersedia</h3>
          <p>Link tidak valid, sudah kedaluwarsa, atau aksesnya telah dicabut.</p>
          <Link href="/" className="button button-secondary button-small">Kembali</Link>
        </div>
      </div>
    );
  }

  const f = investigation.fields;
  const totals = getEpidemiology(investigation);
  const recommendations = generateRecommendations(investigation);
  const zoonosisCase = isZoonosisCase(investigation);
  const location = [f.desa, f.kecamatan, f.kabupaten, f.provinsi].filter(Boolean).join(", ");
  const fieldValue = (key: string) => {
    const value = key === "pemilik_nama"
      ? textListValues(f.pemilik_nama)
      : key === "tipe_lokasi"
        ? fieldSelectionValues(f, "tipe_lokasi", "tipe_lokasi_lain")
        : key === "kondisi_lingkungan"
          ? fieldSelectionValues(f, "kondisi_lingkungan", "kondisi_lingkungan_lain")
          : f[key];
    return Array.isArray(value) ? value.join(", ") : value === true ? "Ya" : value === false || value === undefined || value === "" ? "—" : String(value);
  };

  return (
    <div className="report-page">
      <div className="report-top print-hide">
        <div className="report-brand"><span className="brand-mark"><Activity size={18} /></span> BALAI VETERINER LAMPUNG</div>
        <button className="button button-primary" onClick={() => window.print()}><FileDown size={14} /> Cetak / simpan PDF</button>
      </div>
      <article className="report-paper">
        <div className="report-cover">
          <div className="brand-mark"><Activity size={21} /></div>
          <div className="eyebrow">Laporan investigasi penyakit hewan</div>
          <h2>{String(f.diagnosis_kerja || f.penyakit_dicurigai_awal || "Investigasi penyakit hewan")}</h2>
          <p style={{ marginBottom: 0 }}>{investigation.nomorFormulir} · Status tervalidasi</p>
          <div className="report-meta">
            <div><span>Lokasi</span><strong>{location || "—"}</strong></div>
            <div><span>Pemilik peternakan</span><strong>{fieldValue("pemilik_nama")}</strong></div>
            <div><span>Tanggal investigasi</span><strong>{fieldValue("tgl_investigasi_mulai")}</strong></div>
            <div><span>Status kasus</span><strong>{fieldValue("status_kasus")}</strong></div>
            <div><span>Ketua tim</span><strong>{fieldValue("ketua_tim_nama")}</strong></div>
            <div><span>Jumlah hewan sakit</span><strong>{totals.sick.toLocaleString("id-ID")}</strong></div>
          </div>
        </div>

        <h3>1. Ringkasan eksekutif</h3>
        <p>Investigasi {fieldValue("jenis_investigasi")} dilakukan di {location || "lokasi yang belum dicantumkan"} dengan diagnosis kerja {fieldValue("diagnosis_kerja")}. Status kasus: {fieldValue("status_kasus")}. Tercatat {totals.population.toLocaleString("id-ID")} hewan berisiko, {totals.sick.toLocaleString("id-ID")} sakit, dan {totals.dead.toLocaleString("id-ID")} mati.</p>
        <div className="calculation-grid">
          <div className="calculation-card"><span>Morbiditas</span><strong>{formatPercent(totals.morbidity)}</strong></div>
          <div className="calculation-card"><span>Mortalitas</span><strong>{formatPercent(totals.mortality)}</strong></div>
          <div className="calculation-card"><span>CFR</span><strong>{formatPercent(totals.cfr)}</strong></div>
          <div className="calculation-card"><span>Estimasi R₀*</span><strong>{totals.r0 === null ? "—" : totals.r0.toFixed(2)}</strong></div>
        </div>

        <h3>2. Identitas & lokasi</h3>
        <p>Pelapor: {fieldValue("nama_pelapor")} ({fieldValue("kontak_pelapor")}). Pemilik: {fieldValue("pemilik_nama")} ({fieldValue("pemilik_kontak")}). Lokasi investigasi: {location}. Tipe lokasi: {fieldValue("tipe_lokasi")}.</p>
        <h3>3. Populasi & distribusi kasus</h3>
        <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Spesies</th><th>Berisiko</th><th>Sakit</th><th>Mati</th><th>Dipotong</th><th>Sehat</th></tr></thead><tbody>
          {(investigation.tables.populasi ?? []).map((row, index) => <tr key={index}><td>{row.spesies_lain || row.spesies || "—"}</td><td>{row.populasi_berisiko || "0"}</td><td>{row.jml_sakit || "0"}</td><td>{row.jml_mati || "0"}</td><td>{row.jml_dipotong_paksa || "0"}</td><td>{calculateHealthyPopulation(row)}</td></tr>)}
        </tbody></table></div>
        <h3>4. Kronologi, klinis & epidemiologi</h3>
        <p>Hewan pertama sakit: {fieldValue("tgl_hewan_pertama_sakit")}. Pola penyebaran: {fieldValue("pola_penyebaran")}. Tanda klinis: {fieldValue("tanda_klinis")}. Faktor risiko: {fieldValue("faktor_risiko")}. Dugaan sumber penularan: {fieldValue("dugaan_sumber_penularan")}.</p>
        <h3>5. Diagnosis & laboratorium</h3>
        <p>Diagnosis kerja: {fieldValue("diagnosis_kerja")}. Diagnosis banding: {fieldValue("diagnosis_banding")}. Definisi kasus: {fieldValue("definisi_kasus")}. Ringkasan hasil laboratorium: {fieldValue("hasil_lab")}.</p>
        <h3>6. Zoonosis & kesehatan masyarakat</h3>
        {zoonosisCase ? (
          <p>Jumlah orang kontak: {fieldValue("zoonosis_kontak_orang")}. Orang bergejala: {fieldValue("zoonosis_orang_bergejala")}. Tindak lanjut: {fieldValue("zoonosis_tindak_lanjut")}.</p>
        ) : (
          <p>Bagian ini dilewati karena kasus tidak dikategorikan sebagai zoonosis.</p>
        )}
        <h3>7. Tindakan & rekomendasi otomatis</h3>
        <p>Tindakan yang dilakukan: {fieldValue("tindakan")}.</p>
        <RecommendationLists recommendations={recommendations} />
        <h3>8. Lampiran foto / sketsa</h3>
        <p>Keterangan: {fieldValue("lampiran_catatan")}</p>
        <PublicAttachmentSection value={f.lampiran_foto} />
        <h3>9. Pengesahan</h3>
        <p>Laporan divalidasi pada {formatValidatedAt(investigation.validatedAt)}. Ketua tim: {fieldValue("ketua_tim_nama")} · {fieldValue("ketua_tim_jabatan")} · {fieldValue("ketua_tim_instansi")}.</p>
        <p className="field-hint">*Estimasi R₀ dan simulasi epidemiologi bersifat ilustratif, bergantung pada parameter input, dan bukan pengganti konfirmasi diagnostik maupun penilaian epidemiolog.</p>
      </article>
    </div>
  );
}

function formatValidatedAt(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(date);
}

function PublicAttachmentSection({ value }: { value: unknown }) {
  const files = parseAttachments(typeof value === "string" ? value : undefined);
  if (files.length === 0) {
    return <p className="field-hint">Tidak ada lampiran foto / sketsa.</p>;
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
