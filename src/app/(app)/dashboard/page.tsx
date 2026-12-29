"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Plus, ShieldAlert } from "lucide-react";
import { useMemo } from "react";
import { AnimatedNumber } from "@/components/animated-number";
import { InvestigationList } from "@/components/investigation-list";
import {
  calculateHealthyPopulation,
  getEpidemiology,
  getNewCaseTrend,
  isZoonosisAlert,
  severityForR0,
} from "@/lib/investigations";
import { useInvestigationsStore } from "@/lib/use-investigations";

const TrendLineChart = dynamic(
  () => import("@/components/charts/trend-line-chart").then((mod) => mod.TrendLineChart),
  {
    ssr: false,
    loading: () => <div className="chart-empty"><span className="skeleton-line skeleton-chart" /></div>,
  },
);

export default function DashboardPage() {
  const { investigations, loading } = useInvestigationsStore();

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
      healthy: rows.reduce((total, row) => total + calculateHealthyPopulation(row), 0),
      sick: sum("jml_sakit"),
      dead: sum("jml_mati"),
      culled: sum("jml_dipotong_paksa"),
    };
  }, [investigations]);

  const populationTotal = population.healthy + population.sick + population.dead + population.culled;

  const trend = useMemo(() => getNewCaseTrend(investigations), [investigations]);
  const trendTotal = trend.reduce((total, point) => total + point.kasus, 0);
  const trendRange = trend.length
    ? `${trend[0].label} – ${trend[trend.length - 1].label} ${trend[trend.length - 1].date.slice(0, 4)}`
    : "14 hari terakhir";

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
      <div className="page-heading dash-heading anim-rise" style={{ "--d": "0ms" } as React.CSSProperties}>
        <div>
          <div className="eyebrow"><span className="live-dot" aria-hidden="true" />Surveilans · BVET Lampung</div>
          <h1>Dashboard</h1>
        </div>
        <div className="heading-actions">
          <Link className="button button-secondary" href="/investigasi">Semua investigasi</Link>
          <Link className="button button-primary" href="/investigasi/baru"><Plus size={16} /> Investigasi baru</Link>
        </div>
      </div>

      {zoonosisAlerts.length > 0 && (
        <div className="alert-strip anim-rise" style={{ "--d": "60ms" } as React.CSSProperties}>
          <span className="alert-icon"><ShieldAlert size={16} /></span>
          <p><strong>{zoonosisAlerts.length} investigasi zoonosis</strong> mencatat kontak manusia.</p>
          <Link href="/investigasi" className="alert-link">Tinjau <ArrowRight size={13} /></Link>
        </div>
      )}

      <section className="stat-strip anim-rise" aria-label="Ringkasan statistik" style={{ "--d": "100ms" } as React.CSSProperties}>
        <div className="stat-item stat-primary">
          <span className="stat-label">Investigasi aktif</span>
          <strong className="stat-value"><AnimatedNumber value={summary.active} /></strong>
          <span className="stat-caption">{summary.drafts} draft · {summary.validated} tervalidasi</span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Hewan sakit</span>
          <strong className="stat-value"><AnimatedNumber value={summary.affected} /></strong>
        </div>
        <div className="stat-item">
          <span className="stat-label">Menunggu validasi</span>
          <strong className="stat-value"><AnimatedNumber value={summary.drafts} /></strong>
        </div>
        <div className="stat-item">
          <span className="stat-label">Estimasi R₀</span>
          <strong className="stat-value">
            {summary.highestR0 === null ? "—" : <AnimatedNumber value={summary.highestR0} format={(n) => n.toFixed(1)} />}
          </strong>
          <span className={`stat-caption tone-text-${highest.tone}`}>{highest.label}</span>
        </div>
      </section>

      <div className="dashboard-grid">
        <section className="panel anim-rise" style={{ "--d": "180ms" } as React.CSSProperties}>
          <div className="panel-header">
            <div>
              <h2 className="panel-title"><span className="live-dot live-dot-soft" aria-hidden="true" />Tren kasus baru</h2>
              <p className="panel-subtitle">Harian · berdasarkan tanggal sakit · {trendRange}</p>
            </div>
            <span className="step-indicator">{trendTotal} kasus</span>
          </div>
          <div className="chart-wrap">
            {loading && investigations.length === 0 ? (
              <div className="chart-empty"><span className="skeleton-line skeleton-chart" /></div>
            ) : trend.length === 0 ? (
              <div className="chart-empty">Belum ada tanggal sakit. Isi tanggal sakit di line listing atau tanggal hewan pertama sakit.</div>
            ) : (
              <TrendLineChart data={trend} />
            )}
          </div>
          <p className="chart-note">
            Sumbu tanggal mengikuti tanggal sakit, bukan tanggal input formulir atau tanggal laporan diterima. Dihitung dari tanggal sakit di line listing; bila line listing investigasi belum berisi tanggal, dipakai jumlah hewan sakit pada tanggal hewan pertama sakit.
          </p>
        </section>

        <section className="panel population-panel anim-rise" style={{ "--d": "260ms" } as React.CSSProperties}>
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Komposisi populasi</h2>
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
                <strong className="pop-value"><AnimatedNumber value={item.value} /></strong>
                <span className="pop-pct">{populationTotal ? Math.round((item.value / populationTotal) * 100) : 0}%</span>
              </div>
            ))}
          </div>
          <div className="r0-banner">
            <div>
              <span>R₀ tertinggi</span><br />
              <strong>{summary.highestR0 === null ? "Belum ada" : <AnimatedNumber value={summary.highestR0} format={(n) => n.toFixed(2)} />}</strong>
            </div>
            <span className={`r0-badge tone-${highest.tone}`}>{highest.label}</span>
          </div>
        </section>
      </div>

      <div className="anim-rise" style={{ "--d": "340ms" } as React.CSSProperties}>
        <InvestigationList investigations={investigations} compact />
      </div>
    </>
  );
}
