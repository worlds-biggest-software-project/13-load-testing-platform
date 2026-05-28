export type ThresholdResult = {
  metric: string;
  condition: string;
  actual: number;
  passed: boolean;
};

export function ThresholdResults({ thresholds }: { thresholds: ThresholdResult[] }) {
  if (thresholds.length === 0) {
    return <p className="text-sm text-gray-400">No thresholds configured.</p>;
  }

  return (
    <div className="space-y-2">
      {thresholds.map((t, i) => (
        <div
          key={i}
          className={`flex items-center justify-between rounded-md px-3 py-2 text-sm ${
            t.passed ? 'bg-green-50' : 'bg-red-50'
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`inline-block w-2 h-2 rounded-full ${
                t.passed ? 'bg-green-500' : 'bg-red-500'
              }`}
            />
            <span className="font-medium text-gray-700">{t.metric}</span>
            <span className="text-gray-400">{t.condition}</span>
          </div>
          <span className={`font-mono text-xs ${t.passed ? 'text-green-700' : 'text-red-700'}`}>
            {t.actual.toFixed(1)}
          </span>
        </div>
      ))}
    </div>
  );
}
