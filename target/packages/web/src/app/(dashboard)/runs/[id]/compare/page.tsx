'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { LatencyChart } from '@/components/charts/latency-chart';

type ComparisonRow = {
  endpoint: string;
  currentAvgMs: number;
  baselineAvgMs: number;
  changePercent: number;
  verdict: 'regression' | 'improvement' | 'stable';
};

const verdictStyle: Record<string, string> = {
  regression: 'text-red-700 bg-red-50',
  improvement: 'text-green-700 bg-green-50',
  stable: 'text-gray-700 bg-gray-50',
};

export default function ComparisonPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const baselineId = searchParams.get('baseline') ?? 'auto';
  const rows: ComparisonRow[] = [];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Run Comparison</h1>
        <p className="text-sm text-gray-500 mt-1">
          Current: <span className="font-mono">{params.id?.slice(0, 8)}</span>{' '}
          vs Baseline: <span className="font-mono">{baselineId.slice(0, 8)}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">Current Run</h2>
          <LatencyChart data={[]} />
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">Baseline Run</h2>
          <LatencyChart data={[]} />
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-700">Endpoint Comparison</h2>
        </div>
        {rows.length === 0 ? (
          <div className="p-6 text-sm text-gray-400 text-center">No comparison data available.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-4 py-2 font-medium">Endpoint</th>
                <th className="px-4 py-2 font-medium">Current (ms)</th>
                <th className="px-4 py-2 font-medium">Baseline (ms)</th>
                <th className="px-4 py-2 font-medium">Change</th>
                <th className="px-4 py-2 font-medium">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row, i) => (
                <tr key={i} className="hover:bg-gray-50">
                  <td className="px-4 py-2 font-mono text-xs">{row.endpoint}</td>
                  <td className="px-4 py-2">{row.currentAvgMs.toFixed(1)}</td>
                  <td className="px-4 py-2">{row.baselineAvgMs.toFixed(1)}</td>
                  <td className="px-4 py-2">
                    <span className={row.changePercent > 0 ? 'text-red-600' : 'text-green-600'}>
                      {row.changePercent > 0 ? '+' : ''}{row.changePercent.toFixed(1)}%
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${verdictStyle[row.verdict]}`}>
                      {row.verdict}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
