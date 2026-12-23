"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { NewCaseTrendPoint } from "@/lib/investigations";

export function TrendLineChart({ data }: { data: NewCaseTrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 14, bottom: 0, left: -22 }}>
        <CartesianGrid stroke="#edf0f6" strokeDasharray="4 4" vertical={false} />
        <XAxis dataKey="label" minTickGap={10} tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} tickMargin={8} />
        <YAxis allowDecimals={false} tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} width={38} />
        <Tooltip
          contentStyle={{ border: "1px solid #e1e7f0", borderRadius: 12, fontSize: 11.5, boxShadow: "0 12px 28px #0f172a16" }}
          cursor={{ stroke: "#c7d2fe" }}
          formatter={(value) => [`${value} kasus`, "Kasus baru"]}
          labelFormatter={(label, payload) => {
            const point = payload?.[0]?.payload as NewCaseTrendPoint | undefined;
            return `Tanggal sakit: ${point?.full ?? String(label)}`;
          }}
        />
        <Line type="monotone" dataKey="kasus" name="Kasus baru" stroke="#4f46e5" strokeWidth={2.4} dot={{ r: 3, fill: "#4f46e5", strokeWidth: 0 }} activeDot={{ r: 5, strokeWidth: 2, stroke: "#fff" }} animationDuration={1100} animationEasing="ease-out" />
      </LineChart>
    </ResponsiveContainer>
  );
}
