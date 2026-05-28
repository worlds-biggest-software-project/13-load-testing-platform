'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';

const summaryCards = [
  { label: 'Total Requests', value: '24,580', change: '+12%' },
  { label: 'Avg Latency', value: '142 ms', change: '-8%' },
  { label: 'P95 Latency', value: '387 ms', change: '+3%' },
  { label: 'Error Rate', value: '0.24%', change: '-50%' },
  { label: 'RPS', value: '1,230', change: '+15%' },
];

const thresholdResults = [
  { metric: 'P95 Latency < 500ms', actual: '387ms', passed: true },
  { metric: 'Error Rate < 1%', actual: '0.24%', passed: true },
  { metric: 'Avg Latency < 100ms', actual: '142ms', passed: false },
  { metric: 'RPS > 1000', actual: '1,230', passed: true },
];

export default function RunDetailPage() {
  const params = useParams<{ id: string }>();
  const runId = params.id ?? '';

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Run {runId}</h1>
          <p className="text-sm text-gray-500 mt-1">Peak Traffic Simulation - API Gateway</p>
        </div>
        <Link
          href={`/runs/${runId}/compare`}
          className="bg-brand-600 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-brand-700 transition"
        >
          Compare with Baseline
        </Link>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        {summaryCards.map((card) => (
          <div key={card.label} className="bg-white rounded-lg border border-gray-200 p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-gray-500">{card.label}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{card.value}</p>
            <p className={`text-xs font-medium mt-1 ${card.change.startsWith('-') ? 'text-green-600' : 'text-yellow-600'}`}>
              {card.change} vs baseline
            </p>
          </div>
        ))}
      </div>

      {/* Chart Placeholders */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold text-gray-700 mb-4">Performance Charts</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-64 flex items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-white">
            <p className="text-sm text-gray-400">Latency over time chart</p>
          </div>
          <div className="h-64 flex items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-white">
            <p className="text-sm text-gray-400">Requests per second chart</p>
          </div>
          <div className="h-64 flex items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-white">
            <p className="text-sm text-gray-400">Error rate chart</p>
          </div>
          <div className="h-64 flex items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-white">
            <p className="text-sm text-gray-400">Virtual users chart</p>
          </div>
        </div>
      </section>

      {/* AI Analysis Placeholder */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold text-gray-700 mb-4">AI Analysis</h2>
        <div className="rounded-lg border-2 border-dashed border-gray-300 bg-white p-8">
          <p className="text-center text-sm text-gray-400">
            AI-generated analysis of test run results will appear here.
          </p>
        </div>
      </section>

      {/* Threshold Results */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold text-gray-700 mb-4">Threshold Results</h2>
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Threshold</th>
                <th className="px-4 py-3 font-medium">Actual</th>
                <th className="px-4 py-3 font-medium">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {thresholdResults.map((result) => (
                <tr key={result.metric} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-900">{result.metric}</td>
                  <td className="px-4 py-3 text-gray-500">{result.actual}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${
                        result.passed ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {result.passed ? 'Pass' : 'Fail'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
