"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { AnimatedNumber } from "@/components/animated-number";
import { InvestigationList } from "@/components/investigation-list";
import { useInvestigations } from "@/lib/use-investigations";

export default function InvestigationsPage() {
  const investigations = useInvestigations();
  const draftCount = investigations.filter((item) => item.status === "draft").length;
  const validatedCount = investigations.filter((item) => item.status === "validated").length;

  const metrics = [
    { label: "Total investigasi", value: investigations.length, caption: "Seluruh formulir di database" },
    { label: "Draft", value: draftCount, caption: "Belum disahkan" },
    { label: "Tervalidasi", value: validatedCount, caption: "Laporan siap dibagikan" },
  ];

  return (
    <>
      <div className="page-heading anim-rise" style={{ "--d": "0ms" } as React.CSSProperties}>
        <div>
          <div className="eyebrow"><span className="live-dot" aria-hidden="true" />Arsip data</div>
          <h1>Investigasi penyakit</h1>
          <p>Kelola formulir investigasi per lokasi kejadian, dari draft hingga laporan tervalidasi.</p>
        </div>
        <div className="heading-actions"><Link href="/investigasi/baru" className="button button-primary"><Plus size={16} /> Investigasi baru</Link></div>
      </div>
      <div className="metric-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        {metrics.map((metric, index) => (
          <div
            key={metric.label}
            className="metric-card anim-rise"
            style={{ "--d": `${90 + index * 70}ms` } as React.CSSProperties}
          >
            <div className="metric-top">{metric.label}</div>
            <div className="metric-value"><AnimatedNumber value={metric.value} /></div>
            <div className="metric-caption">{metric.caption}</div>
          </div>
        ))}
      </div>
      <div className="anim-rise" style={{ "--d": "330ms" } as React.CSSProperties}>
        <InvestigationList investigations={investigations} />
      </div>
    </>
  );
}
