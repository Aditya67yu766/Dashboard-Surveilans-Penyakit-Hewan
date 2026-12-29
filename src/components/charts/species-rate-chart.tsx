"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type SpeciesRatePoint = { species: string; morbidity: number; cfr: number };

export function SpeciesRateChart({ data }: { data: SpeciesRatePoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }} barGap={4}>
        <CartesianGrid stroke="#eef1f8" strokeDasharray="3 4" vertical={false} />
        <XAxis dataKey="species" axisLine={false} tickLine={false} tick={{ fill: "#8792a5", fontSize: 10 }} />
        <YAxis axisLine={false} tickLine={false} tick={{ fill: "#8792a5", fontSize: 10 }} tickFormatter={(value) => `${value}%`} />
        <Tooltip cursor={{ fill: "#f8faff" }} />
        <Legend iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 10.5 }} />
        <Bar dataKey="morbidity" name="Morbiditas" fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={36} unit="%" />
        <Bar dataKey="cfr" name="CFR" fill="#ef4444" radius={[6, 6, 0, 0]} maxBarSize={36} unit="%" />
      </BarChart>
    </ResponsiveContainer>
  );
}
