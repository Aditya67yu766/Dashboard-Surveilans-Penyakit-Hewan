"use client";

import { useMemo } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { EpidemicCurveGranularity, EpidemicCurvePoint } from "@/lib/epidemic-curve";

type ChartPoint = EpidemicCurvePoint & { movingAverage: number | null };

type EpidemicCurveChartProps = {
  points: EpidemicCurvePoint[];
  threshold: number;
  granularity?: EpidemicCurveGranularity;
};

const numberFormat = new Intl.NumberFormat("id-ID");

function addMovingAverage(points: EpidemicCurvePoint[]): ChartPoint[] {
  if (points.length < 3) return points.map((point) => ({ ...point, movingAverage: null }));
  return points.map((point, index) => {
    let sum = 0;
    let count = 0;
    for (let offset = index - 1; offset <= index + 1; offset += 1) {
      const neighbor = points[offset];
      if (!neighbor) continue;
      sum += neighbor.cases;
      count += 1;
    }
    return {
      ...point,
      movingAverage: count > 0 ? Math.round((sum / count) * 10) / 10 : null,
    };
  });
}

type EpidemicTooltipProps = Partial<TooltipContentProps<number, string>> & {
  granularity: EpidemicCurveGranularity;
};

function EpidemicTooltip({ active, payload, granularity }: EpidemicTooltipProps) {
  if (!active || !payload?.length) return null;
  const raw = payload[0]?.payload as ChartPoint | undefined;
  if (!raw) return null;
  const periodLabel = granularity === "week" ? "minggu" : "hari";

  return (
    <div className="sir-tooltip epi-tooltip" role="tooltip">
      <span className="sir-tooltip-eyebrow">Kurva epidemik</span>
      <div className="sir-tooltip-head">
        <strong className="sir-tooltip-day">{numberFormat.format(raw.cases)} kasus</strong>
        <span className="sir-tooltip-date">{raw.fullLabel}</span>
      </div>
      <div className="sir-tooltip-rows">
        <div className="sir-tooltip-row">
          <span className="sir-tooltip-dot" style={{ background: raw.isPeak ? "#f59e0b" : "#6366f1" }} aria-hidden="true" />
          <span className="sir-tooltip-label">Kasus baru</span>
          <strong className="sir-tooltip-value">{numberFormat.format(raw.cases)}</strong>
        </div>
        {typeof raw.movingAverage === "number" && (
          <div className="sir-tooltip-row">
            <span className="sir-tooltip-dot" style={{ background: "#14b8a6" }} aria-hidden="true" />
            <span className="sir-tooltip-label">Rerata 3 {periodLabel}</span>
            <strong className="sir-tooltip-value">{numberFormat.format(raw.movingAverage)}</strong>
          </div>
        )}
      </div>
      {(raw.isPeak || raw.isAboveThreshold) && (
        <div className="epi-tooltip-flags">
          {raw.isPeak && <span className="epi-tooltip-flag epi-tooltip-flag-peak">Puncak</span>}
          {raw.isAboveThreshold && <span className="epi-tooltip-flag epi-tooltip-flag-threshold">≥ 60% puncak</span>}
        </div>
      )}
    </div>
  );
}

export function EpidemicCurveChart({
  points,
  threshold,
  granularity = "day",
}: EpidemicCurveChartProps) {
  const data = useMemo(() => addMovingAverage(points), [points]);
  const labels = useMemo(() => new Map(points.map((point) => [point.key, point.label])), [points]);
  const showTrend = data.length >= 3;
  const periodLabel = granularity === "week" ? "minggu" : "hari";

  if (!data.length) return null;

  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 18, right: 14, bottom: 2, left: -14 }} barCategoryGap={granularity === "day" ? "16%" : "24%"}>
        <defs>
          <linearGradient id="epiBarFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity={0.95} />
            <stop offset="100%" stopColor="#a5b4fc" stopOpacity={0.5} />
          </linearGradient>
          <linearGradient id="epiPeakFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity={1} />
            <stop offset="100%" stopColor="#fcd34d" stopOpacity={0.65} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#eef1f8" strokeDasharray="3 4" vertical={false} />
        <XAxis
          dataKey="key"
          axisLine={false}
          tickLine={false}
          tickMargin={8}
          minTickGap={26}
          interval="preserveStartEnd"
          tick={{ fill: "#8792a5", fontSize: 10 }}
          tickFormatter={(key: string) => labels.get(key) ?? key}
        />
        <YAxis
          allowDecimals={false}
          axisLine={false}
          tickLine={false}
          width={38}
          tick={{ fill: "#8792a5", fontSize: 10 }}
          domain={[0, (dataMax: number) => Math.max(1, Math.ceil(dataMax * 1.2))]}
        />
        <Tooltip
          content={<EpidemicTooltip granularity={granularity} />}
          cursor={{ fill: "#f8faff" }}
          isAnimationActive={false}
          wrapperStyle={{ zIndex: 30, pointerEvents: "none", outline: "none" }}
        />
        {threshold > 0 && (
          <ReferenceLine
            y={threshold}
            stroke="#f59e0b"
            strokeDasharray="5 4"
            strokeWidth={1.2}
            label={{ value: "60% puncak", position: "insideTopRight", fill: "#b45309", fontSize: 9.5 }}
          />
        )}
        <Bar dataKey="cases" name="Kasus baru" radius={[5, 5, 0, 0]} maxBarSize={granularity === "day" ? 36 : 56} isAnimationActive={false}>
          {data.map((point, index) => (
            <Cell
              key={`${point.key}-${index}`}
              fill={point.isPeak ? "url(#epiPeakFill)" : "url(#epiBarFill)"}
              stroke={point.isPeak ? "#d97706" : "transparent"}
              strokeWidth={point.isPeak ? 1 : 0}
            />
          ))}
        </Bar>
        {showTrend && (
          <Line
            type="monotone"
            dataKey="movingAverage"
            name={`Rerata 3 ${periodLabel}`}
            stroke="#14b8a6"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3, fill: "#14b8a6", stroke: "#fff", strokeWidth: 1.5 }}
            isAnimationActive={false}
            connectNulls
          />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  );
}
