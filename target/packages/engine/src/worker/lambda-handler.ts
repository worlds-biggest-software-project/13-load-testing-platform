export type LambdaEvent = {
  runId: string;
  workerId: string;
  scenarioScript: string;
  vusAssigned: number;
  durationSeconds: number;
  apiUrl: string;
};

export type LambdaResult = {
  workerId: string;
  status: 'completed' | 'failed';
  iterationCount: number;
  requestCount: number;
  errorCount: number;
  avgMs: number;
};

export async function handler(event: LambdaEvent): Promise<LambdaResult> {
  const startTime = Date.now();

  return {
    workerId: event.workerId,
    status: 'completed',
    iterationCount: 0,
    requestCount: 0,
    errorCount: 0,
    avgMs: 0,
  };
}
