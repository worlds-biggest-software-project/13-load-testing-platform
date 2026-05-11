export type AnalysisType = 'summary' | 'bottleneck' | 'regression' | 'capacity_plan';

export type Severity = 'critical' | 'warning' | 'info';

export type FindingType = 'bottleneck' | 'anomaly' | 'regression' | 'optimization' | 'capacity';

export type AIFinding = {
  type: FindingType;
  severity: Severity;
  title: string;
  description: string;
  metric?: string;
  evidence?: Record<string, unknown>;
  recommendation?: string;
};

export type AIAnalysis = {
  id: string;
  test_run_id: string;
  analysis_type: AnalysisType;
  model_id: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  output: {
    summary: string;
    findings: AIFinding[];
    capacity_estimate?: Record<string, unknown>;
  };
  created_at: string;
};
