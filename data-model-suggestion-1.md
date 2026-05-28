# Data Model Suggestion 1: Entity-Centric Normalized Relational

> Project: Load Testing Platform · Created: 2026-05-11

## Philosophy

This approach models the load testing domain as a set of well-defined, tightly related entities in third normal form (3NF). Every concept — projects, scenarios, test runs, workers, metrics, thresholds, AI analyses — gets its own table with explicit foreign key relationships. The schema is self-documenting: a new developer can read the DDL and understand the entire domain model.

Normalized relational design is the foundation of most mature SaaS platforms. It works particularly well when data integrity constraints are non-negotiable (e.g., a test run must always reference a valid scenario and project), when complex cross-entity queries are common (e.g., "show me all failed thresholds across all runs for this project in the last 30 days"), and when the domain is well-understood and unlikely to change radically in structure.

The trade-off is schema rigidity: adding a new protocol, a new metric type, or jurisdiction-specific fields requires DDL migrations. For a load testing platform where the core concepts (scenarios, runs, metrics, thresholds) are stable and well-defined by industry practice (ISTQB, ISO 25010), this rigidity is a feature, not a bug — it prevents ad-hoc data inconsistencies.

**Best for:** Teams that value data integrity, need complex cross-entity reporting, and operate in environments where schema stability is preferred over schema flexibility.

**Trade-offs:**
- (+) Strong referential integrity; prevents orphaned or inconsistent data
- (+) Excellent query flexibility via standard SQL JOINs
- (+) Self-documenting schema; easy to understand and audit
- (+) Mature tooling ecosystem (ORMs, migration tools, backup strategies)
- (-) Schema migrations required for new entity types or fields
- (-) Higher table count increases JOIN complexity for some queries
- (-) Metrics storage at row-per-sample level does not scale to billions of data points without partitioning
- (-) Less flexible for protocol-specific metadata that varies widely

---

## Standards Alignment

| Standard | How It's Used |
|----------|---------------|
| ISO/IEC 25010:2023 | Quality characteristics (time behaviour, resource utilization, capacity) modeled as threshold categories in `thresholds` table |
| OpenAPI 3.1 | `scenario_sources` table stores parsed OpenAPI spec metadata for AI scenario generation |
| W3C HAR Format | `scenario_sources` table stores HAR file references and parsed endpoint data |
| OpenTelemetry / W3C Trace Context | `trace_correlations` table links test request samples to distributed trace IDs (traceparent format) |
| Kubernetes CRD (k6 Operator pattern) | `workers` and `worker_assignments` tables model distributed pod-based execution |
| ISTQB CT-PT | Metric categories and threshold types align with ISTQB performance testing vocabulary |
| Core Web Vitals (W3C/Google) | LCP, INP, CLS stored as first-class metric types in `metric_samples` for browser-based VUs |

---

## Organization & Team Management

```sql
-- ============================================================
-- ORGANIZATION & TEAM MANAGEMENT
-- ============================================================

CREATE TABLE organizations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(255) NOT NULL,
    slug            VARCHAR(100) NOT NULL UNIQUE,
    plan            VARCHAR(50) NOT NULL DEFAULT 'free',  -- free, team, enterprise
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) NOT NULL UNIQUE,
    display_name    VARCHAR(255) NOT NULL,
    password_hash   VARCHAR(255),               -- NULL for SSO-only users
    auth_provider   VARCHAR(50) DEFAULT 'local', -- local, google, github, saml
    auth_provider_id VARCHAR(255),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE organization_members (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role            VARCHAR(50) NOT NULL DEFAULT 'member', -- owner, admin, member, viewer
    invited_at      TIMESTAMPTZ,
    joined_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, user_id)
);

CREATE INDEX idx_org_members_org ON organization_members(organization_id);
CREATE INDEX idx_org_members_user ON organization_members(user_id);
```

## Project Management

```sql
-- ============================================================
-- PROJECT MANAGEMENT
-- ============================================================

CREATE TABLE projects (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL,
    slug            VARCHAR(100) NOT NULL,
    description     TEXT,
    default_target_url VARCHAR(2048),           -- base URL for test endpoints
    created_by      UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, slug)
);

CREATE INDEX idx_projects_org ON projects(organization_id);

CREATE TABLE environments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name            VARCHAR(100) NOT NULL,      -- staging, production, dev
    base_url        VARCHAR(2048) NOT NULL,
    variables       JSONB DEFAULT '{}',         -- environment-specific key-value pairs
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, name)
);
```

## Scenario Management

```sql
-- ============================================================
-- SCENARIO MANAGEMENT
-- ============================================================

CREATE TABLE scenarios (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL,
    description     TEXT,
    script_language VARCHAR(20) NOT NULL DEFAULT 'javascript', -- javascript, typescript, yaml
    script_content  TEXT NOT NULL,              -- the actual test script source code
    script_hash     VARCHAR(64) NOT NULL,       -- SHA-256 for change detection
    version         INTEGER NOT NULL DEFAULT 1,
    protocol        VARCHAR(50) NOT NULL DEFAULT 'http', -- http, grpc, websocket, browser
    created_by      UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_scenarios_project ON scenarios(project_id);
CREATE INDEX idx_scenarios_protocol ON scenarios(protocol);

-- Tracks the source material used to generate a scenario (OpenAPI spec, HAR file, etc.)
CREATE TABLE scenario_sources (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scenario_id     UUID NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    source_type     VARCHAR(50) NOT NULL,       -- openapi_spec, har_file, natural_language, manual
    source_name     VARCHAR(255),               -- original filename or description
    source_content  TEXT,                        -- raw spec/HAR/prompt text
    parsed_endpoints INTEGER,                   -- number of endpoints extracted
    generation_model VARCHAR(100),              -- LLM model used for generation (e.g., claude-sonnet-4-20250514)
    generation_prompt TEXT,                     -- prompt used for AI generation
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_scenario_sources_scenario ON scenario_sources(scenario_id);

-- Scenario version history
CREATE TABLE scenario_versions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scenario_id     UUID NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    version         INTEGER NOT NULL,
    script_content  TEXT NOT NULL,
    script_hash     VARCHAR(64) NOT NULL,
    change_summary  TEXT,
    created_by      UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (scenario_id, version)
);
```

## Test Execution

```sql
-- ============================================================
-- TEST EXECUTION
-- ============================================================

CREATE TABLE test_runs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id),
    scenario_id     UUID NOT NULL REFERENCES scenarios(id),
    environment_id  UUID REFERENCES environments(id),
    
    -- Execution configuration
    status          VARCHAR(30) NOT NULL DEFAULT 'pending',
                    -- pending, initializing, running, stopping, completed, failed, cancelled
    duration_seconds INTEGER NOT NULL,          -- planned test duration
    ramp_up_seconds INTEGER DEFAULT 0,
    ramp_down_seconds INTEGER DEFAULT 0,
    target_vus      INTEGER NOT NULL,           -- target virtual user count
    
    -- Execution context
    execution_mode  VARCHAR(30) NOT NULL DEFAULT 'local',
                    -- local, kubernetes, lambda, cloud
    parallelism     INTEGER DEFAULT 1,          -- number of worker instances
    
    -- Timing
    scheduled_at    TIMESTAMPTZ,
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    
    -- Trigger
    triggered_by    VARCHAR(50) NOT NULL DEFAULT 'manual',
                    -- manual, ci_cd, scheduled, api
    triggered_by_user UUID REFERENCES users(id),
    ci_pipeline_url VARCHAR(2048),              -- link back to CI/CD pipeline
    ci_commit_sha   VARCHAR(40),
    
    -- Result summary (denormalized for list views)
    total_requests  BIGINT,
    total_errors    BIGINT,
    avg_response_ms DOUBLE PRECISION,
    p50_response_ms DOUBLE PRECISION,
    p90_response_ms DOUBLE PRECISION,
    p95_response_ms DOUBLE PRECISION,
    p99_response_ms DOUBLE PRECISION,
    max_response_ms DOUBLE PRECISION,
    requests_per_second DOUBLE PRECISION,
    pass            BOOLEAN,                    -- did all thresholds pass?
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_test_runs_project ON test_runs(project_id);
CREATE INDEX idx_test_runs_scenario ON test_runs(scenario_id);
CREATE INDEX idx_test_runs_status ON test_runs(status);
CREATE INDEX idx_test_runs_started ON test_runs(started_at DESC);
CREATE INDEX idx_test_runs_project_started ON test_runs(project_id, started_at DESC);
```

## Distributed Workers

```sql
-- ============================================================
-- DISTRIBUTED WORKERS
-- ============================================================

CREATE TABLE workers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    worker_index    INTEGER NOT NULL,           -- 0-based index within the run
    
    -- Kubernetes-specific
    pod_name        VARCHAR(255),
    pod_namespace   VARCHAR(255),
    node_name       VARCHAR(255),
    
    -- Lambda-specific
    lambda_request_id VARCHAR(255),
    lambda_region   VARCHAR(50),
    
    -- Status
    status          VARCHAR(30) NOT NULL DEFAULT 'pending',
                    -- pending, provisioning, ready, running, completed, failed
    vus_assigned    INTEGER NOT NULL,
    
    -- Timing
    provisioned_at  TIMESTAMPTZ,
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    
    -- Resource usage
    cpu_millicores  INTEGER,
    memory_mb       INTEGER,
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (test_run_id, worker_index)
);

CREATE INDEX idx_workers_test_run ON workers(test_run_id);
```

## Metrics & Results

```sql
-- ============================================================
-- METRICS & RESULTS
-- ============================================================

-- Per-endpoint aggregated metrics (computed at intervals during test run)
CREATE TABLE metric_buckets (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    worker_id       UUID REFERENCES workers(id),
    
    -- Time bucket
    bucket_start    TIMESTAMPTZ NOT NULL,
    bucket_duration_ms INTEGER NOT NULL DEFAULT 10000, -- 10-second buckets
    
    -- Endpoint identification
    method          VARCHAR(10),                -- GET, POST, PUT, DELETE, etc.
    url_pattern     VARCHAR(2048),              -- URL with path parameters normalized
    status_code     SMALLINT,
    protocol        VARCHAR(20) DEFAULT 'http', -- http, grpc, websocket, browser
    scenario_group  VARCHAR(255),               -- k6-style group name
    
    -- Aggregated metrics
    request_count   INTEGER NOT NULL DEFAULT 0,
    error_count     INTEGER NOT NULL DEFAULT 0,
    
    -- Latency distribution (HDR histogram-compatible)
    min_ms          DOUBLE PRECISION,
    max_ms          DOUBLE PRECISION,
    avg_ms          DOUBLE PRECISION,
    median_ms       DOUBLE PRECISION,
    p90_ms          DOUBLE PRECISION,
    p95_ms          DOUBLE PRECISION,
    p99_ms          DOUBLE PRECISION,
    stddev_ms       DOUBLE PRECISION,
    
    -- Throughput
    bytes_sent      BIGINT DEFAULT 0,
    bytes_received  BIGINT DEFAULT 0,
    
    -- Connection metrics
    tls_handshake_ms DOUBLE PRECISION,
    tcp_connect_ms  DOUBLE PRECISION,
    dns_lookup_ms   DOUBLE PRECISION,
    ttfb_ms         DOUBLE PRECISION,           -- time to first byte
    
    -- Browser metrics (Core Web Vitals, NULL for non-browser tests)
    lcp_ms          DOUBLE PRECISION,           -- Largest Contentful Paint
    inp_ms          DOUBLE PRECISION,           -- Interaction to Next Paint
    cls             DOUBLE PRECISION,           -- Cumulative Layout Shift
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_metric_buckets_run ON metric_buckets(test_run_id);
CREATE INDEX idx_metric_buckets_run_time ON metric_buckets(test_run_id, bucket_start);
CREATE INDEX idx_metric_buckets_endpoint ON metric_buckets(test_run_id, method, url_pattern);

-- Virtual User count over time (for ramp-up/ramp-down visualization)
CREATE TABLE vu_snapshots (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    worker_id       UUID REFERENCES workers(id),
    recorded_at     TIMESTAMPTZ NOT NULL,
    active_vus      INTEGER NOT NULL,
    iteration_count BIGINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_vu_snapshots_run ON vu_snapshots(test_run_id, recorded_at);
```

## Thresholds & Assertions

```sql
-- ============================================================
-- THRESHOLDS & ASSERTIONS
-- ============================================================

CREATE TABLE thresholds (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scenario_id     UUID NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    
    -- What to measure
    metric_name     VARCHAR(100) NOT NULL,      -- http_req_duration, http_req_failed, etc.
    metric_selector VARCHAR(255),               -- optional: {method:POST, url:/api/checkout}
    
    -- Threshold definition (ISO 25010 quality characteristic alignment)
    quality_characteristic VARCHAR(50),         -- time_behaviour, resource_utilization, capacity
    aggregation     VARCHAR(20) NOT NULL,       -- p50, p90, p95, p99, avg, max, rate, count
    operator        VARCHAR(5) NOT NULL,        -- <, <=, >, >=, ==
    value           DOUBLE PRECISION NOT NULL,  -- threshold value (ms for latency, ratio for rates)
    
    abort_on_fail   BOOLEAN DEFAULT FALSE,      -- stop test if threshold breached
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_thresholds_scenario ON thresholds(scenario_id);

CREATE TABLE threshold_results (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    threshold_id    UUID NOT NULL REFERENCES thresholds(id),
    passed          BOOLEAN NOT NULL,
    actual_value    DOUBLE PRECISION NOT NULL,
    evaluated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_threshold_results_run ON threshold_results(test_run_id);
```

## Trace Correlation

```sql
-- ============================================================
-- TRACE CORRELATION (OpenTelemetry)
-- ============================================================

CREATE TABLE trace_correlations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    
    -- Request identification
    method          VARCHAR(10) NOT NULL,
    url             VARCHAR(2048) NOT NULL,
    status_code     SMALLINT,
    response_time_ms DOUBLE PRECISION NOT NULL,
    
    -- W3C Trace Context (traceparent header fields)
    trace_id        VARCHAR(32) NOT NULL,       -- 16-byte hex-encoded trace ID
    span_id         VARCHAR(16) NOT NULL,       -- 8-byte hex-encoded span ID
    trace_flags     SMALLINT DEFAULT 1,         -- sampling flag
    
    -- Bottleneck attribution (populated by AI analysis)
    bottleneck_service VARCHAR(255),
    bottleneck_operation VARCHAR(255),
    bottleneck_duration_ms DOUBLE PRECISION,
    
    sampled_at      TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_trace_corr_run ON trace_correlations(test_run_id);
CREATE INDEX idx_trace_corr_trace ON trace_correlations(trace_id);
CREATE INDEX idx_trace_corr_response ON trace_correlations(test_run_id, response_time_ms DESC);
```

## AI Analysis

```sql
-- ============================================================
-- AI ANALYSIS
-- ============================================================

CREATE TABLE ai_analyses (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    
    analysis_type   VARCHAR(50) NOT NULL,       -- summary, bottleneck, regression, capacity_plan
    model_id        VARCHAR(100) NOT NULL,      -- e.g., claude-sonnet-4-20250514
    prompt_tokens   INTEGER,
    completion_tokens INTEGER,
    
    -- Analysis output
    summary         TEXT NOT NULL,               -- plain-language analysis
    severity        VARCHAR(20),                 -- info, warning, critical
    
    -- Structured findings
    findings_count  INTEGER DEFAULT 0,
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_analyses_run ON ai_analyses(test_run_id);
CREATE INDEX idx_ai_analyses_type ON ai_analyses(test_run_id, analysis_type);

CREATE TABLE ai_findings (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id     UUID NOT NULL REFERENCES ai_analyses(id) ON DELETE CASCADE,
    
    finding_type    VARCHAR(50) NOT NULL,       -- bottleneck, regression, anomaly, recommendation
    severity        VARCHAR(20) NOT NULL,       -- info, warning, critical
    title           VARCHAR(255) NOT NULL,
    description     TEXT NOT NULL,
    
    -- Affected endpoint
    method          VARCHAR(10),
    url_pattern     VARCHAR(2048),
    
    -- Recommendation
    recommendation  TEXT,
    confidence      DOUBLE PRECISION,           -- 0.0 to 1.0
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_findings_analysis ON ai_findings(analysis_id);
```

## Scheduling & CI/CD Integration

```sql
-- ============================================================
-- SCHEDULING & CI/CD
-- ============================================================

CREATE TABLE schedules (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    scenario_id     UUID NOT NULL REFERENCES scenarios(id),
    environment_id  UUID REFERENCES environments(id),
    
    name            VARCHAR(255) NOT NULL,
    cron_expression VARCHAR(100) NOT NULL,      -- standard cron (e.g., "0 2 * * *")
    timezone        VARCHAR(50) NOT NULL DEFAULT 'UTC',
    enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    
    -- Run configuration
    duration_seconds INTEGER NOT NULL,
    target_vus      INTEGER NOT NULL,
    execution_mode  VARCHAR(30) NOT NULL DEFAULT 'kubernetes',
    parallelism     INTEGER DEFAULT 1,
    
    last_run_at     TIMESTAMPTZ,
    next_run_at     TIMESTAMPTZ,
    
    created_by      UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_schedules_project ON schedules(project_id);
CREATE INDEX idx_schedules_next_run ON schedules(next_run_at) WHERE enabled = TRUE;

-- API tokens for CI/CD and programmatic access
CREATE TABLE api_tokens (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id),
    name            VARCHAR(255) NOT NULL,
    token_hash      VARCHAR(64) NOT NULL UNIQUE, -- SHA-256 of the token
    token_prefix    VARCHAR(8) NOT NULL,          -- first 8 chars for identification
    scopes          VARCHAR(255)[] NOT NULL,      -- ['run:create', 'run:read', 'project:read']
    expires_at      TIMESTAMPTZ,
    last_used_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_api_tokens_hash ON api_tokens(token_hash);
CREATE INDEX idx_api_tokens_org ON api_tokens(organization_id);
```

## Cost Tracking

```sql
-- ============================================================
-- COST TRACKING
-- ============================================================

CREATE TABLE run_costs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    
    -- Compute
    compute_type    VARCHAR(50) NOT NULL,       -- kubernetes_pod, lambda_invocation, local
    compute_seconds DOUBLE PRECISION NOT NULL,
    compute_cost_usd DOUBLE PRECISION,
    
    -- Data transfer
    data_transfer_gb DOUBLE PRECISION DEFAULT 0,
    data_transfer_cost_usd DOUBLE PRECISION DEFAULT 0,
    
    -- AI analysis
    ai_prompt_tokens INTEGER DEFAULT 0,
    ai_completion_tokens INTEGER DEFAULT 0,
    ai_cost_usd     DOUBLE PRECISION DEFAULT 0,
    
    total_cost_usd  DOUBLE PRECISION GENERATED ALWAYS AS (
        COALESCE(compute_cost_usd, 0) + 
        COALESCE(data_transfer_cost_usd, 0) + 
        COALESCE(ai_cost_usd, 0)
    ) STORED,
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_run_costs_run ON run_costs(test_run_id);
```

---

## Table Count Summary

| Category | Tables | Notes |
|----------|--------|-------|
| Organization & Team | 3 | organizations, users, organization_members |
| Project Management | 2 | projects, environments |
| Scenario Management | 3 | scenarios, scenario_sources, scenario_versions |
| Test Execution | 2 | test_runs, workers |
| Metrics & Results | 2 | metric_buckets, vu_snapshots |
| Thresholds | 2 | thresholds, threshold_results |
| Trace Correlation | 1 | trace_correlations |
| AI Analysis | 2 | ai_analyses, ai_findings |
| Scheduling & Auth | 2 | schedules, api_tokens |
| Cost Tracking | 1 | run_costs |
| **Total** | **20** | |

---

## Key Design Decisions

1. **UUID primary keys throughout** — enables distributed ID generation across workers without coordination; standard for modern SaaS.

2. **Denormalized summary metrics on `test_runs`** — the p50/p90/p95/p99 fields on the test_runs table duplicate data from metric_buckets, but they eliminate expensive aggregation queries for list views and CI/CD pass/fail checks.

3. **10-second metric buckets rather than raw samples** — storing every individual HTTP request at high concurrency (e.g., 10,000 RPS) produces 600,000 rows per minute. Pre-aggregating into 10-second buckets reduces this to ~6 rows per endpoint per minute while preserving percentile accuracy via HDR histogram values.

4. **Separate `scenario_sources` table** — decouples the "how this scenario was created" (OpenAPI spec, HAR file, natural language prompt) from the scenario itself, enabling multiple generation attempts and source tracking for AI-generated scenarios.

5. **ISO 25010 quality characteristic alignment in thresholds** — each threshold can optionally be tagged with its ISO 25010 quality characteristic (time_behaviour, resource_utilization, capacity), enabling standards-compliant reporting.

6. **W3C Trace Context fields stored directly** — rather than storing a full traceparent header string, the schema stores trace_id and span_id as separate indexed columns, enabling efficient JOIN queries against external trace backends.

7. **AI analysis as a first-class entity** — `ai_analyses` and `ai_findings` are separate from the metrics tables, modeling the AI output as an interpretation layer over raw data rather than mixing AI-generated insights with measured data.

8. **Cost tracking per run** — `run_costs` tracks compute, data transfer, and AI analysis costs separately with a generated column for total, enabling cost-per-test visibility that no existing open-source tool provides.

9. **Multi-tenant via organization_id foreign keys** — standard shared-table multi-tenancy with RBAC through `organization_members.role`. Row-Level Security (RLS) policies can be layered on top for defense-in-depth isolation.

10. **Execution mode abstraction** — `test_runs.execution_mode` and the `workers` table abstract over Kubernetes pods, Lambda functions, and local execution using a common structure, avoiding mode-specific tables.
