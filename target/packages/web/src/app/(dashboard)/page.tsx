import Link from 'next/link';

type RunStatus = 'passed' | 'failed' | 'running';

const projects = [
  {
    slug: 'api-gateway',
    name: 'API Gateway',
    description: 'Load tests for the main API gateway endpoints',
    lastRunStatus: 'passed' as RunStatus,
    runCount: 42,
  },
  {
    slug: 'checkout-flow',
    name: 'Checkout Flow',
    description: 'End-to-end checkout process stress testing',
    lastRunStatus: 'failed' as RunStatus,
    runCount: 18,
  },
  {
    slug: 'search-service',
    name: 'Search Service',
    description: 'Search indexing and query performance tests',
    lastRunStatus: 'running' as RunStatus,
    runCount: 7,
  },
];

const recentRuns = [
  { id: 'run-001', project: 'API Gateway', scenario: 'Peak Traffic', status: 'passed' as RunStatus, startedAt: '2026-05-12 09:15', duration: '4m 32s' },
  { id: 'run-002', project: 'Checkout Flow', scenario: 'Spike Test', status: 'failed' as RunStatus, startedAt: '2026-05-12 08:40', duration: '6m 11s' },
  { id: 'run-003', project: 'Search Service', scenario: 'Sustained Load', status: 'running' as RunStatus, startedAt: '2026-05-12 08:20', duration: '---' },
  { id: 'run-004', project: 'API Gateway', scenario: 'Soak Test', status: 'passed' as RunStatus, startedAt: '2026-05-11 22:00', duration: '30m 05s' },
  { id: 'run-005', project: 'Checkout Flow', scenario: 'Baseline', status: 'passed' as RunStatus, startedAt: '2026-05-11 18:30', duration: '3m 48s' },
];

const statusColors: Record<RunStatus, string> = {
  passed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  running: 'bg-blue-100 text-blue-800',
};

function StatusBadge({ status }: { status: RunStatus }) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[status]}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export default function DashboardPage() {
  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Dashboard</h1>

      {/* Project Cards */}
      <section className="mb-8">
        <h2 className="text-lg font-semibold text-gray-700 mb-4">Projects</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((project) => (
            <Link
              key={project.slug}
              href={`/projects/${project.slug}`}
              className="block rounded-lg border border-gray-200 bg-white p-5 hover:border-brand-300 hover:shadow-sm transition"
            >
              <div className="flex items-start justify-between">
                <h3 className="font-semibold text-gray-900">{project.name}</h3>
                <StatusBadge status={project.lastRunStatus} />
              </div>
              <p className="mt-1 text-sm text-gray-500 line-clamp-2">{project.description}</p>
              <p className="mt-3 text-xs text-gray-400">{project.runCount} runs</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Recent Runs */}
      <section>
        <h2 className="text-lg font-semibold text-gray-700 mb-4">Recent Runs</h2>
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr>
                <th className="px-4 py-3 font-medium">Run</th>
                <th className="px-4 py-3 font-medium">Project</th>
                <th className="px-4 py-3 font-medium">Scenario</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Started</th>
                <th className="px-4 py-3 font-medium">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {recentRuns.map((run) => (
                <tr key={run.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <Link href={`/runs/${run.id}`} className="text-brand-600 hover:underline font-mono text-xs">
                      {run.id}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-gray-900">{run.project}</td>
                  <td className="px-4 py-3 text-gray-500">{run.scenario}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={run.status} />
                  </td>
                  <td className="px-4 py-3 text-gray-500">{run.startedAt}</td>
                  <td className="px-4 py-3 text-gray-500">{run.duration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
