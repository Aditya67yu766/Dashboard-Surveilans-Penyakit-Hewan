"use client";

import Link from "next/link";
import { ArrowUpRight, ClipboardList, Eye, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { Investigation } from "@/lib/investigations";
import { apiGetInvestigation } from "@/lib/api";
import { formatWibDate, formatWibDateTime } from "@/lib/datetime";
import { FormDetailSheet } from "@/components/form-detail-sheet";

const statusNames = { draft: "Draft", validated: "Tervalidasi", archived: "Diarsipkan" };

export function InvestigationList({
  investigations,
  compact = false,
}: {
  investigations: Investigation[];
  compact?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("semua");
  const [preview, setPreview] = useState<Investigation | null>(null);
  function openPreview(investigation: Investigation) {
    setPreview(investigation);
    // Daftar tidak memuat lampiran base64; ambil detail penuh saat pratinjau dibuka.
    apiGetInvestigation(investigation.id)
      .then((data) => {
        if (!data) return;
        setPreview((current) => (current && current.id === data.id ? data : current));
      })
      .catch(() => undefined);
  }
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return investigations
      .filter((investigation) => filter === "semua" || investigation.status === filter)
      .filter((investigation) => {
        const fields = investigation.fields;
        const haystack = [
          investigation.nomorFormulir,
          fields.diagnosis_kerja,
          fields.kabupaten,
          fields.desa,
          fields.pemilik_nama,
        ].join(" ").toLowerCase();
        return !normalized || haystack.includes(normalized);
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, compact ? 6 : undefined);
  }, [compact, filter, investigations, query]);

  if (compact) {
    return (
      <section className="panel feed-panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Investigasi terbaru</h2>
            <p className="panel-subtitle">{investigations.length} formulir tersimpan</p>
          </div>
          <Link className="panel-action" href="/investigasi">Lihat semua <ArrowUpRight size={13} /></Link>
        </div>
        {filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon"><Search size={18} /></div>
            <h3>Belum ada investigasi</h3>
            <p>Mulai catat kejadian penyakit dengan membuat investigasi baru.</p>
            <Link className="button button-primary button-small" href="/investigasi/baru">Buat investigasi</Link>
          </div>
        ) : (
          <div className="feed-list">
            {filtered.map((investigation, index) => {
              const fields = investigation.fields;
              const rows = investigation.tables.populasi ?? [];
              const sick = rows.reduce((total, row) => total + (Number(row.jml_sakit) || 0), 0);
              const location = [fields.desa, fields.kabupaten].filter(Boolean).join(", ");
              return (
                <Link key={investigation.id} href={`/investigasi/${investigation.id}`} className="feed-row row-anim" style={{ "--i": Math.min(index, 10) } as React.CSSProperties}>
                  <span className={`feed-icon status-${investigation.status}`}><ClipboardList size={16} /></span>
                  <span className="feed-main">
                    <strong className="feed-title">{String(fields.diagnosis_kerja || fields.penyakit_dicurigai_awal || "Belum ditentukan")}</strong>
                    <span className="feed-meta">{investigation.nomorFormulir} · {location || "Lokasi belum diisi"}</span>
                  </span>
                  <span className="feed-count">{sick.toLocaleString("id-ID")} sakit</span>
                  <span className={`status-badge status-${investigation.status}`}>{statusNames[investigation.status]}</span>
                  <span className="feed-date">{formatWibDate(investigation.updatedAt)}</span>
                  <ArrowUpRight className="feed-arrow" size={15} />
                </Link>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  return (
    <>
    <div className="panel table-panel">
      <div className="table-toolbar">
        <div>
          <h2 className="panel-title">{compact ? "Investigasi terbaru" : "Daftar investigasi"}</h2>
        </div>
        <div className="search-box">
          <Search size={14} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari nomor, penyakit, lokasi..." aria-label="Cari investigasi" />
        </div>
      </div>
      {!compact && (
        <div className="filter-tabs" style={{ padding: "0 17px 12px" }}>
          {[
            ["semua", "Semua"],
            ["draft", "Draft"],
            ["validated", "Tervalidasi"],
            ["archived", "Diarsipkan"],
          ].map(([value, label]) => (
            <button key={value} className={`filter-tab ${filter === value ? "active" : ""}`} onClick={() => setFilter(value)}>{label}</button>
          ))}
        </div>
      )}
      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon"><Search size={19} /></div>
          <h3>{query ? "Tidak ada hasil yang cocok" : "Belum ada data investigasi"}</h3>
          <p>{query ? "Coba kata kunci lain." : "Mulai catat kejadian penyakit dengan membuat investigasi baru."}</p>
          {!query && <Link className="button button-primary button-small" href="/investigasi/baru">Buat investigasi</Link>}
        </div>
      ) : (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Nomor formulir</th>
                <th>Penyakit / status kasus</th>
                <th>Lokasi</th>
                <th>Populasi terdampak</th>
                <th>Status laporan</th>
                <th>Terakhir diperbarui</th>
                <th aria-label="Aksi" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((investigation, index) => {
                const fields = investigation.fields;
                const rows = investigation.tables.populasi ?? [];
                const sick = rows.reduce((total, row) => total + (Number(row.jml_sakit) || 0), 0);
                const location = [fields.desa, fields.kabupaten].filter(Boolean).join(", ");
                return (
                  <tr key={investigation.id} className="row-anim" style={{ "--i": Math.min(index, 10) } as React.CSSProperties}>
                    <td>
                      <Link href={`/investigasi/${investigation.id}`} className="table-link">{investigation.nomorFormulir}<ArrowUpRight size={12} /></Link>
                      <div className="table-secondary">Dibuat {formatWibDateTime(investigation.createdAt)}</div>
                    </td>
                    <td><span className="table-primary">{String(fields.diagnosis_kerja || fields.penyakit_dicurigai_awal || "Belum ditentukan")}</span><div className="table-secondary">{String(fields.status_kasus || "suspek")}</div></td>
                    <td>{location || "Lokasi belum diisi"}</td>
                    <td>{sick.toLocaleString("id-ID")} sakit</td>
                    <td><span className={`status-badge status-${investigation.status}`}>{statusNames[investigation.status]}</span></td>
                    <td>{formatWibDateTime(investigation.updatedAt)}</td>
                    <td>
                      <div className="row-actions">
                        <button className="icon-button icon-eye" aria-label={`Lihat isian ${investigation.nomorFormulir}`} title="Lihat isian formulir" onClick={() => openPreview(investigation)}><Eye size={15} /></button>
                        <Link aria-label={`Buka ${investigation.nomorFormulir}`} className="icon-button" href={`/investigasi/${investigation.id}`}><ArrowUpRight size={16} /></Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
    {preview && <FormDetailSheet investigation={preview} open onClose={() => setPreview(null)} />}
    </>
  );
}
