'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';

export type CostTrendPoint = {
  date: string;
  computeCost: number;
  aiCost: number;
};

export function CostTrendChart({ data }: { data: CostTrendPoint[] }) {
  if (data.length === 0) {
    return <div className="h-64 flex items-center justify-center text-sm text-gray-400">No cost data available</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={256}>
      <BarChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
        <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `$${v.toFixed(2)}`} />
        <Tooltip formatter={(v: number) => [`$${v.toFixed(4)}`]} />
        <Legend verticalAlign="top" height={28} />
        <Bar dataKey="computeCost" fill="#3b82f6" name="Compute" stackId="cost" />
        <Bar dataKey="aiCost" fill="#8b5cf6" name="AI" stackId="cost" />
      </BarChart>
    </ResponsiveContainer>
  );
}
