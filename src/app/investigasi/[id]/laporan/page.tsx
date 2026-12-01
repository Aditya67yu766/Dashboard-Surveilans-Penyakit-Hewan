"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Activity, ArrowLeft, FileDown, ShieldAlert } from "lucide-react";
import { generateRecommendations, getEpidemiology, type FieldValue, type FormRow } from "@/lib/investigations";
import { useHasHydrated, useInvestigationsStore } from "@/lib/use-investigations";
import { RecommendationLists } from "@/components/recommendation-lists";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function InvestigationReportPage() {
  const params = useParams<{ id: string }>();
  const hydrated = useHasHydrated();
  const { investigations, loading } = useInvestigationsStore();
  const investigation = investigations.find((item) => item.id === params.id);

  if (!hydrated || loading) return <div className="report-page"><div className="chart-empty">Memuat laporan...</div></div>;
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
  const location = [fields.desa, fields.kecamatan, fields.kabupaten, fields.provinsi].filter(Boolean).join(", ");
  const value = (key: string) => formatValue(fields[key]);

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
          <ReportMetric label="Morbiditas" value={`${stats.morbidity.toFixed(2)}%`} />
          <ReportMetric label="Mortalitas" value={`${stats.mortality.toFixed(2)}%`} />
          <ReportMetric label="CFR" value={`${stats.cfr.toFixed(2)}%`} />
          <ReportMetric label="Estimasi R₀" value={stats.r0 === null ? "—" : stats.r0.toFixed(2)} />
        </div>
        {stats.population > 0 && (
          <div className="report-chart">
            <h3>Proyeksi simulasi epidemiologi (SIR · 30 hari)</h3>
            <p className="panel-subtitle">Proyeksi ilustratif berbasis parameter investigasi</p>
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={stats.sir} margin={{ top: 8, right: 12, bottom: 0, left: -20 }}>
                  <CartesianGrid stroke="#e8ede8" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: "#6f7c74", fontSize: 9 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#6f7c74", fontSize: 9 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ border: "1px solid #e8ede8", borderRadius: 8, fontSize: 10 }} />
                  <Line type="monotone" dataKey="susceptible" name="Rentan" stroke="#7193b6" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="infected" name="Terinfeksi" stroke="#d1784b" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="removed" name="Pulih / dikeluarkan" stroke="#3e8f5f" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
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
        <RowsTable rows={investigation.tables.populasi} columns={[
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
        <RowsTable rows={investigation.tables.timeline} columns={[["tgl", "Tanggal"], ["kejadian", "Perkembangan kasus"]]} />
        <h3>7. Klinis & patologi</h3>
        <DetailGrid entries={[
          ["Tanda klinis", value("tanda_klinis")],
          ["Tanda paling menonjol", value("tanda_paling_menonjol")],
          ["Catatan pemeriksaan fisik", value("ringkasan_pemeriksaan_fisik")],
          ["Kondisi nekropsi", value("nekropsi_kondisi")],
          ["Temuan nekropsi", ["nekropsi_kulit", "nekropsi_mulut", "nekropsi_napas", "nekropsi_jantung", "nekropsi_hati", "nekropsi_limpa", "nekropsi_ginjal", "nekropsi_lambung_usus", "nekropsi_kelenjar_limfe", "nekropsi_otak", "nekropsi_reproduksi", "nekropsi_lainnya"].map((key) => `${key.replace("nekropsi_", "")}: ${value(key)}`).filter((line) => !line.endsWith("—")).join("; ") || "—"],
        ]} />
        <RowsTable rows={investigation.tables.pemeriksaan_fisik} columns={[
          ["id_hewan", "ID hewan"], ["spesies_ras", "Spesies/ras"], ["umur", "Umur"], ["jenis_kelamin", "Kelamin"],
          ["bcs", "BCS"], ["suhu_c", "Suhu °C"], ["denyut_nadi", "Nadi"], ["frek_napas", "Napas"], ["temuan_utama", "Temuan utama"],
        ]} />
        <h3>8. Laboratorium & diagnosis</h3>
        <DetailGrid entries={[
          ["Diagnosis kerja", value("diagnosis_kerja")],
          ["Diagnosis banding", value("diagnosis_banding")],
          ["Status kasus", value("status_kasus")],
          ["Hasil laboratorium", value("hasil_lab")],
          ["Uji cepat lapangan", value("uji_cepat_lapangan")],
          ["Laboratorium tujuan", value("lab_tujuan")],
          ["Tanggal pengiriman", value("tgl_kirim_sampel")],
        ]} />
        <RowsTable rows={investigation.tables.spesimen} columns={[
          ["kode_sampel", "Kode sampel"], ["asal_hewan", "Asal hewan"], ["jenis_spesimen", "Jenis spesimen"],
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
        <DetailGrid entries={[
          ["Jumlah orang kontak", value("zoonosis_kontak_orang")],
          ["Orang bergejala", value("zoonosis_orang_bergejala")],
          ["APD", value("zoonosis_apd")],
          ["Dilaporkan ke Dinkes", value("zoonosis_lapor_dinkes")],
          ["Tindak lanjut", value("zoonosis_tindak_lanjut")],
        ]} />
        <h3>11. Tindakan & rekomendasi otomatis</h3>
        <DetailGrid entries={[
          ["Tindakan", value("tindakan")],
          ["Pemberitahuan kepada", value("pemberitahuan_kepada")],
          ["Pembahasan", value("pembahasan")],
        ]} />
        <RowsTable rows={investigation.tables.tindakan_detail} columns={[["nama", "Tindakan"], ["dilakukan", "Dilakukan"], ["tgl", "Tanggal"], ["keterangan", "Keterangan"]]} />
        <RecommendationLists recommendations={recommendations} />
        <h3>12. Pengesahan</h3>
        <RowsTable rows={investigation.tables.pengesahan} columns={[["peran", "Peran"], ["nama", "Nama"], ["jabatan", "Jabatan"], ["instansi", "Instansi"], ["tgl", "Tanggal"]]} />
        <p className="field-hint">Divalidasi pada {new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short" }).format(new Date(investigation.validatedAt ?? ""))}. Estimasi R₀ dan simulasi epidemiologi bersifat ilustratif, bukan pengganti konfirmasi diagnostik atau penilaian epidemiolog.</p>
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
