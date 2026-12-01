"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { InvestigationList } from "@/components/investigation-list";
import { useInvestigations } from "@/lib/use-investigations";

export default function InvestigationsPage() {
  const investigations = useInvestigations();
  const draftCount = investigations.filter((item) => item.status === "draft").length;
  const validatedCount = investigations.filter((item) => item.status === "validated").length;

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">Arsip data</div>
          <h1>Investigasi penyakit</h1>
          <p>Kelola formulir investigasi per lokasi kejadian, dari draft hingga laporan tervalidasi.</p>
        </div>
        <div className="heading-actions"><Link href="/investigasi/baru" className="button button-primary"><Plus size={16} /> Investigasi baru</Link></div>
      </div>
      <div className="metric-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <div className="metric-card"><div className="metric-top">Total investigasi</div><div className="metric-value">{investigations.length}</div><div className="metric-caption">Seluruh formulir di database</div></div>
        <div className="metric-card"><div className="metric-top">Draft</div><div className="metric-value">{draftCount}</div><div className="metric-caption">Belum disahkan</div></div>
        <div className="metric-card"><div className="metric-top">Tervalidasi</div><div className="metric-value">{validatedCount}</div><div className="metric-caption">Laporan siap dibagikan</div></div>
      </div>
      <InvestigationList investigations={investigations} />
    </>
  );
}
