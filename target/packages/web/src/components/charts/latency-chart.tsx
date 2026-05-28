'use client';

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';

export type LatencyDataPoint = {
  timestamp: number;
  avg: number;
  p50: number;
  p95: number;
  p99: number;
};

export function LatencyChart({ data }: { data: LatencyDataPoint[] }) {
  if (data.length === 0) {
    return <div className="h-64 flex items-center justify-center text-sm text-gray-400">No data available</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={256}>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
        <XAxis
          dataKey="timestamp"
          tickFormatter={(t: number) => new Date(t).toLocaleTimeString()}
          tick={{ fontSize: 11 }}
        />
        <YAxis tick={{ fontSize: 11 }} unit="ms" />
        <Tooltip
          labelFormatter={(t: number) => new Date(t).toLocaleTimeString()}
          formatter={(v: number) => [`${v.toFixed(1)}ms`]}
        />
        <Legend verticalAlign="top" height={28} />
        <Area type="monotone" dataKey="p99" stroke="#ef4444" fill="#fef2f2" strokeWidth={1.5} name="p99" />
        <Area type="monotone" dataKey="p95" stroke="#f59e0b" fill="#fffbeb" strokeWidth={1.5} name="p95" />
        <Area type="monotone" dataKey="avg" stroke="#3b82f6" fill="#eff6ff" strokeWidth={2} name="avg" />
      </AreaChart>
    </ResponsiveContainer>
  );
}
