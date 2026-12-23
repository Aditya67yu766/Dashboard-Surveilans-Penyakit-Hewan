"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SirTooltip } from "@/components/sir-tooltip";

export type SirChartPoint = { day: number; susceptible: number; infected: number; removed: number };

type SirLineChartProps = {
  data: SirChartPoint[];
  anchor: string | null;
  peakDay?: number;
  peakAtBoundary?: boolean;
  showLegend?: boolean;
  showGrid?: boolean;
  showYAxis?: boolean;
  removedLabel?: string;
  margin?: { top: number; right: number; bottom: number; left: number };
  tickColor?: string;
  tickSize?: number;
  gridColor?: string;
  colors?: { susceptible: string; infected: string; removed: string };
  strokeWidths?: { susceptible: number; infected: number; removed: number };
};

export function SirLineChart({
  data,
  anchor,
  peakDay = 0,
  peakAtBoundary = false,
  showLegend = false,
  showGrid = false,
  showYAxis = true,
  removedLabel = "Pulih / keluar",
  margin = { top: 12, right: 18, bottom: 4, left: -18 },
  tickColor = "#94a3b8",
  tickSize = 10.5,
  gridColor = "#e8ede8",
  colors = { susceptible: "#a5b4fc", infected: "#f59e0b", removed: "#14b8a6" },
  strokeWidths = { susceptible: 2.2, infected: 2.6, removed: 2.2 },
}: SirLineChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={margin}>
        {showGrid && <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />}
        <XAxis
          dataKey="day"
          tick={{ fill: tickColor, fontSize: tickSize }}
          axisLine={false}
          tickLine={false}
          tickMargin={8}
          tickFormatter={(day) => `H${day}`}
          stroke="transparent"
        />
        {showYAxis && (
          <YAxis
            allowDecimals={false}
            tick={{ fill: tickColor, fontSize: tickSize }}
            axisLine={false}
            tickLine={false}
            width={38}
            stroke="transparent"
          />
        )}
        <Tooltip
          content={<SirTooltip anchor={anchor} />}
          cursor={{ stroke: "#c7d2fe", strokeWidth: 1, strokeDasharray: "3 4" }}
          isAnimationActive={false}
          wrapperStyle={{ zIndex: 30, pointerEvents: "none", outline: "none" }}
        />
        {showLegend && (
          <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 10.5, paddingTop: 4, color: "#64748b" }} />
        )}
        {peakDay > 0 && (
          <ReferenceLine
            x={peakDay}
            stroke="#f59e0b"
            strokeDasharray="4 4"
            strokeWidth={1.2}
            label={{ value: peakAtBoundary ? "Tertinggi" : "Puncak", position: "insideTopRight", fill: "#b45309", fontSize: 10 }}
          />
        )}
        <Line type="monotone" dataKey="susceptible" name="Rentan" stroke={colors.susceptible} strokeWidth={strokeWidths.susceptible} dot={false} isAnimationActive={false} strokeLinecap="round" />
        <Line type="monotone" dataKey="infected" name="Terinfeksi" stroke={colors.infected} strokeWidth={strokeWidths.infected} dot={false} isAnimationActive={false} strokeLinecap="round" />
        <Line type="monotone" dataKey="removed" name={removedLabel} stroke={colors.removed} strokeWidth={strokeWidths.removed} dot={false} isAnimationActive={false} strokeLinecap="round" />
      </LineChart>
    </ResponsiveContainer>
  );
}
