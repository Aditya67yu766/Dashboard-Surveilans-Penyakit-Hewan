"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export type CaseBarPoint = { label: string; cases: number };

export function CaseBarChart({ data, variant = "full" }: { data: CaseBarPoint[]; variant?: "mini" | "full" }) {
  if (variant === "mini") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }} barCategoryGap={3}>
          <XAxis dataKey="label" hide />
          <YAxis hide />
          <Tooltip
            cursor={{ fill: "#0f172a08" }}
            contentStyle={{
              border: "1px solid #e1e7f0",
              borderRadius: 10,
              fontSize: 10.5,
              boxShadow: "0 10px 24px #0f172a14",
            }}
          />
          <Bar dataKey="cases" name="Kasus" fill="#f59e0b" radius={[3, 3, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
        <CartesianGrid stroke="#eef1f8" strokeDasharray="3 4" vertical={false} />
        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#8792a5", fontSize: 10 }} />
        <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#8792a5", fontSize: 10 }} />
        <Tooltip cursor={{ fill: "#f8faff" }} />
        <Bar dataKey="cases" name="Hewan" fill="#4f46e5" radius={[6, 6, 0, 0]} maxBarSize={42} />
      </BarChart>
    </ResponsiveContainer>
  );
}
