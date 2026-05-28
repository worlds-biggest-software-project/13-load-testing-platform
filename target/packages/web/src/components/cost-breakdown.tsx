export type CostData = {
  computeCostUsd: number;
  aiCostUsd: number;
  totalCostUsd: number;
  breakdown?: {
    workers: number;
    durationSeconds: number;
    promptTokens: number;
    completionTokens: number;
  };
};

export function CostBreakdown({ cost }: { cost: CostData }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <h3 className="text-sm font-semibold text-gray-700 mb-3">Cost Breakdown</h3>
      <div className="space-y-2">
        <CostRow label="Compute" value={cost.computeCostUsd} />
        <CostRow label="AI Analysis" value={cost.aiCostUsd} />
        <div className="border-t border-gray-100 pt-2 mt-2">
          <CostRow label="Total" value={cost.totalCostUsd} bold />
        </div>
      </div>
      {cost.breakdown && (
        <div className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-400 space-y-1">
          <p>{cost.breakdown.workers} workers x {Math.round(cost.breakdown.durationSeconds / 60)}min</p>
          <p>{cost.breakdown.promptTokens.toLocaleString()} prompt + {cost.breakdown.completionTokens.toLocaleString()} completion tokens</p>
        </div>
      )}
    </div>
  );
}

function CostRow({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className="flex justify-between items-center">
      <span className={`text-sm ${bold ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>{label}</span>
      <span className={`font-mono text-sm ${bold ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
        ${value.toFixed(4)}
      </span>
    </div>
  );
}
