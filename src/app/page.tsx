"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Plus, ShieldAlert } from "lucide-react";
import { useMemo } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { InvestigationList } from "@/components/investigation-list";
import {
  getEpidemiology,
  isZoonosisAlert,
  severityForR0,
} from "@/lib/investigations";
import { useInvestigations } from "@/lib/use-investigations";

export default function DashboardPage() {
  const investigations = useInvestigations();

  const summary = useMemo(() => {
    const active = investigations.filter((item) => item.status !== "archived");
    const drafts = investigations.filter((item) => item.status === "draft").length;
    const validated = investigations.filter((item) => item.status === "validated").length;
    const affected = investigations.reduce((sum, item) => {
      return sum + (item.tables.populasi ?? []).reduce((count, row) => count + (Number(row.jml_sakit) || 0), 0);
    }, 0);
    const highestR0 = investigations.reduce<number | null>((highest, item) => {
      const current = getEpidemiology(item).r0;
      return current === null ? highest : highest === null ? current : Math.max(highest, current);
    }, null);
    return { active: active.length, drafts, validated, affected, highestR0 };
  }, [investigations]);

  const population = useMemo(() => {
    const rows = investigations.flatMap((item) => item.tables.populasi ?? []);
    const sum = (key: string) => rows.reduce((total, row) => total + (Number(row[key]) || 0), 0);
    return {
      healthy: sum("jml_sehat_saat_ini"),
      sick: sum("jml_sakit"),
      dead: sum("jml_mati"),
      culled: sum("jml_dipotong_paksa"),
    };
  }, [investigations]);

  const populationTotal = population.healthy + population.sick + population.dead + population.culled;

  const trend = useMemo(() => {
    const days = new Map<string, number>();
    for (const investigation of investigations) {
      for (const row of investigation.tables.line_listing ?? []) {
        if (!row.tgl_sakit) continue;
        days.set(row.tgl_sakit, (days.get(row.tgl_sakit) ?? 0) + 1);
      }
    }
    return [...days.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, cases]) => ({
        date: new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00`)),
        kasus: cases,
      }));
  }, [investigations]);

  const highest = severityForR0(summary.highestR0);
  const zoonosisAlerts = investigations.filter(isZoonosisAlert);

  const populationItems = [
    { label: "Sehat", value: population.healthy, color: "#14b8a6" },
    { label: "Sakit", value: population.sick, color: "#f59e0b" },
    { label: "Mati", value: population.dead, color: "#ef4444" },
    { label: "Dipotong paksa", value: population.culled, color: "#8da2b8" },
  ];

  return (
    <>
      <div className="page-heading dash-heading">
        <div>
          <div className="eyebrow">Surveilans · BVET Lampung</div>
          <h1>Dashboard</h1>
          <p>Ringkasan cepat investigasi dan kasus penyakit hewan.</p>
        </div>
        <div className="heading-actions">
          <Link className="button button-secondary" href="/investigasi">Semua investigasi</Link>
          <Link className="button button-primary" href="/investigasi/baru"><Plus size={16} /> Investigasi baru</Link>
        </div>
      </div>

      {zoonosisAlerts.length > 0 && (
        <div className="alert-strip">
          <span className="alert-icon"><ShieldAlert size={16} /></span>
          <p><strong>{zoonosisAlerts.length} investigasi zoonosis</strong> mencatat kontak manusia. Tinjau APD dan koordinasi dengan Dinas Kesehatan.</p>
          <Link href="/investigasi" className="alert-link">Tinjau <ArrowRight size={13} /></Link>
        </div>
      )}

      <section className="stat-strip" aria-label="Ringkasan statistik">
        <div className="stat-item stat-primary">
          <span className="stat-label">Investigasi aktif</span>
          <strong className="stat-value">{summary.active.toLocaleString("id-ID")}</strong>
          <span className="stat-caption">{summary.drafts} draft · {summary.validated} tervalidasi</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Hewan sakit</span>
          <strong className="stat-value">{summary.affected.toLocaleString("id-ID")}</strong>
          <span className="stat-caption">Tercatat di seluruh formulir</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Menunggu validasi</span>
          <strong className="stat-value">{summary.drafts.toLocaleString("id-ID")}</strong>
          <span className="stat-caption">Draft perlu ditinjau</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Estimasi R₀</span>
          <strong className="stat-value">{summary.highestR0 === null ? "—" : summary.highestR0.toFixed(1)}</strong>
          <span className={`stat-caption tone-text-${highest.tone}`}>{highest.label}</span>
        </div>
      </section>

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Tren kasus baru</h2>
              <p className="panel-subtitle">14 hari terakhir · line listing</p>
            </div>
            <span className="step-indicator">Harian</span>
          </div>
          <div className="chart-wrap">
            {trend.length === 0 ? (
              <div className="chart-empty">Belum ada data line listing.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 8, right: 14, bottom: 0, left: -22 }}>
                  <CartesianGrid stroke="#edf0f6" strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} tickMargin={8} />
                  <YAxis allowDecimals={false} tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} width={38} />
                  <Tooltip contentStyle={{ border: "1px solid #e1e7f0", borderRadius: 12, fontSize: 11.5, boxShadow: "0 12px 28px #0f172a16" }} cursor={{ stroke: "#c7d2fe" }} />
                  <Line type="monotone" dataKey="kasus" name="Kasus baru" stroke="#4f46e5" strokeWidth={2.4} dot={{ r: 3, fill: "#4f46e5", strokeWidth: 0 }} activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff" }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="panel population-panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Komposisi populasi</h2>
              <p className="panel-subtitle">Akumulasi data D1</p>
            </div>
            <Link href="/investigasi" className="panel-action" aria-label="Lihat investigasi"><ArrowUpRight size={15} /></Link>
          </div>
          <div className="pop-bar" role="img" aria-label="Proporsi komposisi populasi">
            {populationItems.map((item) => (
              item.value > 0 && (
                <span
                  key={item.label}
                  className="pop-segment"
                  style={{ width: `${(item.value / Math.max(populationTotal, 1)) * 100}%`, background: item.color }}
                />
              )
            ))}
          </div>
          <div className="pop-legend">
            {populationItems.map((item) => (
              <div key={item.label} className="pop-row">
                <span className="pop-dot" style={{ background: item.color }} />
                <span>{item.label}</span>
                <strong className="pop-value">{item.value.toLocaleString("id-ID")}</strong>
                <span className="pop-pct">{populationTotal ? Math.round((item.value / populationTotal) * 100) : 0}%</span>
              </div>
            ))}
          </div>
          <div className="r0-banner">
            <div><span>R₀ tertinggi · estimasi</span><br /><strong>{summary.highestR0 === null ? "Belum ada" : summary.highestR0.toFixed(2)}</strong></div>
            <span className={`r0-badge tone-${highest.tone}`}>{highest.label}</span>
          </div>
        </section>
      </div>

      <InvestigationList investigations={investigations} compact />
    </>
  );
}
