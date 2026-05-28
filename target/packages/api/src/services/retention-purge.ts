export type RetentionConfig = {
  metricRetentionDays: number;
  traceRetentionDays: number;
  runRetentionDays: number;
};

const DEFAULT_CONFIG: RetentionConfig = {
  metricRetentionDays: 90,
  traceRetentionDays: 90,
  runRetentionDays: 365,
};

export class RetentionPurgeJob {
  private config: RetentionConfig;

  constructor(config?: Partial<RetentionConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  getExpiredPartitions(tableName: string, currentDate: Date = new Date()): string[] {
    const cutoff = new Date(currentDate);
    cutoff.setDate(cutoff.getDate() - this.config.metricRetentionDays);

    return [
      `DROP TABLE IF EXISTS ${tableName}_${this.formatPartitionDate(cutoff)};`,
    ];
  }

  getExpiredRunsQuery(currentDate: Date = new Date()): string {
    const cutoff = new Date(currentDate);
    cutoff.setDate(cutoff.getDate() - this.config.runRetentionDays);
    return `DELETE FROM test_runs WHERE created_at < '${cutoff.toISOString()}'`;
  }

  private formatPartitionDate(date: Date): string {
    return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}`;
  }
}
