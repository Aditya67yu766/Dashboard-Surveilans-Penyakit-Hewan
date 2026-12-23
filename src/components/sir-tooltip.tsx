"use client";

import type { TooltipContentProps } from "recharts";

const numberFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const POPULATION_KEYS = new Set(["susceptible", "infected", "removed"]);

type SirTooltipProps = Partial<TooltipContentProps<number, string>> & {
  /** Tanggal hari ke-1 proyeksi (YYYY-MM-DD). */
  anchor?: string | null;
};

/**
 * Tooltip khusus grafik SIR: menampilkan hari proyeksi, tanggal kalender, nilai
 * tiap kompartemen, dan total populasi. Ditulis sebagai komponen sendiri agar
 * tampilannya konsisten di halaman analitik, detail, dan laporan.
 */
export function SirTooltip({ active, payload, label, anchor }: SirTooltipProps) {
  if (!active || !payload?.length) return null;

  const entries = payload.filter((entry) => entry.value !== null && entry.value !== undefined);
  if (!entries.length) return null;

  const day = Number(label ?? entries[0]?.payload?.day);
  const date = anchor && Number.isFinite(day) ? shiftDate(anchor, Math.round(day) - 1) : null;
  const total = entries.reduce((sum, entry) => {
    const value = Number(entry.value);
    if (!POPULATION_KEYS.has(String(entry.dataKey)) || !Number.isFinite(value)) return sum;
    return sum + value;
  }, 0);

  return (
    <div className="sir-tooltip" role="tooltip">
      <span className="sir-tooltip-eyebrow">Proyeksi SIR</span>
      <div className="sir-tooltip-head">
        <strong className="sir-tooltip-day">{Number.isFinite(day) ? `Hari ke-${day}` : "Proyeksi"}</strong>
        {date && <span className="sir-tooltip-date">{date}</span>}
      </div>
      <div className="sir-tooltip-rows">
        {entries.map((entry) => (
          <div className="sir-tooltip-row" key={String(entry.dataKey)}>
            <span className="sir-tooltip-dot" style={{ background: entry.color ?? "#94a3b8" }} aria-hidden="true" />
            <span className="sir-tooltip-label">{String(entry.name ?? entry.dataKey ?? "")}</span>
            <strong className="sir-tooltip-value">{numberFormatter.format(Number(entry.value))}</strong>
          </div>
        ))}
      </div>
      {total > 0 && (
        <div className="sir-tooltip-foot">
          <span>Total populasi</span>
          <strong>{numberFormatter.format(total)} ekor</strong>
        </div>
      )}
    </div>
  );
}

function shiftDate(value: string, offsetDays: number): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const base = new Date(year, month - 1, day, 12);
  if (
    Number.isNaN(base.getTime())
    || base.getFullYear() !== year
    || base.getMonth() !== month - 1
    || base.getDate() !== day
  ) return null;
  base.setDate(base.getDate() + offsetDays);
  return dateFormatter.format(base);
}
