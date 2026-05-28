import { PrometheusRemoteWrite, type PrometheusConfig, type TimeSeriesSample } from './prometheus-remote-write.js';

export type GrafanaCloudConfig = {
  instanceId: string;
  apiKey: string;
  stackSlug?: string;
};

export class GrafanaCloudExporter {
  private remote: PrometheusRemoteWrite;

  constructor(config: GrafanaCloudConfig) {
    const promConfig: PrometheusConfig = {
      remoteWriteUrl: `https://influx-prod-06-prod-us-central-0.grafana.net/api/v1/push/influx/write`,
      username: config.instanceId,
      password: config.apiKey,
      jobLabel: 'loadtest',
    };
    this.remote = new PrometheusRemoteWrite(promConfig);
  }

  async push(samples: TimeSeriesSample[]): Promise<void> {
    return this.remote.push(samples);
  }
}
