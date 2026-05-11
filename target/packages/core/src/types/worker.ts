export type WorkerStatus = 'pending' | 'provisioning' | 'ready' | 'running' | 'completed' | 'failed';

export type ResourceUsage = {
  cpu_millicores?: number;
  memory_mb?: number;
  network_rx_bytes?: number;
  network_tx_bytes?: number;
};

export type Worker = {
  id: string;
  test_run_id: string;
  worker_index: number;
  status: WorkerStatus;
  vus_assigned: number;
  runtime_config: Record<string, unknown>;
  resource_usage?: ResourceUsage;
  started_at?: string;
  completed_at?: string;
  error_message?: string;
  created_at: string;
  updated_at: string;
};
