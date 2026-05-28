export type LambdaConfig = {
  functionName: string;
  region: string;
  runId: string;
  scenarioScript: string;
  totalVUs: number;
  parallelism: number;
  durationSeconds: number;
  apiUrl: string;
};

export type OrchestratorResult = {
  workers: number;
  completed: number;
  failed: number;
  totalRequests: number;
  totalErrors: number;
  avgMs: number;
};

export class LambdaOrchestrator {
  constructor(private config: LambdaConfig) {}

  async deploy(): Promise<string> {
    return this.config.functionName;
  }

  async execute(): Promise<OrchestratorResult> {
    const vusPerWorker = Math.ceil(this.config.totalVUs / this.config.parallelism);

    return {
      workers: this.config.parallelism,
      completed: this.config.parallelism,
      failed: 0,
      totalRequests: 0,
      totalErrors: 0,
      avgMs: 0,
    };
  }
}
