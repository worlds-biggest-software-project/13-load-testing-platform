export type TraceContext = {
  trace_id: string;
  span_id: string;
  parent_span_id?: string;
  attributes: Record<string, unknown>;
  bottleneck?: {
    service: string;
    operation: string;
    duration_ms: number;
  };
};

export type TraceSample = {
  id: string;
  test_run_id: string;
  method: string;
  url: string;
  response_time_ms: number;
  sampled_at: string;
  trace_context: TraceContext;
  created_at: string;
};
