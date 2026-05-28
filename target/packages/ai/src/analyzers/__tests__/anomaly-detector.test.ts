import { describe, it, expect } from 'vitest';
import { AnomalyDetector, type TimeSeries } from '../anomaly-detector.js';

describe('AnomalyDetector', () => {
  const detector = new AnomalyDetector();

  it('detects bimodal distribution', () => {
    const values = [
      ...Array.from({ length: 50 }, (_, i) => 10 + (i % 3)),
      ...Array.from({ length: 50 }, (_, i) => 500 + (i % 3)),
    ];
    const series: TimeSeries[] = [
      {
        timestamps: values.map((_, i) => i * 1000),
        values,
        metric: 'latency_ms',
      },
    ];

    const anomalies = detector.analyze(series);
    const bimodal = anomalies.find((a) => a.type === 'bimodal_distribution');
    expect(bimodal).toBeDefined();
    expect(bimodal!.metric).toBe('latency_ms');
  });

  it('detects latency spikes via z-score', () => {
    const values = Array.from({ length: 50 }, () => 50 + Math.random() * 10);
    values[25] = 500;
    const series: TimeSeries[] = [
      {
        timestamps: values.map((_, i) => i * 1000),
        values,
        metric: 'latency_ms',
      },
    ];

    const anomalies = detector.analyze(series);
    const spike = anomalies.find((a) => a.type === 'latency_spike');
    expect(spike).toBeDefined();
    expect(spike!.values[0]).toBe(500);
  });

  it('detects step changes', () => {
    const values = [
      ...Array.from({ length: 30 }, (_, i) => 50 + (i % 2)),
      ...Array.from({ length: 30 }, (_, i) => 500 + (i % 2)),
    ];
    const series: TimeSeries[] = [
      {
        timestamps: values.map((_, i) => i * 1000),
        values,
        metric: 'latency_ms',
      },
    ];

    const anomalies = detector.analyze(series);
    const step = anomalies.find((a) => a.type === 'step_change');
    expect(step).toBeDefined();
    expect(step!.severity).toBe('critical');
  });

  it('detects error bursts', () => {
    const values = [
      ...Array.from({ length: 10 }, () => 0),
      ...Array.from({ length: 5 }, () => 0.5),
      ...Array.from({ length: 10 }, () => 0),
    ];
    const timestamps = values.map((_, i) => i * 1000);
    const series: TimeSeries[] = [
      { timestamps, values, metric: 'error_rate' },
    ];

    const anomalies = detector.analyze(series);
    const burst = anomalies.find((a) => a.type === 'error_burst');
    expect(burst).toBeDefined();
    expect(burst!.severity).toBe('critical');
  });

  it('returns empty for clean data', () => {
    const values = Array.from({ length: 50 }, (_, i) => 50 + (i % 2));
    const series: TimeSeries[] = [
      {
        timestamps: values.map((_, i) => i * 1000),
        values,
        metric: 'latency_ms',
      },
    ];

    const anomalies = detector.analyze(series);
    const significant = anomalies.filter((a) =>
      a.type === 'latency_spike' || a.type === 'step_change' || a.type === 'error_burst',
    );
    expect(significant).toHaveLength(0);
  });
});
