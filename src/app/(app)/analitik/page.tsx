"use client";

import Link from "next/link";
import { ArrowUpRight, ChartSpline } from "lucide-react";
import { useMemo, useState } from "react";
import { InvestigationInsights } from "@/components/investigation-insights";
import { InvestigationPicker } from "@/components/investigation-picker";
import { useInvestigationsStore } from "@/lib/use-investigations";
import type { Investigation } from "@/lib/investigations";

export default function AnalyticsPage() {
  const { investigations, loading } = useInvestigationsStore();
  const [selectedId, setSelectedId] = useState("");

  const options = useMemo(
    () => [...investigations].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [investigations],
  );
  const selected =
    options.find((item) => item.id === selectedId) ??
    options.find((item) => item.status === "validated") ??
    options[0] ??
    null;

  return (
    <>
      <div className="page-heading anim-rise" style={{ "--d": "0ms" } as React.CSSProperties}>
        <div>
          <div className="eyebrow"><span className="live-dot" aria-hidden="true" />Surveilans · Analitik</div>
          <h1>Analitik investigasi</h1>
          <p>Ringkasan Person · Place · Time, angka serangan per spesies, proyeksi SIR, riwayat, dan line listing dari formulir yang tersimpan.</p>
        </div>
      </div>

      {selected && (
        <div className="analytics-toolbar anim-rise" style={{ "--d": "70ms" } as React.CSSProperties}>
          <div className="analytics-toolbar-main">
            <span className="analytics-caption">Investigasi</span>
            <InvestigationPicker options={options} value={selected.id} onChange={setSelectedId} />
            <span className={`status-badge status-${selected.status}`}>{statusLabel(selected.status)}</span>
          </div>
          <Link className="button button-secondary analytics-open" href={`/investigasi/${selected.id}`}>
            Buka investigasi <ArrowUpRight size={14} />
          </Link>
        </div>
      )}

      {selected ? (
        <InvestigationInsights key={selected.id} investigation={selected} />
      ) : loading ? (
        <div className="panel anim-rise" style={{ "--d": "140ms" } as React.CSSProperties}><div className="chart-empty" style={{ height: 160 }}>Memuat investigasi...</div></div>
      ) : (
        <div className="panel empty-state anim-rise" style={{ "--d": "140ms" } as React.CSSProperties}>
          <span className="empty-state-icon"><ChartSpline size={18} /></span>
          <h3>Belum ada investigasi</h3>
          <p>Analitik muncul otomatis setelah formulir investigasi tersimpan.</p>
          <Link className="button button-primary button-small" href="/investigasi/baru">Buat investigasi</Link>
        </div>
      )}
    </>
  );
}

function statusLabel(status: Investigation["status"]) {
  if (status === "validated") return "Tervalidasi";
  if (status === "archived") return "Diarsipkan";
  return "Draft";
}
