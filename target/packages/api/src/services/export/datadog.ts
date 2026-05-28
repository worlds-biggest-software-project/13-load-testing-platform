export type DatadogConfig = {
  apiKey: string;
  site?: string;
  tags?: string[];
};

export type DatadogMetric = {
  metric: string;
  type: 'gauge' | 'count' | 'rate';
  points: Array<{ timestamp: number; value: number }>;
  tags?: string[];
};

export class DatadogExporter {
  private site: string;

  constructor(private config: DatadogConfig) {
    this.site = config.site ?? 'datadoghq.com';
  }

  async push(metrics: DatadogMetric[]): Promise<void> {
    const body = {
      series: metrics.map((m) => ({
        metric: m.metric,
        type: m.type === 'gauge' ? 1 : m.type === 'count' ? 3 : 2,
        points: m.points.map((p) => [p.timestamp, p.value]),
        tags: [...(this.config.tags ?? []), ...(m.tags ?? [])],
      })),
    };
    void body;
  }
}
