'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

const scenarios = [
  { id: 'scn-001', name: 'Peak Traffic Simulation', type: 'Load', vus: 500, duration: '5m', lastRun: '2026-05-12 09:15' },
  { id: 'scn-002', name: 'Spike Test', type: 'Spike', vus: 2000, duration: '3m', lastRun: '2026-05-11 14:30' },
  { id: 'scn-003', name: 'Soak Test', type: 'Soak', vus: 100, duration: '30m', lastRun: '2026-05-11 22:00' },
  { id: 'scn-004', name: 'Baseline Check', type: 'Load', vus: 50, duration: '2m', lastRun: '2026-05-10 10:00' },
];

type Tab = 'Scenarios' | 'Test Runs' | 'Settings';
const tabs: Tab[] = ['Scenarios', 'Test Runs', 'Settings'];

export default function ProjectDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug ?? '';
  const projectName = slug.replace(/-/g, ' ');
  const [activeTab, setActiveTab] = useState<Tab>('Scenarios');

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 capitalize">{projectName}</h1>
        <p className="mt-1 text-sm text-gray-500">Manage scenarios, view test runs, and configure project settings.</p>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="flex gap-6">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`pb-3 text-sm font-medium border-b-2 transition ${
                activeTab === tab
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {tab}
            </button>
          ))}
        </nav>
      </div>

      {/* Scenarios Tab */}
      {activeTab === 'Scenarios' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-700">Scenarios</h2>
            <Link
              href={`/projects/${slug}/scenarios/new`}
              className="bg-brand-600 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-brand-700 transition"
            >
              New Scenario
            </Link>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Virtual Users</th>
                  <th className="px-4 py-3 font-medium">Duration</th>
                  <th className="px-4 py-3 font-medium">Last Run</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {scenarios.map((scenario) => (
                  <tr key={scenario.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <Link href={`/projects/${slug}/scenarios/${scenario.id}`} className="text-brand-600 hover:underline">
                        {scenario.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                        {scenario.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-900">{scenario.vus}</td>
                    <td className="px-4 py-3 text-gray-500">{scenario.duration}</td>
                    <td className="px-4 py-3 text-gray-500">{scenario.lastRun}</td>
                    <td className="px-4 py-3">
                      <Link href={`/projects/${slug}/scenarios/${scenario.id}`} className="text-brand-600 hover:underline">
                        Edit
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Test Runs Tab */}
      {activeTab === 'Test Runs' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-700">Test Runs</h2>
            <Link
              href={`/projects/${slug}/runs`}
              className="text-sm font-medium text-brand-600 hover:underline"
            >
              View all runs
            </Link>
          </div>
          <p className="text-sm text-gray-500">Navigate to the full runs page for filtering and detailed run history.</p>
        </div>
      )}

      {/* Settings Tab */}
      {activeTab === 'Settings' && (
        <div>
          <h2 className="text-lg font-semibold text-gray-700 mb-4">Settings</h2>
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Project Name</label>
                <input
                  type="text"
                  defaultValue={projectName}
                  className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Base URL</label>
                <input
                  type="text"
                  defaultValue="https://api.example.com"
                  className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Default Timeout (ms)</label>
                <input
                  type="number"
                  defaultValue={30000}
                  className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>
              <button className="bg-brand-600 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-brand-700 transition">
                Save Settings
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
