# Load Testing Platform — Phased Development Plan

> Project: 013-load-testing-platform · Created: 2026-05-11
> Purpose: Provide sufficient detail for Claude Code (Opus) to implement each phase end-to-end.

---

## Technology Decisions

| Concern | Choice | Rationale |
|---------|--------|-----------|
| Language (Engine) | TypeScript (Node.js) | JavaScript/TypeScript test scripting is the industry standard (k6, Artillery); single language for engine + user scripts reduces cognitive overhead |
| Language (CLI) | TypeScript (compiled via tsx/esbuild) | Shared types between CLI and engine; npm distribution for easy installation |
| Runtime | Node.js 22+ LTS | Native fetch, test runner, and ESM support; async I/O matches distributed worker communication |
| Database | PostgreSQL 16+ | Hybrid relational + JSONB model (Data Model Suggestion 3); single-technology stack with optional TimescaleDB extension for production scale |
| API Framework | Fastify 5 | Fastest Node.js HTTP framework; native JSON Schema validation; plugin architecture for auth/CORS |
| Frontend | Next.js 15 (App Router) + Tailwind CSS + shadcn/ui | Server components for dashboard streaming; real-time WebSocket integration for live test monitoring |
| Charts/Visualization | Recharts (time-series) + Tremor (dashboard cards) | React-native charting with responsive design; no D3 learning curve |
| AI Integration | Anthropic Claude API (claude-sonnet-4-20250514) | Best code-understanding model for OpenAPI/HAR parsing and result narrative generation; structured output via tool_use |
| Container Runtime | Docker + Kubernetes Operator (kubebuilder) | CRD-based test orchestration per CNCF operator pattern; ephemeral worker pods |
| Serverless | AWS Lambda (optional backend) | Artillery-proven pattern for serverless scale-out; secondary to Kubernetes |
| Tracing | OpenTelemetry SDK (Node.js) | W3C Trace Context propagation; vendor-neutral integration with Jaeger/Tempo/Zipkin |
| Message Queue | Redis Streams | Lightweight pub/sub for worker-to-controller metric streaming; no Kafka dependency for MVP |
| Test Framework | Vitest | Fast ESM-native testing; compatible with TypeScript without transpilation step |
| CI/CD | GitHub Actions | Standard for open-source projects; reusable workflow for dogfooding the platform itself |
| Package Manager | pnpm | Workspace support for monorepo; strict dependency resolution; disk-efficient |
| Linting | ESLint 9 (flat config) + Prettier | Industry standard; shared config across packages |
| ORM | Drizzle ORM | TypeScript-first with SQL-like syntax; supports JSONB columns natively; lightweight |

### Project Structure

```
load-testing-platform/
├── packages/
│   ├── core/                    # Shared types, constants, utilities
│   │   ├── src/
│   │   │   ├── types/           # Domain type definitions
│   │   │   ├── schemas/         # JSON Schema + Zod validation
│   │   │   ├── protocols/       # Protocol abstractions
│   │   │   └── utils/           # Shared utilities (hashing, formatting)
│   │   └── package.json
│   ├── engine/                  # Test execution engine
│   │   ├── src/
│   │   │   ├── runner/          # VU lifecycle, iteration loop
│   │   │   ├── protocols/       # HTTP, gRPC, WebSocket, browser protocol handlers
│   │   │   ├── metrics/         # Metric collection, aggregation, HDR histogram
│   │   │   ├── tracing/         # OpenTelemetry context injection
│   │   │   └── worker/          # Distributed worker process
│   │   └── package.json
│   ├── cli/                     # Command-line interface
│   │   ├── src/
│   │   │   ├── commands/        # scenario-gen, run, analyze, report
│   │   │   └── output/          # Terminal formatters, progress bars
│   │   └── package.json
│   ├── api/                     # REST API server
│   │   ├── src/
│   │   │   ├── routes/          # Fastify route modules
│   │   │   ├── services/        # Business logic layer
│   │   │   ├── middleware/      # Auth, rate limiting, tenant isolation
│   │   │   └── websocket/       # Real-time metric streaming
│   │   └── package.json
│   ├── web/                     # Next.js dashboard
│   │   ├── src/
│   │   │   ├── app/             # App Router pages
│   │   │   ├── components/      # UI components
│   │   │   └── hooks/           # React hooks (useTestRun, useMetrics)
│   │   └── package.json
│   ├── ai/                      # AI scenario generation + result analysis
│   │   ├── src/
│   │   │   ├── generators/      # OpenAPI, HAR, natural-language generators
│   │   │   ├── analyzers/       # Result analysis, bottleneck detection, regression
│   │   │   └── prompts/         # Prompt templates
│   │   └── package.json
│   ├── k8s-operator/            # Kubernetes operator (Go)
│   │   ├── api/v1alpha1/        # CRD type definitions
│   │   ├── controllers/         # Reconciliation loops
│   │   └── config/              # Kustomize manifests
│   └── db/                      # Database migrations + seed data
│       ├── migrations/
│       ├── seeds/
│       └── package.json
├── docker/
│   ├── Dockerfile.engine        # Engine worker image
│   ├── Dockerfile.api           # API server image
│   ├── Dockerfile.web           # Dashboard image
│   └── docker-compose.yml       # Local development stack
├── helm/                        # Helm chart for deployment
│   └── load-testing-platform/
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── vitest.workspace.ts
```

---

## Phase 1: Core Types, Database, and Project Scaffold

### Purpose
Establish the monorepo structure, shared type system, database schema, and build pipeline. Every subsequent phase depends on this foundation. At the end of Phase 1, a developer can clone the repo, run `pnpm install && pnpm db:migrate`, and have a working database with typed queries.

### Tasks

#### 1.1 — Monorepo Scaffold and Build Configuration

**What**: Initialize the pnpm workspace with all packages, TypeScript configuration, linting, and Vitest setup.

**Design**:
```typescript
// pnpm-workspace.yaml
packages:
  - 'packages/*'

// tsconfig.base.json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "paths": {
      "@loadtest/core": ["../core/src"],
      "@loadtest/engine": ["../engine/src"],
      "@loadtest/ai": ["../ai/src"]
    }
  }
}

// vitest.workspace.ts
export default ['packages/*/vitest.config.ts']
```

**Testing**:
- `test-scaffold-build`: `pnpm build` succeeds across all packages with zero errors
- `test-scaffold-lint`: `pnpm lint` passes with zero warnings
- `test-scaffold-typecheck`: `pnpm typecheck` passes across all package boundaries
- `test-scaffold-test-runner`: `pnpm test` discovers and runs a placeholder test in each package

#### 1.2 — Core Domain Types

**What**: Define the complete type system for all domain entities in `@loadtest/core`.

**Design**:
```typescript
// packages/core/src/types/scenario.ts
export type ScriptLanguage = 'javascript' | 'typescript' | 'yaml';
export type Protocol = 'http' | 'grpc' | 'websocket' | 'browser';
export type SourceType = 'openapi_spec' | 'har_file' | 'natural_language' | 'manual';

export interface Scenario {
  id: string;
  projectId: string;
  name: string;
  description: string | null;
  scriptLanguage: ScriptLanguage;
  scriptContent: string;
  scriptHash: string;
  version: number;
  protocol: Protocol;
  protocolConfig: Record<string, unknown>;
  generationInfo: ScenarioGenerationInfo | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ScenarioGenerationInfo {
  sourceType: SourceType;
  modelId: string;
  prompt: string;
  sourceEndpoints: number;
  generatedJourneys: number;
  confidence: number;
}

// packages/core/src/types/test-run.ts
export type TestRunStatus =
  | 'pending'
  | 'initializing'
  | 'running'
  | 'stopping'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ExecutionMode = 'local' | 'kubernetes' | 'lambda';
export type TriggerType = 'manual' | 'ci_cd' | 'scheduled' | 'api';

export interface TestRun {
  id: string;
  projectId: string;
  scenarioId: string;
  environmentId: string | null;
  organizationId: string;
  status: TestRunStatus;
  durationSeconds: number;
  targetVus: number;
  executionMode: ExecutionMode;
  parallelism: number;
  executionConfig: Record<string, unknown>;
  triggeredBy: TriggerType;
  triggeredByUser: string | null;
  triggerContext: Record<string, unknown>;
  startedAt: Date | null;
  completedAt: Date | null;
  pass: boolean | null;
  summaryMetrics: SummaryMetrics | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SummaryMetrics {
  totalRequests: number;
  totalErrors: number;
  errorRate: number;
  rps: number;
  latency: {
    avgMs: number;
    p50Ms: number;
    p90Ms: number;
    p95Ms: number;
    p99Ms: number;
    maxMs: number;
  };
  dataTransfer: {
    sentBytes: number;
    receivedBytes: number;
  };
  durationActualSeconds: number;
  peakVus: number;
}

// packages/core/src/types/metrics.ts
export interface MetricBucket {
  id: string;
  testRunId: string;
  bucketStart: Date;
  bucketSeconds: number;
  method: string | null;
  urlPattern: string | null;
  statusCode: number | null;
  protocol: Protocol;
  requestCount: number;
  errorCount: number;
  avgMs: number | null;
  p50Ms: number | null;
  p90Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  minMs: number | null;
  maxMs: number | null;
  protocolMetrics: Record<string, unknown> | null;
  activeVus: number | null;
  createdAt: Date;
}

// packages/core/src/types/threshold.ts
export type Aggregation = 'p50' | 'p90' | 'p95' | 'p99' | 'avg' | 'max' | 'rate' | 'count';
export type ThresholdOperator = '<' | '<=' | '>' | '>=' | '==';
export type QualityCharacteristic = 'time_behaviour' | 'resource_utilization' | 'capacity';

export interface Threshold {
  id: string;
  scenarioId: string;
  metricName: string;
  aggregation: Aggregation;
  operator: ThresholdOperator;
  value: number;
  abortOnFail: boolean;
  config: {
    metricSelector?: { method?: string; url?: string };
    qualityCharacteristic?: QualityCharacteristic;
    description?: string;
    sloReference?: string;
    gracePeriodSeconds?: number;
    evaluationWindowSeconds?: number;
  };
  createdAt: Date;
}

// packages/core/src/types/worker.ts
export type WorkerStatus = 'pending' | 'provisioning' | 'ready' | 'running' | 'completed' | 'failed';

export interface Worker {
  id: string;
  testRunId: string;
  workerIndex: number;
  status: WorkerStatus;
  vusAssigned: number;
  runtimeConfig: Record<string, unknown>;
  resourceUsage: ResourceUsage | null;
  startedAt: Date | null;
  completedAt: Date | null;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ResourceUsage {
  cpuMillicores: number;
  memoryMb: number;
  networkRxBytes: number;
  networkTxBytes: number;
  lastUpdated: string;
}

// packages/core/src/types/ai-analysis.ts
export type AnalysisType = 'summary' | 'bottleneck' | 'regression' | 'capacity_plan';
export type FindingType = 'bottleneck' | 'regression' | 'anomaly' | 'recommendation';
export type Severity = 'info' | 'warning' | 'critical';

export interface AIAnalysis {
  id: string;
  testRunId: string;
  analysisType: AnalysisType;
  modelId: string;
  promptTokens: number | null;
  completionTokens: number | null;
  output: AIAnalysisOutput;
  createdAt: Date;
}

export interface AIAnalysisOutput {
  summary: string;
  severity: Severity;
  findings: AIFinding[];
  capacityEstimate?: {
    currentSafeVus: number;
    sloBreachProjectedAtVus: number;
    limitingFactor: string;
  };
}

export interface AIFinding {
  type: FindingType;
  severity: Severity;
  title: string;
  description: string;
  affectedEndpoint?: { method: string; url: string };
  recommendation: string;
  confidence: number;
  baselineRunId?: string;
  baselineValue?: number;
  currentValue?: number;
  statisticalSignificance?: number;
}

// packages/core/src/types/trace.ts
export interface TraceSample {
  id: string;
  testRunId: string;
  method: string;
  url: string;
  responseTimeMs: number;
  sampledAt: Date;
  traceContext: {
    traceId: string;
    spanId: string;
    traceFlags: number;
    attributes: Record<string, string | number | boolean>;
    bottleneck?: {
      service: string;
      operation: string;
      durationMs: number;
      rootCause: string;
    };
  };
  createdAt: Date;
}
```

**Testing**:
- `test-types-compile`: All types compile without errors
- `test-types-exports`: All types are correctly re-exported from `@loadtest/core`
- `test-types-zod-sync`: Zod schemas validate against TypeScript types (type-level test)

#### 1.3 — Database Schema and Migrations

**What**: Implement the Hybrid Relational + JSONB schema (Data Model Suggestion 3) using Drizzle ORM with migration files.

**Design**:
```typescript
// packages/db/src/schema/test-runs.ts (Drizzle schema example)
import { pgTable, uuid, varchar, integer, boolean, timestamp, jsonb } from 'drizzle-orm/pg-core';

export const testRuns = pgTable('test_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  scenarioId: uuid('scenario_id').notNull().references(() => scenarios.id),
  environmentId: uuid('environment_id').references(() => environments.id),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  status: varchar('status', { length: 30 }).notNull().default('pending'),
  durationSeconds: integer('duration_seconds').notNull(),
  targetVus: integer('target_vus').notNull(),
  executionMode: varchar('execution_mode', { length: 30 }).notNull().default('local'),
  parallelism: integer('parallelism').default(1),
  executionConfig: jsonb('execution_config').notNull().default({}),
  triggeredBy: varchar('triggered_by', { length: 50 }).notNull().default('manual'),
  triggeredByUser: uuid('triggered_by_user').references(() => users.id),
  triggerContext: jsonb('trigger_context').notNull().default({}),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  pass: boolean('pass'),
  summaryMetrics: jsonb('summary_metrics'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
```

All 17 tables from Data Model Suggestion 3 implemented as Drizzle schemas:
- `organizations`, `users`, `organization_members`
- `projects`, `environments`
- `scenarios`, `scenario_sources`
- `test_runs`, `workers`
- `metric_buckets`
- `thresholds`, `threshold_results`
- `trace_samples`
- `ai_analyses`
- `schedules`, `api_tokens`
- `run_costs`

**Testing**:
- `test-db-migrate-up`: Migrations apply cleanly to a fresh database
- `test-db-migrate-down`: Rollback migrations execute without errors
- `test-db-seed`: Seed data inserts without constraint violations
- `test-db-foreign-keys`: Foreign key constraints correctly reject invalid references
- `test-db-jsonb-indexes`: GIN indexes exist on JSONB columns (query pg_indexes)

#### 1.4 — Docker Compose Development Environment

**What**: Create a Docker Compose configuration for local development with PostgreSQL, Redis, and optional services.

**Design**:
```yaml
# docker/docker-compose.yml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: loadtest
      POSTGRES_USER: loadtest
      POSTGRES_PASSWORD: loadtest_dev
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  jaeger:
    image: jaegertracing/all-in-one:1.54
    ports:
      - "16686:16686"  # UI
      - "4317:4317"    # OTLP gRPC
      - "4318:4318"    # OTLP HTTP

volumes:
  postgres_data:
```

**Testing**:
- `test-docker-up`: `docker compose up -d` starts all services within 30 seconds
- `test-docker-postgres`: PostgreSQL accepts connections on port 5432
- `test-docker-redis`: Redis responds to PING on port 6379
- `test-docker-jaeger`: Jaeger UI accessible at http://localhost:16686

---

## Phase 2: Test Execution Engine (Local Mode)

### Purpose
Build the core test execution engine that can run JavaScript/TypeScript load test scripts locally on a single machine. This is the foundational runtime that all execution modes (Kubernetes, Lambda) will wrap. At the end of Phase 2, a user can write a script and run it from the CLI with real-time metric output.

### Tasks

#### 2.1 — Virtual User (VU) Lifecycle Manager

**What**: Implement the VU concurrency model with configurable ramp-up/ramp-down stages.

**Design**:
```typescript
// packages/engine/src/runner/vu-manager.ts

export interface VUStage {
  duration: number;      // seconds
  target: number;        // target VU count at end of stage
}

export interface VUManagerConfig {
  stages: VUStage[];
  gracefulStop: number;  // seconds to wait for iterations to complete
}

export interface VUContext {
  vuId: number;
  iterationCount: number;
  scenario: ParsedScenario;
  environment: Record<string, string>;
}

export class VUManager extends EventEmitter {
  private activeVUs: Map<number, VUInstance>;
  private config: VUManagerConfig;
  private ticker: NodeJS.Timeout | null;

  constructor(config: VUManagerConfig);

  // Lifecycle
  start(): Promise<void>;
  stop(reason: StopReason): Promise<void>;

  // Events emitted:
  //   'vu:start'    (vuId: number)
  //   'vu:iteration' (vuId: number, iterationMs: number)
  //   'vu:error'    (vuId: number, error: Error)
  //   'vu:stop'     (vuId: number)
  //   'stage:transition' (stage: number, targetVus: number)

  getActiveCount(): number;
  getTotalIterations(): number;
}
```

The VU manager calculates target VU count each second via linear interpolation between stages, spawning or draining VUs to match. Each VU runs an async iteration loop: execute the user's default function, wait for think time, increment counter, repeat.

**Testing**:
- `test-vu-ramp-up`: 0-to-100 VUs over 10 seconds produces VU count within 5% of linear target at each second
- `test-vu-ramp-down`: 100-to-0 VUs over 10 seconds drains all VUs; no iterations after drain
- `test-vu-multi-stage`: 3-stage configuration (ramp-up, sustain, ramp-down) transitions correctly
- `test-vu-graceful-stop`: Active iterations complete within gracefulStop timeout before VU is destroyed
- `test-vu-error-isolation`: One VU throwing an exception does not affect other VUs

#### 2.2 — HTTP Protocol Handler

**What**: Implement the HTTP/1.1 and HTTP/2 request client with timing instrumentation.

**Design**:
```typescript
// packages/engine/src/protocols/http.ts

export interface HTTPRequestConfig {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string | Buffer | Record<string, unknown>;
  timeout?: number;           // ms
  followRedirects?: boolean;
  maxRedirects?: number;
  http2?: boolean;
}

export interface HTTPResponse {
  status: number;
  headers: Record<string, string>;
  body: string | Buffer;
  timings: HTTPTimings;
  proto: 'http/1.1' | 'h2';
  remoteAddress: string;
}

export interface HTTPTimings {
  dnsLookupMs: number;
  tcpConnectMs: number;
  tlsHandshakeMs: number;
  ttfbMs: number;              // time to first byte
  contentDownloadMs: number;
  totalMs: number;
}

export class HTTPClient {
  constructor(config?: { baseURL?: string; defaultHeaders?: Record<string, string> });

  request(config: HTTPRequestConfig): Promise<HTTPResponse>;
  get(url: string, config?: Partial<HTTPRequestConfig>): Promise<HTTPResponse>;
  post(url: string, body: unknown, config?: Partial<HTTPRequestConfig>): Promise<HTTPResponse>;
  put(url: string, body: unknown, config?: Partial<HTTPRequestConfig>): Promise<HTTPResponse>;
  delete(url: string, config?: Partial<HTTPRequestConfig>): Promise<HTTPResponse>;
}
```

Uses Node.js `undici` for HTTP/1.1 and the built-in `http2` module for H2 connections. All timings captured via `undici` diagnostics channel or socket event hooks.

**Testing**:
- `test-http-get`: GET request returns correct status code and body
- `test-http-post-json`: POST with JSON body sends correct Content-Type and body
- `test-http-timings`: All timing fields are populated with positive values
- `test-http-timeout`: Request exceeding timeout rejects with TimeoutError
- `test-http-redirects`: 301/302 redirects followed up to maxRedirects limit
- `test-http-h2`: HTTP/2 request succeeds when server supports ALPN negotiation
- `test-http-connection-reuse`: Sequential requests to same host reuse connection (verify via remoteAddress + timing)

#### 2.3 — Metric Collection and Aggregation

**What**: Implement real-time metric collection with HDR histogram-based percentile calculation and 10-second bucket aggregation.

**Design**:
```typescript
// packages/engine/src/metrics/collector.ts

export interface MetricSample {
  method: string;
  urlPattern: string;
  statusCode: number;
  protocol: Protocol;
  responseTimeMs: number;
  bytesSent: number;
  bytesReceived: number;
  timings: HTTPTimings;
  error: string | null;
  timestamp: Date;
}

export class MetricCollector extends EventEmitter {
  private histograms: Map<string, HDRHistogram>; // keyed by endpoint
  private currentBucket: Map<string, BucketAccumulator>;
  private bucketIntervalMs: number;

  constructor(config?: { bucketIntervalMs?: number }); // default 10_000

  record(sample: MetricSample): void;

  // Emits 'bucket' event every bucketIntervalMs with aggregated MetricBucket
  // Emits 'vu_snapshot' event with current VU count

  flush(): MetricBucket[];      // flush all pending buckets
  getSummary(): SummaryMetrics;  // compute overall summary from all histograms
}

// packages/engine/src/metrics/hdr-histogram.ts
export class HDRHistogram {
  constructor(config?: {
    lowestDiscernibleValue?: number;  // default 1 (1ms)
    highestTrackableValue?: number;   // default 60_000 (60s)
    numberOfSignificantValueDigits?: number; // default 3
  });

  recordValue(value: number): void;
  getPercentile(percentile: number): number; // 50, 90, 95, 99
  getMean(): number;
  getMin(): number;
  getMax(): number;
  getStdDeviation(): number;
  getTotalCount(): number;
  reset(): void;
}
```

**Testing**:
- `test-metrics-percentiles`: 1000 samples with known distribution produce correct p50/p90/p95/p99 within 1% error
- `test-metrics-bucket-aggregation`: Samples recorded over 25 seconds produce 2 complete buckets and 1 partial
- `test-metrics-endpoint-separation`: Samples for /api/products and /api/checkout aggregated separately
- `test-metrics-summary`: getSummary() computes correct overall stats across all endpoints
- `test-metrics-concurrent-recording`: 100 concurrent goroutines recording samples produces no data races (via --race flag equivalent)
- `test-metrics-flush`: flush() returns all pending buckets and resets accumulators

#### 2.4 — Test Runner and Script Execution

**What**: Implement the test runner that loads a user script, creates VUs, and orchestrates execution.

**Design**:
```typescript
// packages/engine/src/runner/test-runner.ts

export interface TestConfig {
  script: string;              // file path or inline script content
  scriptLanguage: ScriptLanguage;
  stages: VUStage[];
  thresholds: ThresholdDefinition[];
  environment: Record<string, string>;
  tags: Record<string, string>;
  noThresholds?: boolean;
}

export interface TestResult {
  status: 'passed' | 'failed' | 'error';
  summary: SummaryMetrics;
  thresholdResults: ThresholdResult[];
  metricBuckets: MetricBucket[];
  duration: number;
  error?: string;
}

export class TestRunner extends EventEmitter {
  constructor(config: TestConfig);

  run(): Promise<TestResult>;
  abort(reason: string): Promise<void>;

  // Events:
  //   'status'    (status: TestRunStatus)
  //   'metrics'   (bucket: MetricBucket)
  //   'threshold' (result: ThresholdResult)
  //   'log'       (level: string, message: string)
  //   'progress'  (activeVus: number, iterations: number, elapsed: number)
}
```

User scripts expose a default exported function that receives an HTTP client:
```typescript
// Example user script
import { http, check, sleep } from '@loadtest/core';

export const options = {
  stages: [
    { duration: '30s', target: 100 },
    { duration: '1m', target: 100 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    'http_req_duration': ['p(95)<500'],
  },
};

export default function () {
  const res = http.get('https://api.example.com/products');
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}
```

The runner uses Node.js `vm.Module` API to sandbox user scripts with access only to the `@loadtest/core` runtime API.

**Testing**:
- `test-runner-simple-script`: A 5-second test with 10 VUs executes and returns a valid TestResult
- `test-runner-stages`: Multi-stage configuration produces correct VU ramp pattern
- `test-runner-thresholds-pass`: Test with p95<1000ms threshold passes when all responses are under 1000ms
- `test-runner-thresholds-fail`: Test with p95<10ms threshold fails when responses exceed 10ms
- `test-runner-abort`: abort() stops all VUs and returns partial results within 5 seconds
- `test-runner-script-error`: Script throwing an exception reports error without crashing the runner
- `test-runner-checks`: check() assertions are recorded and reported in summary

#### 2.5 — CLI: `run` Command

**What**: Implement the CLI `load-test run` command for local test execution with real-time terminal output.

**Design**:
```typescript
// packages/cli/src/commands/run.ts

// CLI signature:
// load-test run <script> [options]
//   --duration, -d     Test duration (e.g., "10m", "300s")
//   --vus, -u          Number of virtual users (default: 1)
//   --stage            Ramp stage (repeatable, e.g., --stage 30s:100 --stage 1m:100 --stage 10s:0)
//   --threshold        Threshold (repeatable, e.g., --threshold "http_req_duration{p(95)}<500")
//   --env, -e          Environment variable (repeatable, e.g., --env BASE_URL=https://api.example.com)
//   --out, -o          Output format: terminal (default), json, csv
//   --no-thresholds    Disable threshold evaluation
//   --quiet, -q        Suppress real-time output; print only summary

export interface RunCommandOptions {
  script: string;
  duration?: string;
  vus?: number;
  stage?: string[];
  threshold?: string[];
  env?: string[];
  out?: 'terminal' | 'json' | 'csv';
  noThresholds?: boolean;
  quiet?: boolean;
}
```

Terminal output shows a live-updating table (via `ink` React-based terminal UI or `cli-table3`):
```
  scenarios: 1 (100 max VUs, 100 total iterations)
  
       execution: local
          script: checkout-test.js
  
  ✓ status is 200       98.5%  ✓ 4925  ✗ 75
  
  █ http_req_duration     avg=85ms  p(50)=72ms  p(90)=145ms  p(95)=210ms  p(99)=480ms
  █ http_req_failed       0.15%
  █ http_reqs             750/s
  █ vus                   100
  █ iterations            5000
```

**Testing**:
- `test-cli-run-basic`: `load-test run script.js --duration 5s --vus 10` executes and prints summary
- `test-cli-run-stages`: `--stage` flags correctly parsed into VUStage array
- `test-cli-run-json-output`: `--out json` outputs valid JSON to stdout
- `test-cli-run-threshold-syntax`: `--threshold "http_req_duration{p(95)}<500"` parses correctly
- `test-cli-run-env-vars`: `--env BASE_URL=https://example.com` makes variable available in script
- `test-cli-run-exit-code`: Exit code 0 on pass, exit code 99 on threshold failure

---

## Phase 3: API Server and Result Storage

### Purpose
Build the REST API that persists test results to PostgreSQL, enables historical comparison, and provides programmatic access for CI/CD integration. At the end of Phase 3, test runs are stored, queryable, and comparable.

### Tasks

#### 3.1 — Fastify API Server with Authentication

**What**: Initialize the Fastify API server with JWT authentication, multi-tenant isolation, and JSON Schema request validation.

**Design**:
```typescript
// packages/api/src/server.ts
export function buildServer(config: ServerConfig): FastifyInstance;

// packages/api/src/middleware/auth.ts
export interface AuthenticatedRequest {
  userId: string;
  organizationId: string;
  role: 'owner' | 'admin' | 'member' | 'viewer';
  scopes: string[];
}

// Authentication: JWT Bearer tokens for web UI, API tokens for CI/CD
// Multi-tenancy: organizationId extracted from auth context, applied to all queries

// packages/api/src/middleware/tenant.ts
// Drizzle query wrapper that automatically applies WHERE organization_id = :orgId
export function withTenant<T>(
  orgId: string,
  query: (db: DrizzleDB) => Promise<T>
): Promise<T>;
```

API routes:
- `POST /api/v1/auth/register` — create user + organization
- `POST /api/v1/auth/login` — return JWT
- `POST /api/v1/auth/tokens` — create API token
- `GET /api/v1/projects` — list projects
- `POST /api/v1/projects` — create project
- `GET /api/v1/projects/:id` — get project

**Testing**:
- `test-api-auth-register`: Registration creates user and organization; returns JWT
- `test-api-auth-login`: Login with correct credentials returns valid JWT
- `test-api-auth-invalid`: Login with wrong password returns 401
- `test-api-auth-token`: API token authenticates successfully for scoped endpoints
- `test-api-tenant-isolation`: User A cannot access User B's projects
- `test-api-validation`: Invalid request body returns 400 with JSON Schema errors

#### 3.2 — Test Run CRUD and Result Persistence

**What**: Implement API endpoints for creating, reading, and listing test runs with full metric storage.

**Design**:
```typescript
// API Routes:
// POST   /api/v1/projects/:projectId/runs      — create a new test run
// GET    /api/v1/projects/:projectId/runs       — list runs (paginated, filterable)
// GET    /api/v1/runs/:runId                    — get run details + summary metrics
// GET    /api/v1/runs/:runId/metrics            — get metric buckets (time range filter)
// GET    /api/v1/runs/:runId/thresholds         — get threshold results
// DELETE /api/v1/runs/:runId                    — delete run and associated data
// POST   /api/v1/runs/:runId/abort              — abort a running test

// POST /api/v1/projects/:projectId/runs request body:
interface CreateTestRunRequest {
  scenarioId: string;
  environmentId?: string;
  durationSeconds: number;
  targetVus: number;
  stages?: VUStage[];
  executionMode: ExecutionMode;
  parallelism?: number;
  executionConfig?: Record<string, unknown>;
  triggerContext?: Record<string, unknown>;
}

// GET /api/v1/projects/:projectId/runs query params:
interface ListRunsQuery {
  status?: TestRunStatus;
  limit?: number;            // default 20, max 100
  offset?: number;
  startedAfter?: string;     // ISO 8601
  startedBefore?: string;
  scenarioId?: string;
}

// Metric ingestion endpoint (called by engine workers):
// POST /api/v1/runs/:runId/metrics/ingest
interface IngestMetricsRequest {
  buckets: MetricBucket[];
  vuSnapshot: { activeVus: number; iterationCount: number };
}
```

**Testing**:
- `test-runs-create`: POST creates a run with status 'pending' and returns the run ID
- `test-runs-list`: GET returns paginated results ordered by started_at DESC
- `test-runs-filter-status`: `?status=completed` returns only completed runs
- `test-runs-detail`: GET /:runId returns full run with summary metrics
- `test-runs-metrics-ingest`: POST metrics/ingest stores buckets and updates summary
- `test-runs-metrics-query`: GET /:runId/metrics returns buckets within time range
- `test-runs-delete`: DELETE removes run and all associated metric_buckets, threshold_results

#### 3.3 — Scenario CRUD and Version Management

**What**: Implement API endpoints for managing test scenarios with version tracking.

**Design**:
```typescript
// API Routes:
// POST   /api/v1/projects/:projectId/scenarios     — create scenario
// GET    /api/v1/projects/:projectId/scenarios      — list scenarios
// GET    /api/v1/scenarios/:id                      — get scenario with script content
// PUT    /api/v1/scenarios/:id                      — update scenario (increments version)
// DELETE /api/v1/scenarios/:id                      — delete scenario

// POST request body:
interface CreateScenarioRequest {
  name: string;
  description?: string;
  scriptLanguage: ScriptLanguage;
  scriptContent: string;
  protocol: Protocol;
  protocolConfig?: Record<string, unknown>;
}

// PUT request body (partial update):
interface UpdateScenarioRequest {
  name?: string;
  description?: string;
  scriptContent?: string;
  protocolConfig?: Record<string, unknown>;
}
// When scriptContent changes, version increments and scriptHash is recalculated
```

**Testing**:
- `test-scenario-create`: POST creates scenario with version 1 and computed script hash
- `test-scenario-update-script`: PUT with new scriptContent increments version and updates hash
- `test-scenario-update-metadata`: PUT with only name change does not increment version
- `test-scenario-list`: GET returns scenarios for project with pagination
- `test-scenario-delete-with-runs`: DELETE scenario that has associated runs returns 409 Conflict

#### 3.4 — Historical Baseline Comparison

**What**: Implement an API endpoint that compares a test run against a baseline run, computing per-endpoint regression analysis.

**Design**:
```typescript
// GET /api/v1/runs/:runId/compare?baseline=:baselineRunId
interface ComparisonResult {
  currentRunId: string;
  baselineRunId: string;
  endpoints: EndpointComparison[];
  overall: {
    avgMsChange: number;       // percentage
    p95MsChange: number;
    errorRateChange: number;
    rpsChange: number;
    verdict: 'regression' | 'improvement' | 'stable';
  };
}

interface EndpointComparison {
  method: string;
  urlPattern: string;
  current: { avgMs: number; p95Ms: number; p99Ms: number; errorRate: number };
  baseline: { avgMs: number; p95Ms: number; p99Ms: number; errorRate: number };
  pctChange: { avgMs: number; p95Ms: number; p99Ms: number };
  status: 'regression' | 'improvement' | 'stable';
}

// Regression threshold: >10% increase in p95 latency = regression
// Improvement threshold: >10% decrease in p95 latency = improvement
```

**Testing**:
- `test-compare-regression`: Run with 20% higher p95 is flagged as 'regression'
- `test-compare-improvement`: Run with 20% lower p95 is flagged as 'improvement'
- `test-compare-stable`: Run within 5% of baseline is flagged as 'stable'
- `test-compare-new-endpoint`: Endpoint present in current but not baseline is reported without pctChange
- `test-compare-missing-endpoint`: Endpoint missing from current but present in baseline is flagged

---

## Phase 4: AI Scenario Generation

### Purpose
Implement AI-powered test scenario generation from OpenAPI specs, HAR files, and natural language descriptions. This is the highest-impact differentiator: no open-source load testing tool generates scenarios automatically. At the end of Phase 4, a user can point the CLI at an OpenAPI spec and get a complete, runnable load test script.

### Tasks

#### 4.1 — OpenAPI 3.x Parser

**What**: Parse OpenAPI 3.x specifications to extract endpoint definitions, request/response schemas, and authentication patterns.

**Design**:
```typescript
// packages/ai/src/generators/openapi-parser.ts

export interface ParsedEndpoint {
  method: string;
  path: string;
  operationId: string;
  summary: string;
  tags: string[];
  parameters: ParsedParameter[];
  requestBody: ParsedRequestBody | null;
  responses: ParsedResponse[];
  security: string[];          // security scheme names
  deprecated: boolean;
}

export interface ParsedParameter {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required: boolean;
  schema: JSONSchema;
  example: unknown;
}

export interface ParsedRequestBody {
  required: boolean;
  contentType: string;
  schema: JSONSchema;
  example: unknown;
}

export interface ParsedOpenAPI {
  title: string;
  version: string;
  baseUrl: string;
  endpoints: ParsedEndpoint[];
  securitySchemes: Record<string, SecurityScheme>;
  totalEndpoints: number;
}

export function parseOpenAPISpec(specContent: string): Promise<ParsedOpenAPI>;
// Supports JSON and YAML input; resolves $ref pointers; validates against OpenAPI 3.x schema
```

**Testing**:
- `test-openapi-json`: Parses a valid OpenAPI 3.0 JSON spec with 10+ endpoints
- `test-openapi-yaml`: Parses a valid OpenAPI 3.1 YAML spec
- `test-openapi-refs`: Resolves $ref pointers to shared schemas and parameters
- `test-openapi-security`: Extracts Bearer token, API key, and OAuth2 security schemes
- `test-openapi-examples`: Extracts example values from parameter and request body schemas
- `test-openapi-invalid`: Throws validation error for malformed spec with meaningful message

#### 4.2 — HAR File Parser

**What**: Parse W3C HAR (HTTP Archive) files to extract request sequences, timing patterns, and realistic traffic distributions.

**Design**:
```typescript
// packages/ai/src/generators/har-parser.ts

export interface ParsedHAREntry {
  method: string;
  url: string;
  urlPattern: string;           // path with dynamic segments normalized (e.g., /users/:id)
  headers: Record<string, string>;
  requestBody: string | null;
  contentType: string | null;
  statusCode: number;
  responseTimeMs: number;
  responseSize: number;
  timestamp: Date;
}

export interface ParsedHAR {
  entries: ParsedHAREntry[];
  uniqueEndpoints: Map<string, EndpointStats>;
  sessionDuration: number;      // ms
  thinkTimes: number[];         // ms between sequential requests
  avgThinkTime: number;
  requestSequences: RequestSequence[]; // detected user journeys
}

export interface EndpointStats {
  method: string;
  urlPattern: string;
  hitCount: number;
  avgResponseMs: number;
  p95ResponseMs: number;
}

export interface RequestSequence {
  name: string;                 // inferred journey name (e.g., "browse-and-checkout")
  steps: ParsedHAREntry[];
  weight: number;               // proportion of total traffic
}

export function parseHARFile(harContent: string): Promise<ParsedHAR>;
// Groups requests into user journeys by session/cookie tracking
// Normalizes dynamic URL segments (UUIDs, numeric IDs) to path parameters
// Computes think time distribution between sequential requests
```

**Testing**:
- `test-har-parse`: Parses a valid HAR file with 50+ entries
- `test-har-url-normalization`: `/users/123` and `/users/456` both normalize to `/users/:id`
- `test-har-uuid-normalization`: `/orders/550e8400-e29b-41d4-a716-446655440000` normalizes to `/orders/:id`
- `test-har-think-times`: Think time distribution is computed from inter-request gaps
- `test-har-journey-detection`: Sequential requests grouped into user journeys by session cookie
- `test-har-endpoint-stats`: Unique endpoints have correct hit counts and average response times

#### 4.3 — AI Scenario Generator

**What**: Use Claude API to generate load test scripts from parsed OpenAPI specs, HAR files, or natural language descriptions.

**Design**:
```typescript
// packages/ai/src/generators/scenario-generator.ts

export interface GenerationRequest {
  source: {
    type: 'openapi' | 'har' | 'natural_language';
    parsedOpenAPI?: ParsedOpenAPI;
    parsedHAR?: ParsedHAR;
    naturalLanguage?: string;
  };
  options: {
    scriptLanguage: ScriptLanguage;
    targetVus?: number;
    duration?: string;
    thinkTime?: number;         // seconds
    includeThresholds?: boolean;
    includeChecks?: boolean;
    focusEndpoints?: string[];  // subset of endpoints to test
  };
}

export interface GenerationResult {
  script: string;
  scenarioName: string;
  description: string;
  confidence: number;
  journeys: GeneratedJourney[];
  warnings: string[];
  tokenUsage: { prompt: number; completion: number };
}

export interface GeneratedJourney {
  name: string;
  description: string;
  weight: number;              // relative execution weight
  steps: string[];             // human-readable step descriptions
}

export class ScenarioGenerator {
  constructor(config: { apiKey: string; model?: string });

  generate(request: GenerationRequest): Promise<GenerationResult>;
}
```

The generator constructs a structured prompt with:
1. Parsed endpoint definitions (methods, paths, schemas, examples)
2. Platform script API reference (http.get, check, sleep)
3. Generation instructions (realistic journeys, not individual endpoints)
4. Requested options (VU count, duration, think time)

Uses Claude `tool_use` to output structured JSON with the script content, journey descriptions, and confidence score.

**Testing**:
- `test-gen-openapi-basic`: Generates a runnable script from a 5-endpoint OpenAPI spec
- `test-gen-openapi-auth`: Generated script includes Bearer token authentication setup
- `test-gen-openapi-journeys`: Generated script contains 2+ user journeys with realistic sequencing
- `test-gen-har-replay`: Generates a script from HAR file that replays the recorded sequence
- `test-gen-har-think-times`: Generated script includes sleep() calls matching recorded think times
- `test-gen-natural-language`: "simulate 500 users browsing products and checking out" generates a valid script
- `test-gen-includes-thresholds`: Generated script includes threshold definitions when includeThresholds=true
- `test-gen-includes-checks`: Generated script includes check() assertions for status codes

#### 4.4 — CLI: `scenario-gen` Command

**What**: Implement CLI commands for generating scenarios from different sources.

**Design**:
```
load-test scenario-gen --openapi <spec-file> [options]
load-test scenario-gen --har <har-file> [options]
load-test scenario-gen --prompt "<natural language description>" [options]

Options:
  --output, -o         Output file path (default: stdout)
  --language, -l       Script language: javascript, typescript, yaml (default: javascript)
  --vus                Target VU count for generated stages
  --duration           Target duration for generated stages
  --think-time         Think time between requests in seconds (default: 1)
  --focus              Comma-separated endpoint paths to focus on
  --no-thresholds      Do not generate threshold definitions
  --dry-run            Show parsed endpoints without generating script
```

**Testing**:
- `test-cli-gen-openapi`: `load-test scenario-gen --openapi petstore.yaml -o test.js` creates a valid script file
- `test-cli-gen-har`: `load-test scenario-gen --har traffic.har -o test.js` creates a valid script file
- `test-cli-gen-prompt`: `load-test scenario-gen --prompt "test login flow" -o test.js` creates a valid script
- `test-cli-gen-stdout`: Without `-o` flag, script is printed to stdout
- `test-cli-gen-dry-run`: `--dry-run` prints parsed endpoints without calling AI

---

## Phase 5: AI Result Analysis

### Purpose
Implement intelligent result analysis that transforms raw metric data into actionable insights. This closes the gap between "test ran" and "root cause found." At the end of Phase 5, users get plain-language summaries, bottleneck identification, and regression detection.

### Tasks

#### 5.1 — Result Summary Analyzer

**What**: Generate plain-language summaries of test run results using Claude API.

**Design**:
```typescript
// packages/ai/src/analyzers/summary-analyzer.ts

export interface AnalysisInput {
  testRun: TestRun;
  metricBuckets: MetricBucket[];
  thresholdResults: ThresholdResult[];
  traceSamples?: TraceSample[];
  architectureDescription?: string; // optional context about the system under test
}

export interface AnalysisResult {
  summary: string;               // 2-5 sentence plain-language summary
  severity: Severity;
  findings: AIFinding[];
  capacityEstimate: {
    currentSafeVus: number;
    sloBreachProjectedAtVus: number;
    limitingFactor: string;
  } | null;
  tokenUsage: { prompt: number; completion: number };
}

export class SummaryAnalyzer {
  constructor(config: { apiKey: string; model?: string });

  analyze(input: AnalysisInput): Promise<AnalysisResult>;
}
```

The analyzer prompt includes:
1. Per-endpoint aggregated metrics (request count, error rate, p50/p90/p95/p99)
2. Threshold evaluation results (which passed, which failed)
3. Time-series trend (did latency increase linearly with VUs, or spike at a threshold?)
4. Trace sample data (top 10 slowest requests with bottleneck attribution)
5. Optional architecture context (services, databases, caching layers)

Output format: structured JSON via Claude `tool_use` with typed finding objects.

**Testing**:
- `test-analysis-summary`: Produces a plain-language summary for a completed test run
- `test-analysis-bottleneck`: Identifies bottleneck endpoint when one endpoint has 5x higher p99 than others
- `test-analysis-threshold-failure`: Summary mentions which thresholds failed and why
- `test-analysis-capacity`: Produces capacity estimate when latency increases linearly with VU count
- `test-analysis-severity-critical`: Sets severity to 'critical' when error rate exceeds 5%
- `test-analysis-severity-info`: Sets severity to 'info' when all thresholds pass and no anomalies detected

#### 5.2 — Regression Detector

**What**: Compare test results against baseline with statistical significance testing.

**Design**:
```typescript
// packages/ai/src/analyzers/regression-detector.ts

export interface RegressionInput {
  currentRun: TestRun;
  currentMetrics: MetricBucket[];
  baselineRun: TestRun;
  baselineMetrics: MetricBucket[];
}

export interface RegressionResult {
  regressions: RegressionFinding[];
  improvements: ImprovementFinding[];
  stableEndpoints: string[];
  overallVerdict: 'regression' | 'improvement' | 'stable';
}

export interface RegressionFinding {
  method: string;
  urlPattern: string;
  metric: string;             // 'p95_ms', 'p99_ms', 'error_rate'
  baselineValue: number;
  currentValue: number;
  pctChange: number;
  statisticalSignificance: number; // Welch's t-test p-value
  aiExplanation: string;      // LLM-generated hypothesis
}

export class RegressionDetector {
  constructor(config: { apiKey: string; model?: string });

  detect(input: RegressionInput): Promise<RegressionResult>;
}
```

Statistical significance: Welch's t-test on the per-bucket metric distributions, requiring p-value < 0.05 and >10% change to flag as regression. The AI layer then interprets the statistical findings into plain-language explanations.

**Testing**:
- `test-regression-detected`: 30% p95 increase with p-value < 0.01 flagged as regression
- `test-regression-not-significant`: 5% p95 increase with p-value > 0.1 flagged as stable
- `test-regression-improvement`: 25% p95 decrease flagged as improvement
- `test-regression-multiple-endpoints`: 3 endpoints regressed, 2 stable, 1 improved — correct counts
- `test-regression-explanation`: AI explanation references specific metric changes

#### 5.3 — Anomaly Detector

**What**: Detect anomalous patterns in metric time series (bimodal distributions, sudden spikes, step changes).

**Design**:
```typescript
// packages/ai/src/analyzers/anomaly-detector.ts

export type AnomalyType =
  | 'bimodal_distribution'     // two distinct latency clusters
  | 'sudden_spike'             // p99 jump > 3x in consecutive buckets
  | 'step_change'              // latency increases and stays elevated
  | 'error_burst'              // error rate spikes above 5% for > 30 seconds
  | 'throughput_drop'          // RPS drops > 50% while VUs remain constant
  | 'gc_pause_pattern';        // periodic latency spikes at regular intervals

export interface Anomaly {
  type: AnomalyType;
  severity: Severity;
  timestampStart: Date;
  timestampEnd: Date;
  affectedEndpoint: { method: string; urlPattern: string } | null;
  description: string;
  metricValues: { before: number; during: number; after?: number };
}

export class AnomalyDetector {
  detect(metrics: MetricBucket[]): Anomaly[];
}
```

Anomaly detection uses statistical methods (no AI required):
- Bimodal: coefficient of bimodality > 0.555 on latency samples
- Sudden spike: z-score > 3.0 on p99 deltas
- Step change: CUSUM (cumulative sum) algorithm on rolling p95 mean
- Error burst: error_rate > 0.05 for 3+ consecutive buckets
- Throughput drop: RPS < 0.5 * rolling mean while VU count is stable

**Testing**:
- `test-anomaly-bimodal`: Latency series with 50% at 50ms and 50% at 500ms detected as bimodal
- `test-anomaly-spike`: Single p99 value of 5000ms among 100ms values detected as sudden spike
- `test-anomaly-step-change`: Latency increasing from 100ms to 300ms at t=120s and staying elevated
- `test-anomaly-error-burst`: Error rate of 15% for 60 seconds detected
- `test-anomaly-clean-data`: Clean, normally-distributed metrics produce zero anomalies

#### 5.4 — CLI: `analyze` Command

**What**: Implement the CLI `load-test analyze` command for post-run AI analysis.

**Design**:
```
load-test analyze --run <run-id> [options]
load-test analyze --results <results-file.json> [options]

Options:
  --type, -t           Analysis type: summary, regression, all (default: summary)
  --baseline           Baseline run ID for regression comparison
  --architecture       Path to architecture description file (YAML)
  --output, -o         Output format: terminal (default), json, markdown
  --verbose, -v        Include full finding details
```

**Testing**:
- `test-cli-analyze-summary`: `load-test analyze --run <id>` prints plain-language summary
- `test-cli-analyze-regression`: `--baseline <id>` performs regression comparison
- `test-cli-analyze-json`: `--output json` produces valid JSON analysis output
- `test-cli-analyze-markdown`: `--output markdown` produces formatted markdown report

---

## Phase 6: OpenTelemetry Trace Correlation

### Purpose
Integrate OpenTelemetry trace context propagation into load test requests, enabling automatic correlation between test traffic and downstream service traces. At the end of Phase 6, every load test request carries a traceparent header, and the platform can link slow requests to their distributed trace spans.

### Tasks

#### 6.1 — Trace Context Injection

**What**: Inject W3C Trace Context headers (traceparent) into outgoing load test HTTP requests.

**Design**:
```typescript
// packages/engine/src/tracing/trace-injector.ts

export interface TraceConfig {
  enabled: boolean;
  sampleRate: number;          // 0.0 to 1.0 (default 0.01 = 1% of requests)
  exporterEndpoint: string;    // OTLP endpoint (e.g., http://tempo:4317)
  exporterProtocol: 'grpc' | 'http'; // default 'grpc'
  serviceName: string;         // default 'loadtest-platform'
  propagator: 'w3c' | 'b3';   // default 'w3c'
}

export class TraceInjector {
  constructor(config: TraceConfig);

  // Called by HTTP client for each request
  injectHeaders(
    headers: Record<string, string>,
    metadata: { method: string; url: string; vuId: number }
  ): { traceId: string; spanId: string } | null;

  // Record the response timing for the span
  recordResponse(
    traceId: string,
    spanId: string,
    response: { statusCode: number; responseTimeMs: number }
  ): void;

  // Flush pending spans to the exporter
  flush(): Promise<void>;
  shutdown(): Promise<void>;
}

// W3C Trace Context format:
// traceparent: {version}-{trace-id}-{parent-id}-{trace-flags}
// Example: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
```

**Testing**:
- `test-trace-inject-header`: Injected traceparent header matches W3C format regex
- `test-trace-sample-rate`: At 1% sample rate, approximately 1% of requests get trace headers (within 20% tolerance)
- `test-trace-unique-ids`: Each sampled request gets a unique trace_id/span_id pair
- `test-trace-export-otlp`: Spans are exported to OTLP endpoint via gRPC
- `test-trace-disabled`: When disabled, no headers are injected and no spans are created

#### 6.2 — Trace Correlation Storage and Query

**What**: Store sampled trace correlations in the database and provide API endpoints for querying.

**Design**:
```typescript
// API Routes:
// GET /api/v1/runs/:runId/traces                — list trace samples for a run
// GET /api/v1/runs/:runId/traces/slowest        — top N slowest requests with trace links
// GET /api/v1/runs/:runId/traces/bottlenecks    — aggregated bottleneck services

// GET /api/v1/runs/:runId/traces/slowest query:
interface SlowestTracesQuery {
  limit?: number;        // default 20
  method?: string;
  urlPattern?: string;
  minResponseMs?: number;
}

// GET /api/v1/runs/:runId/traces/bottlenecks response:
interface BottleneckAggregation {
  service: string;
  operation: string;
  occurrenceCount: number;
  avgDurationMs: number;
  maxDurationMs: number;
  affectedEndpoints: string[];
}
```

**Testing**:
- `test-trace-store`: Trace samples are persisted to trace_samples table with JSONB trace_context
- `test-trace-slowest`: Slowest endpoint query returns traces ordered by response_time_ms DESC
- `test-trace-bottlenecks`: Bottleneck aggregation groups by service and counts occurrences
- `test-trace-link-format`: Trace link URL is correctly constructed for Jaeger/Tempo UI

#### 6.3 — Trace-Aware AI Analysis

**What**: Enhance the AI result analyzer to incorporate trace correlation data for bottleneck attribution.

**Design**:

Extend the `AnalysisInput` with trace data:
```typescript
export interface TraceAnalysisInput extends AnalysisInput {
  traceSamples: TraceSample[];
  bottleneckAggregation: BottleneckAggregation[];
}
```

The AI prompt now includes:
- Top 10 slowest trace samples with their bottleneck attribution
- Service-level bottleneck aggregation (which service caused the most latency)
- Specific remediation hypotheses based on bottleneck patterns:
  - Connection pool exhaustion: "Increase pool size from X to Y"
  - Database query latency: "Optimize the query at [operation]"
  - External service dependency: "Add circuit breaker or cache for [service]"

**Testing**:
- `test-trace-analysis-bottleneck`: AI analysis references specific bottleneck service when trace data is present
- `test-trace-analysis-remediation`: Analysis includes actionable remediation steps (not generic advice)
- `test-trace-analysis-without-traces`: Analysis still works when no trace data is available

---

## Phase 7: Distributed Execution — Kubernetes Operator

### Purpose
Build a Kubernetes operator that manages load test execution as a custom resource. Workers run as ephemeral pods, metrics stream back to the controller via Redis Streams, and pod lifecycle is fully automated. At the end of Phase 7, users can run `load-test run --kubernetes=my-cluster` and the platform handles pod creation, metric aggregation, and cleanup.

### Tasks

#### 7.1 — Custom Resource Definition (CRD)

**What**: Define the LoadTest CRD that declaratively specifies a test run on Kubernetes.

**Design**:
```go
// packages/k8s-operator/api/v1alpha1/loadtest_types.go

// LoadTestSpec defines the desired state of a LoadTest
type LoadTestSpec struct {
    ScenarioRef    ScenarioReference `json:"scenarioRef"`
    Duration       string            `json:"duration"`                 // e.g., "10m"
    TargetVUs      int32             `json:"targetVUs"`
    Parallelism    int32             `json:"parallelism"`              // number of worker pods
    Stages         []Stage           `json:"stages,omitempty"`
    Image          string            `json:"image,omitempty"`          // worker container image
    Resources      ResourceSpec      `json:"resources,omitempty"`
    NodeSelector   map[string]string `json:"nodeSelector,omitempty"`
    Tolerations    []Toleration      `json:"tolerations,omitempty"`
    APIEndpoint    string            `json:"apiEndpoint"`              // platform API for result upload
    TraceConfig    TraceConfig       `json:"traceConfig,omitempty"`
    Environment    map[string]string `json:"environment,omitempty"`
}

type ScenarioReference struct {
    ConfigMapRef  string `json:"configMapRef,omitempty"`  // scenario stored as ConfigMap
    InlineScript  string `json:"inlineScript,omitempty"`  // scenario inline in CRD
    ScenarioID    string `json:"scenarioId,omitempty"`    // reference to platform scenario
}

// LoadTestStatus defines the observed state of a LoadTest
type LoadTestStatus struct {
    Phase          LoadTestPhase `json:"phase"`
    StartedAt      *metav1.Time  `json:"startedAt,omitempty"`
    CompletedAt    *metav1.Time  `json:"completedAt,omitempty"`
    ActiveWorkers  int32         `json:"activeWorkers"`
    ReadyWorkers   int32         `json:"readyWorkers"`
    ActiveVUs      int32         `json:"activeVUs"`
    TotalRequests  int64         `json:"totalRequests"`
    Pass           *bool         `json:"pass,omitempty"`
    Conditions     []Condition   `json:"conditions,omitempty"`
}

type LoadTestPhase string
const (
    PhasePending     LoadTestPhase = "Pending"
    PhaseProvisioning LoadTestPhase = "Provisioning"
    PhaseRunning     LoadTestPhase = "Running"
    PhaseCompleted   LoadTestPhase = "Completed"
    PhaseFailed      LoadTestPhase = "Failed"
)
```

**Testing**:
- `test-crd-validation`: CRD schema validates correct specs and rejects invalid ones
- `test-crd-defaults`: Default values (parallelism=1, image=latest) applied correctly
- `test-crd-status-update`: Status subresource updates reflect in kubectl get output

#### 7.2 — Operator Reconciliation Controller

**What**: Implement the reconciliation loop that creates worker pods, monitors their health, and aggregates results.

**Design**:
```go
// packages/k8s-operator/controllers/loadtest_controller.go

func (r *LoadTestReconciler) Reconcile(ctx context.Context, req ctrl.Request) (ctrl.Result, error) {
    // 1. Fetch the LoadTest CR
    // 2. If phase == Pending: create worker pods, transition to Provisioning
    // 3. If phase == Provisioning: check pod readiness, transition to Running when all ready
    // 4. If phase == Running: monitor pod health, aggregate metrics, check completion
    // 5. If phase == Completed/Failed: cleanup pods (if TTL expired), update status
    //
    // Worker pods are created as a batch Job-like pattern:
    // - Each pod runs the engine worker process
    // - Worker connects to Redis Streams to publish metrics
    // - Worker connects to platform API to download scenario script
    // - Pod resource limits set from spec.resources
}
```

Reconciliation loop:
1. **Pending -> Provisioning**: Create N worker pods (one per `parallelism` count), each with VUs = targetVUs / parallelism. Mount scenario as ConfigMap volume or pass scenarioID as env var.
2. **Provisioning -> Running**: All worker pods reach `Ready` condition. Send start signal via Redis pubsub.
3. **Running -> Completed**: All worker pods reach `Succeeded` phase. Aggregate summary metrics from Redis. Upload results to platform API.
4. **Running -> Failed**: Any worker pod fails. Capture error logs. Clean up remaining pods.

**Testing**:
- `test-operator-create-pods`: LoadTest CR with parallelism=4 creates 4 worker pods
- `test-operator-pod-labels`: Worker pods have correct labels (loadtest-name, loadtest-run-id, worker-index)
- `test-operator-pod-resources`: Pod resource limits match spec.resources
- `test-operator-pod-cleanup`: Completed test cleans up worker pods after TTL
- `test-operator-pod-failure`: Single pod failure transitions LoadTest to Failed phase
- `test-operator-status-updates`: Status subresource reflects real-time worker count and VU count

#### 7.3 — Worker Process for Distributed Execution

**What**: Implement the engine worker process that runs inside Kubernetes pods and streams metrics to the controller.

**Design**:
```typescript
// packages/engine/src/worker/distributed-worker.ts

export interface WorkerConfig {
  workerIndex: number;
  totalWorkers: number;
  testRunId: string;
  scenarioScript: string;
  vusAssigned: number;
  redisUrl: string;
  apiEndpoint: string;
  traceConfig?: TraceConfig;
}

export class DistributedWorker {
  constructor(config: WorkerConfig);

  // Lifecycle
  initialize(): Promise<void>;  // download scenario, connect to Redis
  waitForStart(): Promise<void>; // wait for start signal from controller
  execute(): Promise<void>;      // run the test (VU manager + metrics)
  shutdown(): Promise<void>;     // graceful shutdown, flush metrics

  // Metric streaming
  private streamMetrics(bucket: MetricBucket): Promise<void>;
  // Publishes to Redis Stream: "metrics:{testRunId}"
  // Key format: { workerIndex, bucket JSON }
}
```

Communication protocol:
- **Start signal**: Redis pubsub channel `loadtest:{testRunId}:control`, message `{"command": "start"}`
- **Metric streaming**: Redis Stream `loadtest:{testRunId}:metrics`, entries are MetricBucket JSON
- **Status updates**: Redis hash `loadtest:{testRunId}:workers:{workerIndex}`, fields: status, activeVus, iterations
- **Completion**: Redis pubsub `loadtest:{testRunId}:control`, message `{"command": "worker_complete", "workerIndex": N}`

**Testing**:
- `test-worker-initialize`: Worker downloads scenario and connects to Redis
- `test-worker-metric-stream`: Metrics appear in Redis Stream within 1 second of recording
- `test-worker-vu-assignment`: Worker with 25 VUs assigned runs exactly 25 concurrent VUs
- `test-worker-graceful-shutdown`: SIGTERM triggers graceful shutdown with metric flush
- `test-worker-status-reporting`: Worker status hash updated every 5 seconds

#### 7.4 — Metric Aggregation Service

**What**: Service that consumes metric streams from all workers and aggregates them into the database.

**Design**:
```typescript
// packages/api/src/services/metric-aggregator.ts

export class MetricAggregator {
  constructor(config: {
    redisUrl: string;
    db: DrizzleDB;
    testRunId: string;
    workerCount: number;
  });

  // Start consuming from Redis Stream
  start(): Promise<void>;

  // Merge buckets from multiple workers for the same time window
  private mergeBuckets(buckets: MetricBucket[]): MetricBucket;

  // Write merged buckets to database
  private persistBucket(bucket: MetricBucket): Promise<void>;

  // Update test_runs.summary_metrics with running totals
  private updateSummary(): Promise<void>;

  // Stop consuming and flush
  stop(): Promise<void>;

  // Events:
  //   'bucket' (merged: MetricBucket) — for WebSocket streaming to UI
  //   'complete' — all workers finished
}
```

**Testing**:
- `test-aggregator-merge`: Two buckets for same endpoint same time window merged correctly (counts summed, percentiles approximated)
- `test-aggregator-persist`: Merged buckets written to metric_buckets table
- `test-aggregator-summary-update`: test_runs.summary_metrics updated after each merge cycle
- `test-aggregator-all-workers-complete`: 'complete' event emitted when all workers report completion
- `test-aggregator-worker-failure`: Partial results persisted when one worker fails

---

## Phase 8: Web Dashboard

### Purpose
Build the Next.js web dashboard for managing projects, viewing test results, and monitoring live test execution. At the end of Phase 8, users have a full GUI alternative to the CLI.

### Tasks

#### 8.1 — Dashboard Layout and Navigation

**What**: Implement the application shell, authentication flow, and project navigation.

**Design**:
```
Page structure:
/login                           — login form
/register                        — registration form
/dashboard                       — organization overview (recent runs, project list)
/projects/:slug                  — project detail (scenarios, runs, environments)
/projects/:slug/scenarios        — scenario list
/projects/:slug/scenarios/new    — create scenario (editor + AI generation)
/projects/:slug/runs             — test run history
/projects/:slug/settings         — project settings
/runs/:id                        — test run detail (metrics, analysis, traces)
/runs/:id/compare                — comparison view (current vs baseline)
/settings                        — organization settings, team management
```

Components:
- `AppShell`: sidebar navigation + header with org/project selector
- `ProjectCard`: project summary with last run status
- `RunStatusBadge`: color-coded status (green=passed, red=failed, blue=running, gray=pending)

**Testing**:
- `test-ui-login-flow`: Login form submits credentials and redirects to dashboard
- `test-ui-navigation`: Sidebar links navigate to correct pages
- `test-ui-project-list`: Dashboard displays project cards with last run status
- `test-ui-responsive`: Layout adapts to mobile viewport (< 768px)

#### 8.2 — Test Run Detail View with Real-Time Charts

**What**: Build the test run detail page with time-series charts, metrics table, and threshold results.

**Design**:
```
Run detail page sections:
1. Header: run status, duration, VU count, trigger context
2. Summary cards: total requests, error rate, avg latency, p95 latency, RPS
3. Time-series chart: latency percentiles over time (Recharts AreaChart)
4. Time-series chart: RPS and error rate over time
5. Time-series chart: Active VUs over time
6. Endpoint table: per-endpoint metrics sortable by any column
7. Threshold results: pass/fail for each threshold with actual vs expected
8. AI analysis: summary, findings, recommendations (if available)
```

Real-time updates via WebSocket for running tests:
```typescript
// packages/web/src/hooks/useTestRunMetrics.ts
export function useTestRunMetrics(runId: string): {
  summary: SummaryMetrics | null;
  buckets: MetricBucket[];
  status: TestRunStatus;
  isLive: boolean;
};
// Connects to ws://api/v1/runs/:runId/live
// Receives MetricBucket events and appends to chart data
```

**Testing**:
- `test-ui-run-detail`: Completed run displays all sections with correct data
- `test-ui-run-charts`: Latency chart renders with correct p50/p90/p95/p99 series
- `test-ui-run-live`: WebSocket connection receives metric updates for running test
- `test-ui-run-endpoints`: Endpoint table sorts correctly by p95 DESC
- `test-ui-run-thresholds`: Failed thresholds highlighted in red with actual value shown

#### 8.3 — Scenario Editor with AI Generation

**What**: Build the scenario management UI with a code editor and AI generation panel.

**Design**:
```
Scenario editor layout:
- Left panel: Monaco code editor with JavaScript/TypeScript syntax highlighting
- Right panel: AI generation controls
  - Source selector: OpenAPI file upload, HAR file upload, or natural language text area
  - Options: VU count, duration, think time, threshold generation toggle
  - "Generate" button → shows loading state → populates editor with generated script
  - Diff view: shows generated changes vs current script
- Bottom panel: validation output (syntax check, threshold parsing)
```

**Testing**:
- `test-ui-editor-syntax`: Monaco editor highlights JavaScript syntax correctly
- `test-ui-editor-save`: Save button persists script to API and increments version
- `test-ui-gen-openapi-upload`: File upload accepts .yaml/.json and triggers generation
- `test-ui-gen-har-upload`: File upload accepts .har and triggers generation
- `test-ui-gen-result`: Generated script appears in editor with diff highlighting

#### 8.4 — Comparison View

**What**: Build the run comparison page showing side-by-side metrics and regression highlights.

**Design**:
```
Comparison layout:
- Header: current run vs baseline run (selectable via dropdown)
- Overall verdict: REGRESSION / IMPROVEMENT / STABLE banner
- Per-endpoint table:
  - Endpoint | Current P95 | Baseline P95 | Change % | Status
  - Rows colored: red=regression, green=improvement, gray=stable
- Time-series overlay: current run and baseline on same chart
- AI regression analysis: findings and recommendations
```

**Testing**:
- `test-ui-compare-table`: Comparison table shows correct pctChange values
- `test-ui-compare-colors`: Regression rows are red, improvement rows are green
- `test-ui-compare-chart`: Overlay chart renders both runs with distinct colors
- `test-ui-compare-select-baseline`: Baseline selector shows recent runs for same scenario

---

## Phase 9: CI/CD Integration and Scheduling

### Purpose
Enable automated load testing in CI/CD pipelines and scheduled recurring tests. At the end of Phase 9, teams can add a single step to their GitHub Actions workflow that runs a load test and fails the build on regression.

### Tasks

#### 9.1 — GitHub Actions Integration

**What**: Create a GitHub Action that runs a load test and reports results as a PR check.

**Design**:
```yaml
# .github/actions/load-test/action.yml
name: 'Load Test'
description: 'Run a load test and report results'
inputs:
  api-url:
    description: 'Load testing platform API URL'
    required: true
  api-token:
    description: 'API authentication token'
    required: true
  scenario-id:
    description: 'Scenario ID to run'
    required: true
  environment:
    description: 'Environment name (staging, production)'
    required: false
  baseline:
    description: 'Baseline strategy: previous, specific run ID, or none'
    default: 'previous'
  fail-on-regression:
    description: 'Fail the step if regression detected'
    default: 'true'
outputs:
  run-id:
    description: 'The test run ID'
  status:
    description: 'Test result: passed, failed, regression'
  summary:
    description: 'AI-generated summary of results'
```

The action:
1. Triggers a test run via the platform API
2. Polls for completion (with timeout)
3. Fetches results and AI analysis
4. Posts a PR comment with summary, key metrics, and regression status
5. Sets exit code based on threshold results and regression detection

**Testing**:
- `test-action-trigger`: Action triggers a test run and receives run ID
- `test-action-poll`: Action polls until run completes (with 30-minute timeout)
- `test-action-report`: PR comment includes summary metrics and AI analysis
- `test-action-fail-regression`: Exit code 1 when regression detected and fail-on-regression=true
- `test-action-pass`: Exit code 0 when all thresholds pass and no regression

#### 9.2 — Schedule Management

**What**: Implement scheduled test execution with cron expressions.

**Design**:
```typescript
// packages/api/src/services/scheduler.ts

export class TestScheduler {
  constructor(config: { db: DrizzleDB; redisUrl: string });

  // Runs as a background process, checking for due schedules every 30 seconds
  start(): Promise<void>;
  stop(): Promise<void>;

  // Check for schedules where next_run_at <= now() AND enabled = true
  private checkDueSchedules(): Promise<void>;

  // Create a test run from schedule config
  private executeSchedule(schedule: Schedule): Promise<string>;

  // Update next_run_at based on cron expression
  private computeNextRun(schedule: Schedule): Date;
}

// API Routes:
// POST   /api/v1/projects/:projectId/schedules  — create schedule
// GET    /api/v1/projects/:projectId/schedules   — list schedules
// PUT    /api/v1/schedules/:id                   — update schedule
// DELETE /api/v1/schedules/:id                   — delete schedule
// POST   /api/v1/schedules/:id/trigger           — manually trigger scheduled run
```

**Testing**:
- `test-schedule-create`: Create a schedule with cron "0 2 * * *" computes correct next_run_at
- `test-schedule-trigger`: Due schedule creates a test run with correct configuration
- `test-schedule-next-run`: After execution, next_run_at advances to next cron occurrence
- `test-schedule-disabled`: Disabled schedule is not triggered even when due
- `test-schedule-manual-trigger`: POST /trigger creates an immediate run

#### 9.3 — API Token Management

**What**: Implement scoped API token creation and management for CI/CD authentication.

**Design**:
```typescript
// API Routes:
// POST   /api/v1/tokens            — create token (returns raw token ONCE)
// GET    /api/v1/tokens            — list tokens (prefix + metadata only)
// DELETE /api/v1/tokens/:id        — revoke token

interface CreateTokenRequest {
  name: string;
  scopes: string[];            // ['run:create', 'run:read', 'scenario:read']
  expiresIn?: string;          // '30d', '90d', '1y', 'never'
}

interface CreateTokenResponse {
  id: string;
  token: string;               // raw token, shown only once: lt_xxxxxxxxxxxx
  prefix: string;              // first 8 chars for identification
  name: string;
  scopes: string[];
  expiresAt: string | null;
}
```

Token format: `lt_` prefix + 40 hex characters. Stored as SHA-256 hash. Scopes enforced at middleware level.

**Testing**:
- `test-token-create`: Created token starts with `lt_` prefix and is 43 characters
- `test-token-auth`: API request with valid token in Authorization header succeeds
- `test-token-expired`: Expired token returns 401
- `test-token-scope-enforce`: Token with only `run:read` scope cannot create runs (403)
- `test-token-revoke`: Deleted token returns 401 on subsequent use
- `test-token-list`: List endpoint shows token prefix and name but NOT the raw token

---

## Phase 10: Cost Tracking and Reporting

### Purpose
Track infrastructure costs for each test run (Kubernetes compute, Lambda invocations, AI analysis tokens, data transfer). At the end of Phase 10, teams have per-test cost visibility — a feature no existing open-source tool provides.

### Tasks

#### 10.1 — Cost Collection

**What**: Collect cost data from Kubernetes pod resource usage, Lambda invocations, and AI API calls.

**Design**:
```typescript
// packages/api/src/services/cost-tracker.ts

export interface CostRate {
  // Kubernetes
  cpuCoreHourUsd: number;       // default $0.048 (on-demand)
  memoryGbHourUsd: number;      // default $0.005
  // Lambda
  lambdaRequestUsd: number;     // $0.0000002 per request
  lambdaGbSecondUsd: number;    // $0.0000166667
  // Data transfer
  dataTransferGbUsd: number;    // $0.09 per GB
  // AI (Claude Sonnet)
  aiInputTokenPer1kUsd: number; // $0.003
  aiOutputTokenPer1kUsd: number; // $0.015
}

export class CostTracker {
  constructor(config: { rates: CostRate; db: DrizzleDB });

  // Called when a test run completes
  computeAndStore(testRunId: string): Promise<RunCost>;

  // Aggregate costs for reporting
  getProjectCosts(projectId: string, dateRange: DateRange): Promise<CostSummary>;
  getOrganizationCosts(orgId: string, dateRange: DateRange): Promise<CostSummary>;
}

export interface CostSummary {
  totalUsd: number;
  breakdown: {
    compute: number;
    dataTransfer: number;
    aiAnalysis: number;
  };
  perRunAverage: number;
  runCount: number;
  period: DateRange;
}
```

**Testing**:
- `test-cost-kubernetes`: 4 pods x 2 CPU cores x 10 minutes = correct compute cost
- `test-cost-lambda`: 1000 invocations x 1GB x 900s = correct Lambda cost
- `test-cost-ai`: 50,000 prompt tokens + 10,000 completion tokens = correct AI cost
- `test-cost-aggregate`: Project cost summary correctly sums across all runs

#### 10.2 — Cost Dashboard

**What**: Add cost visualizations to the web dashboard.

**Design**:
```
Cost views:
- Run detail page: cost breakdown card showing compute, data transfer, AI costs
- Project settings: monthly cost trend chart (Recharts BarChart)
- Organization settings: cost-per-project breakdown table
```

**Testing**:
- `test-ui-cost-run`: Run detail shows cost breakdown with correct values
- `test-ui-cost-project`: Project page shows monthly cost trend chart
- `test-ui-cost-org`: Organization settings shows per-project cost table

---

## Phase 11: AWS Lambda Distributed Execution

### Purpose
Add serverless distributed execution via AWS Lambda as an alternative to Kubernetes. This enables teams without Kubernetes clusters to run distributed load tests. At the end of Phase 11, `load-test run --lambda --region us-east-1` scales out to Lambda functions.

### Tasks

#### 11.1 — Lambda Worker Function

**What**: Package the engine worker as an AWS Lambda function with appropriate memory and timeout configuration.

**Design**:
```typescript
// packages/engine/src/worker/lambda-handler.ts

export interface LambdaWorkerEvent {
  testRunId: string;
  workerIndex: number;
  totalWorkers: number;
  scenarioScript: string;
  vusAssigned: number;
  durationSeconds: number;
  stages: VUStage[];
  apiEndpoint: string;
  traceConfig?: TraceConfig;
  environment: Record<string, string>;
}

export interface LambdaWorkerResponse {
  status: 'completed' | 'failed';
  workerIndex: number;
  summary: SummaryMetrics;
  error?: string;
}

// Lambda handler
export async function handler(event: LambdaWorkerEvent): Promise<LambdaWorkerResponse>;
```

Lambda constraints:
- Memory: 1024 MB (configurable)
- Timeout: 15 minutes maximum (Lambda limit)
- Metrics: pushed to platform API via HTTP (no Redis dependency)
- Invocation: parallel via `lambda.invoke()` with InvocationType 'Event'

**Testing**:
- `test-lambda-handler`: Handler executes a 30-second test and returns valid response
- `test-lambda-metrics-push`: Metrics are POSTed to API endpoint during execution
- `test-lambda-timeout`: Function respects duration limit and completes gracefully
- `test-lambda-error-handling`: Function returns error response on script failure

#### 11.2 — Lambda Orchestrator

**What**: CLI and API integration for deploying and invoking Lambda workers.

**Design**:
```typescript
// packages/engine/src/worker/lambda-orchestrator.ts

export class LambdaOrchestrator {
  constructor(config: {
    region: string;
    functionName: string;
    apiEndpoint: string;
  });

  // Deploy or update the Lambda function
  deploy(imageUri: string): Promise<void>;

  // Execute distributed test via Lambda
  execute(config: {
    testRunId: string;
    scenario: string;
    targetVus: number;
    parallelism: number;
    stages: VUStage[];
  }): Promise<void>;
  // Invokes `parallelism` Lambda functions concurrently,
  // each assigned targetVus/parallelism VUs
}
```

**Testing**:
- `test-lambda-orch-invoke`: Orchestrator invokes 4 Lambda functions concurrently
- `test-lambda-orch-vu-split`: 1000 VUs split across 4 workers = 250 each
- `test-lambda-orch-aggregate`: Results from all workers aggregated into single summary

---

## Phase 12: Production Hardening and Documentation

### Purpose
Prepare the platform for production use: Helm chart, monitoring, security hardening, and comprehensive documentation. At the end of Phase 12, the platform is deployable to a production Kubernetes cluster with observability.

### Tasks

#### 12.1 — Helm Chart

**What**: Create a Helm chart for deploying the complete platform to Kubernetes.

**Design**:
```yaml
# helm/load-testing-platform/values.yaml
api:
  replicas: 2
  image: loadtest-platform/api:latest
  resources:
    requests: { cpu: 500m, memory: 512Mi }
    limits: { cpu: 2000m, memory: 2Gi }

web:
  replicas: 2
  image: loadtest-platform/web:latest

postgres:
  enabled: true                # set false to use external database
  persistence:
    size: 50Gi

redis:
  enabled: true
  persistence:
    size: 5Gi

operator:
  enabled: true
  image: loadtest-platform/operator:latest

ingress:
  enabled: true
  className: nginx
  hosts:
    - host: loadtest.example.com
```

**Testing**:
- `test-helm-template`: `helm template` renders valid Kubernetes manifests
- `test-helm-lint`: `helm lint` passes with zero warnings
- `test-helm-install`: Chart installs successfully to a test cluster
- `test-helm-upgrade`: Chart upgrades without downtime

#### 12.2 — Observability and Monitoring

**What**: Add health checks, Prometheus metrics, and structured logging to all services.

**Design**:
```typescript
// Health endpoints:
// GET /healthz              — liveness probe (always 200 if process is running)
// GET /readyz               — readiness probe (200 if DB and Redis connected)
// GET /metrics              — Prometheus metrics endpoint

// Prometheus metrics exposed:
// loadtest_api_request_duration_seconds (histogram) — API request latency
// loadtest_api_requests_total (counter) — total API requests by method, path, status
// loadtest_active_test_runs (gauge) — number of currently running tests
// loadtest_metric_buckets_ingested_total (counter) — metric buckets ingested
// loadtest_ai_analysis_duration_seconds (histogram) — AI analysis latency
// loadtest_ai_tokens_used_total (counter) — AI tokens consumed

// Structured logging via pino:
// { level, time, msg, requestId, organizationId, testRunId, ...context }
```

**Testing**:
- `test-health-liveness`: /healthz returns 200
- `test-health-readiness`: /readyz returns 200 when DB connected, 503 when not
- `test-metrics-endpoint`: /metrics returns valid Prometheus exposition format
- `test-logging-structured`: Log output is valid JSON with required fields

#### 12.3 — Security Hardening

**What**: Implement rate limiting, CORS, CSRF protection, and input sanitization.

**Design**:
- Rate limiting: 100 requests/minute per API token, 1000 requests/minute per organization
- CORS: configurable allowed origins via environment variable
- CSRF: double-submit cookie pattern for web UI
- Input sanitization: script content validated for dangerous patterns (filesystem access, network calls outside test scope)
- Secrets: environment variables and API tokens encrypted at rest in database
- RBAC: viewer cannot create/delete; member cannot modify organization settings; admin cannot transfer ownership

**Testing**:
- `test-rate-limit`: 101st request within 1 minute returns 429 Too Many Requests
- `test-cors`: Request from non-allowed origin returns no CORS headers
- `test-rbac-viewer`: Viewer role cannot POST to /runs (403)
- `test-rbac-member`: Member role can POST to /runs but cannot DELETE /projects (403)
- `test-script-sanitization`: Script containing `require('fs')` is rejected with warning

#### 12.4 — CLI Packaging and Distribution

**What**: Package the CLI as an npm package and standalone binary for distribution.

**Design**:
```
npm package: @loadtest/cli
  - Published to npm registry
  - Install: npm install -g @loadtest/cli
  - Binary name: load-test

Standalone binary (via pkg or bun compile):
  - Linux x64, Linux arm64, macOS x64, macOS arm64, Windows x64
  - Distributed via GitHub Releases
```

**Testing**:
- `test-cli-npm-install`: `npm install -g @loadtest/cli` installs successfully
- `test-cli-binary-run`: Standalone binary executes `load-test --version` correctly
- `test-cli-help`: `load-test --help` shows all commands with descriptions

---

## Phase Summary & Dependencies

```
Phase 1: Core Types, Database, Scaffold
   ↓
Phase 2: Test Execution Engine (Local)  ← depends on Phase 1
   ↓
Phase 3: API Server, Result Storage     ← depends on Phase 1, 2
   ↓
Phase 4: AI Scenario Generation         ← depends on Phase 1, 3
   ↓
Phase 5: AI Result Analysis             ← depends on Phase 3
   ↓
Phase 6: Trace Correlation              ← depends on Phase 2, 3
   ↓
Phase 7: Kubernetes Operator            ← depends on Phase 2, 3
   ↓
Phase 8: Web Dashboard                  ← depends on Phase 3, 5, 6
   ↓
Phase 9: CI/CD & Scheduling             ← depends on Phase 3, 5
   ↓
Phase 10: Cost Tracking                 ← depends on Phase 3, 7
   ↓
Phase 11: Lambda Execution              ← depends on Phase 2, 3
   ↓
Phase 12: Production Hardening          ← depends on all prior phases
```

Phases 4, 5, and 6 can be developed in parallel after Phase 3.
Phases 7 and 8 can be developed in parallel.
Phases 9, 10, and 11 can be developed in parallel after Phase 7.

---

## Definition of Done (per phase)

1. **All tasks implemented** — code compiles, lints, and passes type-checking
2. **All named test scenarios pass** — every test listed in each task's Testing section is green
3. **Integration tests pass** — cross-package interactions verified (e.g., CLI -> Engine -> Metrics)
4. **API documentation updated** — new endpoints documented with request/response examples
5. **Docker development environment works** — `docker compose up && pnpm dev` starts the full stack
6. **No regressions** — all tests from prior phases continue to pass
7. **Code reviewed** — no TODOs, no commented-out code, no hardcoded secrets
8. **Database migrations reversible** — `pnpm db:migrate:down` rolls back without data loss in dev
