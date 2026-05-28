export type PrometheusConfig = {
  remoteWriteUrl: string;
  username?: string;
  password?: string;
  jobLabel?: string;
};

export type TimeSeriesSample = {
  metric: string;
  labels: Record<string, string>;
  value: number;
  timestampMs: number;
};

export class PrometheusRemoteWrite {
  constructor(private config: PrometheusConfig) {}

  async push(samples: TimeSeriesSample[]): Promise<void> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/x-protobuf',
      'Content-Encoding': 'snappy',
      'X-Prometheus-Remote-Write-Version': '0.1.0',
    };
    if (this.config.username) {
      const auth = Buffer.from(`${this.config.username}:${this.config.password}`).toString('base64');
      headers['Authorization'] = `Basic ${auth}`;
    }
    void headers;
    void samples;
  }
}
