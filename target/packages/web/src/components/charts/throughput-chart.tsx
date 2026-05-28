'use client';

import {
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';

export type ThroughputDataPoint = {
  timestamp: number;
  rps: number;
  errorRate: number;
};

export function ThroughputChart({ data }: { data: ThroughputDataPoint[] }) {
  if (data.length === 0) {
    return <div className="h-64 flex items-center justify-center text-sm text-gray-400">No data available</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={256}>
      <ComposedChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
        <XAxis
          dataKey="timestamp"
          tickFormatter={(t: number) => new Date(t).toLocaleTimeString()}
          tick={{ fontSize: 11 }}
        />
        <YAxis yAxisId="rps" tick={{ fontSize: 11 }} />
        <YAxis yAxisId="error" orientation="right" tick={{ fontSize: 11 }} unit="%" />
        <Tooltip
          labelFormatter={(t: number) => new Date(t).toLocaleTimeString()}
        />
        <Legend verticalAlign="top" height={28} />
        <Bar yAxisId="rps" dataKey="rps" fill="#3b82f6" opacity={0.6} name="RPS" />
        <Line yAxisId="error" type="monotone" dataKey="errorRate" stroke="#ef4444" strokeWidth={2} dot={false} name="Error %" />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
