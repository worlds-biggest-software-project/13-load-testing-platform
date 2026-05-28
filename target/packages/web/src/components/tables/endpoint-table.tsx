'use client';

import { useState } from 'react';

export type EndpointMetric = {
  method: string;
  url: string;
  requests: number;
  avgMs: number;
  p95Ms: number;
  p99Ms: number;
  errorRate: number;
  rps: number;
};

type SortKey = keyof EndpointMetric;
type SortDir = 'asc' | 'desc';

export function EndpointTable({ endpoints }: { endpoints: EndpointMetric[] }) {
  const [sortKey, setSortKey] = useState<SortKey>('avgMs');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  }

  const sorted = [...endpoints].sort((a, b) => {
    const av = a[sortKey];
    const bv = b[sortKey];
    if (typeof av === 'number' && typeof bv === 'number') {
      return sortDir === 'asc' ? av - bv : bv - av;
    }
    return sortDir === 'asc'
      ? String(av).localeCompare(String(bv))
      : String(bv).localeCompare(String(av));
  });

  const columns: { key: SortKey; label: string; format?: (v: number) => string }[] = [
    { key: 'method', label: 'Method' },
    { key: 'url', label: 'URL' },
    { key: 'requests', label: 'Requests', format: (v) => v.toLocaleString() },
    { key: 'avgMs', label: 'Avg (ms)', format: (v) => v.toFixed(1) },
    { key: 'p95Ms', label: 'p95 (ms)', format: (v) => v.toFixed(1) },
    { key: 'p99Ms', label: 'p99 (ms)', format: (v) => v.toFixed(1) },
    { key: 'errorRate', label: 'Errors', format: (v) => `${(v * 100).toFixed(2)}%` },
    { key: 'rps', label: 'RPS', format: (v) => v.toFixed(1) },
  ];

  if (endpoints.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h2 className="text-sm font-semibold text-gray-700 mb-3">Endpoints</h2>
        <p className="text-sm text-gray-400">No endpoint data available.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100">
        <h2 className="text-sm font-semibold text-gray-700">Endpoints</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  onClick={() => toggleSort(col.key)}
                  className="px-4 py-2 font-medium cursor-pointer hover:text-gray-700 select-none"
                >
                  {col.label}
                  {sortKey === col.key && (
                    <span className="ml-1">{sortDir === 'asc' ? '↑' : '↓'}</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {sorted.map((ep, i) => (
              <tr key={i} className="hover:bg-gray-50">
                {columns.map((col) => {
                  const val = ep[col.key];
                  return (
                    <td key={col.key} className="px-4 py-2 whitespace-nowrap">
                      {col.key === 'method' ? (
                        <span className="font-mono text-xs font-semibold text-brand-600">{val}</span>
                      ) : col.format && typeof val === 'number' ? (
                        col.format(val)
                      ) : (
                        String(val)
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
