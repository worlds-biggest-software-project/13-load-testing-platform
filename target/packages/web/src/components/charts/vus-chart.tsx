'use client';

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export type VUsDataPoint = {
  timestamp: number;
  activeVus: number;
  iterationCount: number;
};

export function VUsChart({ data }: { data: VUsDataPoint[] }) {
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
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip labelFormatter={(t: number) => new Date(t).toLocaleTimeString()} />
        <Area type="stepAfter" dataKey="activeVus" stroke="#8b5cf6" fill="#f5f3ff" strokeWidth={2} name="Active VUs" />
      </AreaChart>
    </ResponsiveContainer>
  );
}
