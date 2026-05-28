'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

type RunStatus = 'passed' | 'failed' | 'running' | 'cancelled' | 'queued';

const statusColors: Record<RunStatus, string> = {
  passed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  running: 'bg-blue-100 text-blue-800',
  cancelled: 'bg-gray-100 text-gray-800',
  queued: 'bg-yellow-100 text-yellow-800',
};

type Run = {
  id: string;
  name: string;
  status: RunStatus;
  startedAt: string;
  duration: string;
  passCount: number;
  failCount: number;
};

const runs: Run[] = [
  { id: 'run-101', name: 'Peak Traffic v3', status: 'passed', startedAt: '2026-05-12 09:15', duration: '4m 32s', passCount: 1200, failCount: 0 },
  { id: 'run-102', name: 'Spike Test', status: 'failed', startedAt: '2026-05-12 08:40', duration: '6m 11s', passCount: 980, failCount: 47 },
  { id: 'run-103', name: 'Sustained Load', status: 'running', startedAt: '2026-05-12 08:20', duration: '---', passCount: 450, failCount: 2 },
  { id: 'run-104', name: 'Soak Test Overnight', status: 'cancelled', startedAt: '2026-05-11 22:00', duration: '12m 05s', passCount: 3200, failCount: 15 },
  { id: 'run-105', name: 'Baseline Check', status: 'queued', startedAt: '---', duration: '---', passCount: 0, failCount: 0 },
];

const statusOptions = [
  { value: 'all', label: 'All Statuses' },
  { value: 'passed', label: 'Passed' },
  { value: 'failed', label: 'Failed' },
  { value: 'running', label: 'Running' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'queued', label: 'Queued' },
];

export default function RunListPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug ?? '';
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const filteredRuns = runs.filter((run) => {
    if (statusFilter !== 'all' && run.status !== statusFilter) return false;
    return true;
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Test Runs</h1>
          <p className="mt-1 text-sm text-gray-500">
            <Link href={`/projects/${slug}`} className="text-brand-600 hover:underline">
              {slug}
            </Link>
            {' / runs'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-4 mb-6 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-medium text-gray-500">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="mt-1 block w-40 rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500">From</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="mt-1 block rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500">To</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="mt-1 block rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          />
        </div>
      </div>

      {/* Runs Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Started</th>
              <th className="px-4 py-3 font-medium">Duration</th>
              <th className="px-4 py-3 font-medium">Pass / Fail</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filteredRuns.map((run) => (
              <tr key={run.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 text-gray-900">{run.name}</td>
                <td className="px-4 py-3">
                  <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[run.status]}`}>
                    {run.status.charAt(0).toUpperCase() + run.status.slice(1)}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-500">{run.startedAt}</td>
                <td className="px-4 py-3 text-gray-500">{run.duration}</td>
                <td className="px-4 py-3 text-gray-500">
                  <span className="text-green-600">{run.passCount}</span>
                  {' / '}
                  <span className={run.failCount > 0 ? 'text-red-600' : 'text-gray-400'}>{run.failCount}</span>
                </td>
                <td className="px-4 py-3">
                  <Link href={`/runs/${run.id}`} className="text-brand-600 hover:underline">
                    View
                  </Link>
                </td>
              </tr>
            ))}
            {filteredRuns.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                  No runs match the selected filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between mt-4">
        <p className="text-sm text-gray-500">
          Showing {filteredRuns.length} of {runs.length} runs
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage <= 1}
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Previous
          </button>
          <span className="flex items-center px-3 text-sm text-gray-700">Page {currentPage}</span>
          <button
            onClick={() => setCurrentPage((p) => p + 1)}
            className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
