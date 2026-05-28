export type ProjectCost = {
  projectId: string;
  projectName: string;
  runs: number;
  computeCostUsd: number;
  aiCostUsd: number;
  totalCostUsd: number;
};

export function OrgCostTable({ projects }: { projects: ProjectCost[] }) {
  if (projects.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-6 text-center text-sm text-gray-400">
        No project cost data available.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-100">
        <h2 className="text-sm font-semibold text-gray-700">Cost by Project</h2>
      </div>
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-500 text-left">
          <tr>
            <th className="px-4 py-2 font-medium">Project</th>
            <th className="px-4 py-2 font-medium">Runs</th>
            <th className="px-4 py-2 font-medium">Compute</th>
            <th className="px-4 py-2 font-medium">AI</th>
            <th className="px-4 py-2 font-medium">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {projects.map((p) => (
            <tr key={p.projectId} className="hover:bg-gray-50">
              <td className="px-4 py-2 font-medium text-gray-900">{p.projectName}</td>
              <td className="px-4 py-2 text-gray-500">{p.runs}</td>
              <td className="px-4 py-2 font-mono">${p.computeCostUsd.toFixed(4)}</td>
              <td className="px-4 py-2 font-mono">${p.aiCostUsd.toFixed(4)}</td>
              <td className="px-4 py-2 font-mono font-semibold">${p.totalCostUsd.toFixed(4)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
