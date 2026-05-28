export type AnomalyType =
  | 'bimodal_distribution'
  | 'latency_spike'
  | 'step_change'
  | 'error_burst'
  | 'throughput_drop';

export type Anomaly = {
  type: AnomalyType;
  startTime: number;
  endTime?: number;
  metric: string;
  severity: 'critical' | 'warning' | 'info';
  description: string;
  values: number[];
};

export type TimeSeries = {
  timestamps: number[];
  values: number[];
  metric: string;
};

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function stddev(values: number[]): number {
  const m = mean(values);
  const variance = values.reduce((sum, v) => sum + (v - m) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function zScores(values: number[]): number[] {
  const m = mean(values);
  const s = stddev(values);
  if (s === 0) return values.map(() => 0);
  return values.map((v) => (v - m) / s);
}

function detectBimodal(values: number[]): boolean {
  if (values.length < 10) return false;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const lower = sorted.slice(0, mid);
  const upper = sorted.slice(mid);
  const lowerMean = mean(lower);
  const upperMean = mean(upper);
  const overallStd = stddev(values);
  if (overallStd === 0) return false;
  return (upperMean - lowerMean) / overallStd > 1.5;
}

function detectSpikes(values: number[], threshold = 3): number[] {
  const scores = zScores(values);
  return scores.reduce<number[]>((acc, z, i) => {
    if (Math.abs(z) > threshold) acc.push(i);
    return acc;
  }, []);
}

function detectStepChange(values: number[], windowSize = 5): number | null {
  if (values.length < windowSize * 2) return null;
  let maxDiff = 0;
  let changePoint = -1;

  for (let i = windowSize; i <= values.length - windowSize; i++) {
    const before = mean(values.slice(i - windowSize, i));
    const after = mean(values.slice(i, i + windowSize));
    const diff = Math.abs(after - before);
    if (diff > maxDiff) {
      maxDiff = diff;
      changePoint = i;
    }
  }

  const overallStd = stddev(values);
  if (overallStd === 0 || maxDiff / overallStd < 1.5) return null;
  return changePoint;
}

function detectErrorBursts(
  errorRates: number[],
  timestamps: number[],
  burstThreshold = 0.1,
): { start: number; end: number }[] {
  const bursts: { start: number; end: number }[] = [];
  let burstStart = -1;

  for (let i = 0; i < errorRates.length; i++) {
    if (errorRates[i] > burstThreshold) {
      if (burstStart === -1) burstStart = i;
    } else if (burstStart !== -1) {
      bursts.push({ start: timestamps[burstStart], end: timestamps[i - 1] });
      burstStart = -1;
    }
  }

  if (burstStart !== -1) {
    bursts.push({
      start: timestamps[burstStart],
      end: timestamps[timestamps.length - 1],
    });
  }

  return bursts;
}

export class AnomalyDetector {
  analyze(series: TimeSeries[]): Anomaly[] {
    const anomalies: Anomaly[] = [];

    for (const ts of series) {
      if (ts.values.length < 3) continue;

      if (detectBimodal(ts.values)) {
        anomalies.push({
          type: 'bimodal_distribution',
          startTime: ts.timestamps[0],
          endTime: ts.timestamps[ts.timestamps.length - 1],
          metric: ts.metric,
          severity: 'warning',
          description: `Bimodal distribution detected in ${ts.metric}`,
          values: ts.values,
        });
      }

      const spikeIndices = detectSpikes(ts.values);
      for (const idx of spikeIndices) {
        anomalies.push({
          type: 'latency_spike',
          startTime: ts.timestamps[idx],
          metric: ts.metric,
          severity: 'warning',
          description: `Spike detected in ${ts.metric} at index ${idx} (value: ${ts.values[idx].toFixed(1)})`,
          values: [ts.values[idx]],
        });
      }

      const stepPoint = detectStepChange(ts.values);
      if (stepPoint !== null) {
        anomalies.push({
          type: 'step_change',
          startTime: ts.timestamps[stepPoint],
          metric: ts.metric,
          severity: 'critical',
          description: `Step change detected in ${ts.metric} at index ${stepPoint}`,
          values: ts.values.slice(
            Math.max(0, stepPoint - 3),
            Math.min(ts.values.length, stepPoint + 3),
          ),
        });
      }

      if (ts.metric.includes('error')) {
        const bursts = detectErrorBursts(ts.values, ts.timestamps);
        for (const burst of bursts) {
          anomalies.push({
            type: 'error_burst',
            startTime: burst.start,
            endTime: burst.end,
            metric: ts.metric,
            severity: 'critical',
            description: `Error burst detected in ${ts.metric}`,
            values: [],
          });
        }
      }
    }

    return anomalies;
  }
}
