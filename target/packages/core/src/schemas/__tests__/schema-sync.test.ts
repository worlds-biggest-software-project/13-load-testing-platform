import { describe, it, expect } from 'vitest';
import { z } from 'zod';

import type { Scenario } from '../../types/scenario.js';
import type { TestRun, SummaryMetrics, Stage } from '../../types/test-run.js';
import type { MetricBucket } from '../../types/metrics.js';
import type { Threshold, ThresholdResult } from '../../types/threshold.js';
import type { Organization, User, OrganizationMember } from '../../types/identity.js';

import {
  ScenarioSchema,
  TestRunSchema,
  SummaryMetricsSchema,
  StageSchema,
  MetricBucketSchema,
  ThresholdSchema,
  ThresholdResultSchema,
  OrganizationSchema,
  UserSchema,
  OrganizationMemberSchema,
} from '../index.js';

// ---------- Type compatibility helpers ----------
// These assignments verify at compile time that z.infer produces the same type
// as the hand-written TypeScript type. If a field is added to one but not the
// other, TypeScript will report an error here.

const _scenarioCheck: Scenario = {} as z.infer<typeof ScenarioSchema>;
const _testRunCheck: TestRun = {} as z.infer<typeof TestRunSchema>;
const _summaryMetricsCheck: SummaryMetrics = {} as z.infer<typeof SummaryMetricsSchema>;
const _stageCheck: Stage = {} as z.infer<typeof StageSchema>;
const _metricBucketCheck: MetricBucket = {} as z.infer<typeof MetricBucketSchema>;
const _thresholdCheck: Threshold = {} as z.infer<typeof ThresholdSchema>;
const _thresholdResultCheck: ThresholdResult = {} as z.infer<typeof ThresholdResultSchema>;
const _organizationCheck: Organization = {} as z.infer<typeof OrganizationSchema>;
const _userCheck: User = {} as z.infer<typeof UserSchema>;
const _orgMemberCheck: OrganizationMember = {} as z.infer<typeof OrganizationMemberSchema>;

// Suppress unused-variable warnings
void _scenarioCheck;
void _testRunCheck;
void _summaryMetricsCheck;
void _stageCheck;
void _metricBucketCheck;
void _thresholdCheck;
void _thresholdResultCheck;
void _organizationCheck;
void _userCheck;
void _orgMemberCheck;

// ---------- Test fixtures ----------

const validScenario: Scenario = {
  id: 'sc_001',
  project_id: 'proj_001',
  name: 'Homepage load test',
  script_language: 'typescript',
  script_content: 'export default function() {}',
  script_hash: 'abc123',
  version: 1,
  protocol: 'http',
  protocol_config: { follow_redirects: true },
  created_by: 'user_001',
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

const validTestRun: TestRun = {
  id: 'tr_001',
  project_id: 'proj_001',
  scenario_id: 'sc_001',
  organization_id: 'org_001',
  status: 'completed',
  duration_seconds: 300,
  target_vus: 100,
  execution_mode: 'local',
  parallelism: 1,
  execution_config: {},
  trigger_context: { type: 'manual' },
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

const validMetricBucket: MetricBucket = {
  id: 'mb_001',
  test_run_id: 'tr_001',
  bucket_start: '2025-01-01T00:00:00Z',
  bucket_seconds: 10,
  protocol: 'http',
  request_count: 500,
  error_count: 2,
  created_at: '2025-01-01T00:00:00Z',
};

const validThreshold: Threshold = {
  id: 'th_001',
  scenario_id: 'sc_001',
  metric_name: 'http_req_duration',
  aggregation: 'p95',
  operator: '<',
  value: 500,
  abort_on_fail: false,
  config: {},
  created_at: '2025-01-01T00:00:00Z',
};

const validOrganization: Organization = {
  id: 'org_001',
  name: 'Acme Corp',
  slug: 'acme-corp',
  settings: { theme: 'dark' },
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

// ---------- Tests ----------

describe('ScenarioSchema', () => {
  it('parses a valid scenario', () => {
    const result = ScenarioSchema.parse(validScenario);
    expect(result).toEqual(validScenario);
  });

  it('parses a scenario with optional fields', () => {
    const withOptionals: Scenario = {
      ...validScenario,
      description: 'Stress test for homepage',
      generation_info: {
        source: 'openapi_spec',
        model_id: 'gpt-4',
        prompt_tokens: 1200,
        completion_tokens: 800,
        generated_at: '2025-01-01T00:00:00Z',
      },
    };
    const result = ScenarioSchema.parse(withOptionals);
    expect(result).toEqual(withOptionals);
  });

  it('rejects a scenario missing required field', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { name: _name, ...missing } = validScenario;
    expect(() => ScenarioSchema.parse(missing)).toThrow();
  });

  it('rejects invalid script_language enum value', () => {
    expect(() =>
      ScenarioSchema.parse({ ...validScenario, script_language: 'python' }),
    ).toThrow();
  });
});

describe('TestRunSchema', () => {
  it('parses a valid test run', () => {
    const result = TestRunSchema.parse(validTestRun);
    expect(result).toEqual(validTestRun);
  });

  it('parses a test run with optional summary_metrics', () => {
    const withMetrics: TestRun = {
      ...validTestRun,
      summary_metrics: {
        total_requests: 10000,
        total_errors: 5,
        error_rate: 0.0005,
        rps: 33.3,
        avg_ms: 120,
        p50_ms: 100,
        p90_ms: 200,
        p95_ms: 250,
        p99_ms: 400,
        max_ms: 800,
        duration_actual_seconds: 300,
        peak_vus: 100,
      },
    };
    const result = TestRunSchema.parse(withMetrics);
    expect(result).toEqual(withMetrics);
  });

  it('rejects a test run missing required field', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { status: _status, ...missing } = validTestRun;
    expect(() => TestRunSchema.parse(missing)).toThrow();
  });

  it('rejects invalid status enum value', () => {
    expect(() =>
      TestRunSchema.parse({ ...validTestRun, status: 'exploded' }),
    ).toThrow();
  });
});

describe('StageSchema', () => {
  it('parses a valid stage', () => {
    const stage: Stage = { duration: 60, target: 50 };
    expect(StageSchema.parse(stage)).toEqual(stage);
  });

  it('rejects a stage missing target', () => {
    expect(() => StageSchema.parse({ duration: 60 })).toThrow();
  });
});

describe('MetricBucketSchema', () => {
  it('parses a valid metric bucket', () => {
    const result = MetricBucketSchema.parse(validMetricBucket);
    expect(result).toEqual(validMetricBucket);
  });

  it('parses with optional latency fields', () => {
    const withLatency: MetricBucket = {
      ...validMetricBucket,
      method: 'GET',
      url_pattern: '/api/users',
      status_code: 200,
      avg_ms: 45,
      p50_ms: 40,
      p90_ms: 80,
      p95_ms: 100,
      p99_ms: 200,
      min_ms: 5,
      max_ms: 350,
      active_vus: 50,
    };
    const result = MetricBucketSchema.parse(withLatency);
    expect(result).toEqual(withLatency);
  });

  it('rejects a metric bucket missing required field', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { request_count: _request_count, ...missing } = validMetricBucket;
    expect(() => MetricBucketSchema.parse(missing)).toThrow();
  });
});

describe('ThresholdSchema', () => {
  it('parses a valid threshold', () => {
    const result = ThresholdSchema.parse(validThreshold);
    expect(result).toEqual(validThreshold);
  });

  it('rejects a threshold missing required field', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { metric_name: _metric_name, ...missing } = validThreshold;
    expect(() => ThresholdSchema.parse(missing)).toThrow();
  });

  it('rejects invalid aggregation enum value', () => {
    expect(() =>
      ThresholdSchema.parse({ ...validThreshold, aggregation: 'median' }),
    ).toThrow();
  });

  it('rejects invalid operator enum value', () => {
    expect(() =>
      ThresholdSchema.parse({ ...validThreshold, operator: '!=' }),
    ).toThrow();
  });
});

describe('ThresholdResultSchema', () => {
  it('parses a valid threshold result', () => {
    const valid: z.infer<typeof ThresholdResultSchema> = {
      id: 'thr_001',
      test_run_id: 'tr_001',
      threshold_id: 'th_001',
      passed: true,
      actual_value: 245,
      evaluated_at: '2025-01-01T00:05:00Z',
    };
    expect(ThresholdResultSchema.parse(valid)).toEqual(valid);
  });

  it('rejects missing passed field', () => {
    expect(() =>
      ThresholdResultSchema.parse({
        id: 'thr_001',
        test_run_id: 'tr_001',
        threshold_id: 'th_001',
        actual_value: 245,
        evaluated_at: '2025-01-01T00:05:00Z',
      }),
    ).toThrow();
  });
});

describe('OrganizationSchema', () => {
  it('parses a valid organization', () => {
    const result = OrganizationSchema.parse(validOrganization);
    expect(result).toEqual(validOrganization);
  });

  it('rejects an organization missing required field', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { slug: _slug, ...missing } = validOrganization;
    expect(() => OrganizationSchema.parse(missing)).toThrow();
  });

  it('rejects non-object input', () => {
    expect(() => OrganizationSchema.parse('not an object')).toThrow();
    expect(() => OrganizationSchema.parse(42)).toThrow();
    expect(() => OrganizationSchema.parse(null)).toThrow();
  });
});

describe('UserSchema', () => {
  it('parses a valid user', () => {
    const valid: z.infer<typeof UserSchema> = {
      id: 'usr_001',
      email: 'alice@example.com',
      display_name: 'Alice',
      auth_config: { provider: 'github' },
      preferences: { locale: 'en' },
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
    };
    expect(UserSchema.parse(valid)).toEqual(valid);
  });

  it('parses a user with optional password_hash', () => {
    const valid: z.infer<typeof UserSchema> = {
      id: 'usr_001',
      email: 'alice@example.com',
      display_name: 'Alice',
      password_hash: 'hashed_pw',
      auth_config: {},
      preferences: {},
      created_at: '2025-01-01T00:00:00Z',
      updated_at: '2025-01-01T00:00:00Z',
    };
    expect(UserSchema.parse(valid)).toEqual(valid);
  });
});

describe('OrganizationMemberSchema', () => {
  it('parses a valid organization member', () => {
    const valid: z.infer<typeof OrganizationMemberSchema> = {
      id: 'om_001',
      organization_id: 'org_001',
      user_id: 'usr_001',
      role: 'admin',
      permissions: ['read', 'write', 'delete'],
      joined_at: '2025-01-01T00:00:00Z',
    };
    expect(OrganizationMemberSchema.parse(valid)).toEqual(valid);
  });

  it('rejects invalid role enum value', () => {
    expect(() =>
      OrganizationMemberSchema.parse({
        id: 'om_001',
        organization_id: 'org_001',
        user_id: 'usr_001',
        role: 'superadmin',
        permissions: [],
        joined_at: '2025-01-01T00:00:00Z',
      }),
    ).toThrow();
  });
});
