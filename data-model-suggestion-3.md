# Data Model Suggestion 3: Hybrid Relational + JSONB

> Project: Load Testing Platform · Created: 2026-05-11

## Philosophy

This approach uses a relational backbone for core entities and relationships, with JSONB columns for variable, protocol-specific, and extensible data. The relational structure handles the things that are universal to every load test (runs, scenarios, metrics, thresholds), while JSONB handles the things that vary by protocol (HTTP vs. gRPC vs. WebSocket vs. browser), by execution mode (Kubernetes vs. Lambda vs. local), and by integration (different observability backends, CI/CD systems, and AI models).

The hybrid pattern is battle-tested in platforms like GitLab (which uses PostgreSQL JSONB extensively for CI pipeline metadata), Stripe (JSONB for payment method-specific fields), and Notion (JSONB for block content). It excels when the domain has a stable core structure but significant variability at the edges — exactly the situation for a load testing platform that must support multiple protocols, multiple execution backends, multiple observability integrations, and AI-generated content of varying structure.

The key insight is that not all data deserves its own column. HTTP-specific fields (status codes, TLS handshake timing) are irrelevant for gRPC tests. Kubernetes-specific fields (pod names, node affinity) are irrelevant for Lambda execution. Rather than NULL-heavy wide tables or a proliferation of subtype tables, JSONB columns absorb this variability while the relational core maintains referential integrity and enables efficient JOIN queries.

**Best for:** Rapid MVP development, multi-protocol platforms where protocol-specific metadata varies widely, teams that want relational integrity for core data but flexibility for edge cases, and platforms that integrate with many external systems.

**Trade-offs:**
- (+) Fast to develop; new protocol support requires no DDL migration
- (+) Relational integrity for core relationships; JSONB flexibility for variable fields
- (+) PostgreSQL GIN indexes on JSONB enable efficient containment queries
- (+) Fewer tables than fully normalized model; simpler mental model
- (+) Easy to evolve: add fields to JSONB without deployment coordination
- (-) JSONB fields are not self-documenting in the DDL; requires separate documentation
- (-) No foreign key enforcement within JSONB; referential integrity is application-level
- (-) JSONB query syntax is less intuitive than standard SQL column access
- (-) JSONB indexes (GIN) are larger and slower to update than B-tree indexes
- (-) Type safety within JSONB is application-enforced, not database-enforced

---

## Standards Alignment

| Standard | How It's Used |
|----------|---------------|
| ISO/IEC 25010:2023 | Quality characteristics stored as structured tags in threshold JSONB config |
| OpenAPI 3.1 | Full OpenAPI spec document stored in `scenario_sources.source_data` JSONB for AI scenario generation |
| W3C HAR Format | HAR file entries stored as JSONB arrays in `scenario_sources.source_data` |
| OpenTelemetry | Trace context fields stored in `metric_samples.trace_context` JSONB, following OTLP attribute conventions |
| Kubernetes CRD | Worker pod spec stored in `workers.runtime_config` JSONB, mirroring k6 TestRun CRD structure |
| Core Web Vitals | Browser metrics stored in `metric_samples.browser_metrics` JSONB with LCP/INP/CLS fields |
| JSON Schema | JSONB column schemas documented via JSON Schema definitions in application code |

---

## Organization & Identity

```sql
-- ============================================================
-- ORGANIZATION & IDENTITY
-- ============================================================

CREATE TABLE organizations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(255) NOT NULL,
    slug            VARCHAR(100) NOT NULL UNIQUE,
    settings        JSONB NOT NULL DEFAULT '{}',
    -- settings example:
    -- {
    --   "plan": "team",
    --   "limits": { "max_vus": 10000, "max_parallel_runs": 5 },
    --   "integrations": {
    --     "slack_webhook": "https://hooks.slack.com/...",
    --     "pagerduty_key": "...",
    --     "default_ai_model": "claude-sonnet-4-20250514"
    --   },
    --   "billing": { "stripe_customer_id": "cus_..." }
    -- }
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) NOT NULL UNIQUE,
    display_name    VARCHAR(255) NOT NULL,
    password_hash   VARCHAR(255),
    auth_config     JSONB NOT NULL DEFAULT '{}',
    -- auth_config example:
    -- {
    --   "provider": "github",
    --   "provider_id": "12345",
    --   "mfa_enabled": true,
    --   "mfa_method": "totp"
    -- }
    preferences     JSONB NOT NULL DEFAULT '{}',
    -- preferences example:
    -- {
    --   "theme": "dark",
    --   "timezone": "America/New_York",
    --   "default_project_id": "..."
    -- }
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE organization_members (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role            VARCHAR(50) NOT NULL DEFAULT 'member',
    permissions     JSONB NOT NULL DEFAULT '[]',
    -- permissions example (for fine-grained beyond role):
    -- ["run:create", "scenario:edit", "settings:view"]
    joined_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, user_id)
);

CREATE INDEX idx_org_members_org ON organization_members(organization_id);
CREATE INDEX idx_org_members_user ON organization_members(user_id);
```

## Projects & Environments

```sql
-- ============================================================
-- PROJECTS & ENVIRONMENTS
-- ============================================================

CREATE TABLE projects (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL,
    slug            VARCHAR(100) NOT NULL,
    description     TEXT,
    
    -- Flexible project-level configuration
    config          JSONB NOT NULL DEFAULT '{}',
    -- config example:
    -- {
    --   "default_target_url": "https://api.example.com",
    --   "default_execution_mode": "kubernetes",
    --   "default_parallelism": 4,
    --   "notifications": {
    --     "on_failure": ["slack", "email"],
    --     "on_regression": ["pagerduty"]
    --   },
    --   "observability": {
    --     "trace_backend": "tempo",
    --     "trace_endpoint": "http://tempo:4317",
    --     "metrics_push_url": "http://prometheus:9090/api/v1/write"
    --   },
    --   "ai": {
    --     "auto_analyze": true,
    --     "model": "claude-sonnet-4-20250514",
    --     "analysis_types": ["summary", "bottleneck", "regression"]
    --   }
    -- }
    
    created_by      UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, slug)
);

CREATE INDEX idx_projects_org ON projects(organization_id);

CREATE TABLE environments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name            VARCHAR(100) NOT NULL,
    base_url        VARCHAR(2048) NOT NULL,
    config          JSONB NOT NULL DEFAULT '{}',
    -- config example:
    -- {
    --   "variables": { "API_KEY": "***", "REGION": "us-east-1" },
    --   "headers": { "X-Custom-Header": "test-env" },
    --   "tls": { "skip_verify": false, "client_cert_path": "/certs/client.pem" }
    -- }
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, name)
);
```

## Scenarios

```sql
-- ============================================================
-- SCENARIOS
-- ============================================================

CREATE TABLE scenarios (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL,
    description     TEXT,
    
    -- Script definition
    script_language VARCHAR(20) NOT NULL DEFAULT 'javascript',
    script_content  TEXT NOT NULL,
    script_hash     VARCHAR(64) NOT NULL,
    version         INTEGER NOT NULL DEFAULT 1,
    
    -- Protocol-specific configuration in JSONB
    protocol        VARCHAR(50) NOT NULL DEFAULT 'http',
    protocol_config JSONB NOT NULL DEFAULT '{}',
    -- HTTP example:
    -- {
    --   "follow_redirects": true,
    --   "max_redirects": 5,
    --   "timeout_ms": 30000,
    --   "user_agent": "LoadTestPlatform/1.0"
    -- }
    -- gRPC example:
    -- {
    --   "proto_file": "service.proto",
    --   "service": "checkout.CheckoutService",
    --   "methods": ["PlaceOrder", "GetOrder"],
    --   "reflection": true,
    --   "tls": true
    -- }
    -- WebSocket example:
    -- {
    --   "subprotocol": "graphql-ws",
    --   "ping_interval_ms": 30000,
    --   "max_message_size_kb": 256
    -- }
    -- Browser example:
    -- {
    --   "browser": "chromium",
    --   "headless": true,
    --   "viewport": { "width": 1920, "height": 1080 },
    --   "core_web_vitals": true
    -- }
    
    -- AI generation provenance
    generation_info JSONB,
    -- generation_info example:
    -- {
    --   "source_type": "openapi_spec",
    --   "model_id": "claude-sonnet-4-20250514",
    --   "prompt": "Generate a checkout flow load test...",
    --   "source_endpoints": 12,
    --   "generated_journeys": 3,
    --   "confidence": 0.87
    -- }
    
    created_by      UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_scenarios_project ON scenarios(project_id);
CREATE INDEX idx_scenarios_protocol ON scenarios(protocol);
-- GIN index for JSONB queries like: WHERE generation_info @> '{"source_type": "openapi_spec"}'
CREATE INDEX idx_scenarios_gen_info ON scenarios USING GIN (generation_info jsonb_path_ops);

-- Source files (OpenAPI specs, HAR captures) stored separately due to size
CREATE TABLE scenario_sources (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scenario_id     UUID NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    source_type     VARCHAR(50) NOT NULL,       -- openapi_spec, har_file, proto_file
    filename        VARCHAR(255),
    content_type    VARCHAR(100),               -- application/json, application/x-yaml, etc.
    source_data     JSONB,                      -- parsed spec/HAR as JSONB (for structured sources)
    source_raw      TEXT,                       -- raw text (for proto files, YAML specs)
    file_hash       VARCHAR(64),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_scenario_sources_scenario ON scenario_sources(scenario_id);
```

## Test Runs

```sql
-- ============================================================
-- TEST RUNS
-- ============================================================

CREATE TABLE test_runs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id),
    scenario_id     UUID NOT NULL REFERENCES scenarios(id),
    environment_id  UUID REFERENCES environments(id),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    
    -- Core fields (relational — always present, always queried)
    status          VARCHAR(30) NOT NULL DEFAULT 'pending',
    duration_seconds INTEGER NOT NULL,
    target_vus      INTEGER NOT NULL,
    execution_mode  VARCHAR(30) NOT NULL DEFAULT 'local',
    parallelism     INTEGER DEFAULT 1,
    
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    pass            BOOLEAN,
    
    -- Execution-mode-specific configuration in JSONB
    execution_config JSONB NOT NULL DEFAULT '{}',
    -- Kubernetes example:
    -- {
    --   "namespace": "load-tests",
    --   "node_selector": { "workload": "load-test" },
    --   "resource_limits": { "cpu": "2000m", "memory": "4Gi" },
    --   "service_account": "load-test-runner",
    --   "image": "loadtest-platform/runner:v1.2.0",
    --   "tolerations": [{ "key": "dedicated", "value": "load-test" }]
    -- }
    -- Lambda example:
    -- {
    --   "region": "us-east-1",
    --   "function_memory_mb": 1024,
    --   "timeout_seconds": 900,
    --   "vpc_config": { "subnet_ids": [...], "security_group_ids": [...] }
    -- }
    -- Local example:
    -- {
    --   "hostname": "dev-laptop",
    --   "os": "darwin",
    --   "cpu_cores": 8,
    --   "memory_gb": 16
    -- }
    
    -- Trigger context in JSONB (varies by trigger type)
    trigger_context JSONB NOT NULL DEFAULT '{}',
    -- CI/CD example:
    -- {
    --   "type": "ci_cd",
    --   "user_id": "...",
    --   "pipeline_url": "https://github.com/org/repo/actions/runs/12345",
    --   "commit_sha": "abc123",
    --   "branch": "main",
    --   "pr_number": 42,
    --   "provider": "github_actions"
    -- }
    -- Scheduled example:
    -- {
    --   "type": "scheduled",
    --   "schedule_id": "...",
    --   "cron": "0 2 * * *"
    -- }
    
    -- Denormalized summary metrics (updated when run completes)
    summary_metrics JSONB,
    -- summary_metrics example:
    -- {
    --   "total_requests": 450000,
    --   "total_errors": 123,
    --   "error_rate": 0.000273,
    --   "rps": 750.0,
    --   "latency": {
    --     "avg_ms": 85.2,
    --     "p50_ms": 72.0,
    --     "p90_ms": 145.0,
    --     "p95_ms": 210.0,
    --     "p99_ms": 480.0,
    --     "max_ms": 2340.0
    --   },
    --   "data_transfer": {
    --     "sent_bytes": 1073741824,
    --     "received_bytes": 5368709120
    --   },
    --   "duration_actual_seconds": 602,
    --   "peak_vus": 500
    -- }
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_runs_project ON test_runs(project_id, started_at DESC);
CREATE INDEX idx_runs_org ON test_runs(organization_id);
CREATE INDEX idx_runs_status ON test_runs(status);
CREATE INDEX idx_runs_scenario ON test_runs(scenario_id);
-- GIN index for JSONB queries: find all CI/CD-triggered runs for a branch
CREATE INDEX idx_runs_trigger ON test_runs USING GIN (trigger_context jsonb_path_ops);
```

## Workers

```sql
-- ============================================================
-- WORKERS
-- ============================================================

CREATE TABLE workers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    worker_index    INTEGER NOT NULL,
    status          VARCHAR(30) NOT NULL DEFAULT 'pending',
    vus_assigned    INTEGER NOT NULL,
    
    -- Runtime-specific details in JSONB (varies by execution mode)
    runtime_config  JSONB NOT NULL DEFAULT '{}',
    -- Kubernetes example:
    -- {
    --   "pod_name": "lt-run-abc-worker-0",
    --   "pod_namespace": "load-tests",
    --   "node_name": "worker-node-3",
    --   "pod_ip": "10.244.1.15",
    --   "container_id": "docker://abc123..."
    -- }
    -- Lambda example:
    -- {
    --   "request_id": "abc-123-def",
    --   "region": "us-east-1",
    --   "function_arn": "arn:aws:lambda:...",
    --   "log_stream": "/aws/lambda/..."
    -- }
    
    -- Resource usage snapshots in JSONB
    resource_usage  JSONB,
    -- {
    --   "cpu_millicores": 1200,
    --   "memory_mb": 2048,
    --   "network_rx_bytes": 1048576,
    --   "network_tx_bytes": 524288,
    --   "last_updated": "2026-05-11T10:05:00Z"
    -- }
    
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    error_message   TEXT,
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (test_run_id, worker_index)
);

CREATE INDEX idx_workers_run ON workers(test_run_id);
```

## Metrics

```sql
-- ============================================================
-- METRICS (bucketed time series)
-- ============================================================

CREATE TABLE metric_buckets (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    
    -- Time bucket
    bucket_start    TIMESTAMPTZ NOT NULL,
    bucket_seconds  INTEGER NOT NULL DEFAULT 10,
    
    -- Endpoint identification (relational — always queried)
    method          VARCHAR(10),
    url_pattern     VARCHAR(2048),
    status_code     SMALLINT,
    protocol        VARCHAR(20) DEFAULT 'http',
    
    -- Core metrics (relational — always aggregated)
    request_count   INTEGER NOT NULL DEFAULT 0,
    error_count     INTEGER NOT NULL DEFAULT 0,
    avg_ms          DOUBLE PRECISION,
    p50_ms          DOUBLE PRECISION,
    p90_ms          DOUBLE PRECISION,
    p95_ms          DOUBLE PRECISION,
    p99_ms          DOUBLE PRECISION,
    min_ms          DOUBLE PRECISION,
    max_ms          DOUBLE PRECISION,
    
    -- Protocol-specific metrics in JSONB
    protocol_metrics JSONB,
    -- HTTP example:
    -- {
    --   "ttfb_ms": 45.2,
    --   "dns_lookup_ms": 2.1,
    --   "tcp_connect_ms": 8.5,
    --   "tls_handshake_ms": 15.3,
    --   "content_download_ms": 22.0,
    --   "bytes_sent": 102400,
    --   "bytes_received": 512000,
    --   "connection_reuse_rate": 0.85
    -- }
    -- gRPC example:
    -- {
    --   "stream_messages_sent": 150,
    --   "stream_messages_received": 150,
    --   "compression_ratio": 0.72,
    --   "metadata_size_bytes": 256
    -- }
    -- Browser example (Core Web Vitals):
    -- {
    --   "lcp_ms": 1850.0,
    --   "inp_ms": 120.0,
    --   "cls": 0.05,
    --   "fcp_ms": 800.0,
    --   "dom_content_loaded_ms": 1200.0,
    --   "dom_interactive_ms": 1050.0,
    --   "js_heap_mb": 45.2
    -- }
    
    -- Active VU count at this bucket
    active_vus      INTEGER,
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_metrics_run_time ON metric_buckets(test_run_id, bucket_start);
CREATE INDEX idx_metrics_endpoint ON metric_buckets(test_run_id, method, url_pattern);
-- GIN index for protocol-specific queries
CREATE INDEX idx_metrics_protocol ON metric_buckets USING GIN (protocol_metrics jsonb_path_ops);
```

## Thresholds

```sql
-- ============================================================
-- THRESHOLDS
-- ============================================================

CREATE TABLE thresholds (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scenario_id     UUID NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    
    metric_name     VARCHAR(100) NOT NULL,
    aggregation     VARCHAR(20) NOT NULL,
    operator        VARCHAR(5) NOT NULL,
    value           DOUBLE PRECISION NOT NULL,
    abort_on_fail   BOOLEAN DEFAULT FALSE,
    
    -- Flexible threshold configuration
    config          JSONB NOT NULL DEFAULT '{}',
    -- config example:
    -- {
    --   "metric_selector": { "method": "POST", "url": "/api/checkout" },
    --   "quality_characteristic": "time_behaviour",
    --   "description": "Checkout P95 must be under 500ms (ISO 25010 time behaviour)",
    --   "slo_reference": "SLO-checkout-latency",
    --   "grace_period_seconds": 30,
    --   "evaluation_window_seconds": 60
    -- }
    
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
-- TRACE CORRELATION
-- ============================================================

CREATE TABLE trace_samples (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    
    -- Core identification (relational)
    method          VARCHAR(10) NOT NULL,
    url             VARCHAR(2048) NOT NULL,
    response_time_ms DOUBLE PRECISION NOT NULL,
    sampled_at      TIMESTAMPTZ NOT NULL,
    
    -- Trace context and attribution in JSONB
    trace_context   JSONB NOT NULL,
    -- trace_context example (W3C Trace Context + OTel attributes):
    -- {
    --   "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736",
    --   "span_id": "00f067aa0ba902b7",
    --   "trace_flags": 1,
    --   "attributes": {
    --     "http.method": "POST",
    --     "http.status_code": 200,
    --     "http.url": "https://api.example.com/checkout"
    --   },
    --   "bottleneck": {
    --     "service": "payment-service",
    --     "operation": "processPayment",
    --     "duration_ms": 340.0,
    --     "root_cause": "connection_pool_exhaustion"
    --   }
    -- }
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_traces_run ON trace_samples(test_run_id);
CREATE INDEX idx_traces_response ON trace_samples(test_run_id, response_time_ms DESC);
-- GIN index for trace ID lookups
CREATE INDEX idx_traces_context ON trace_samples USING GIN (trace_context jsonb_path_ops);
```

## AI Analysis

```sql
-- ============================================================
-- AI ANALYSIS
-- ============================================================

CREATE TABLE ai_analyses (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    analysis_type   VARCHAR(50) NOT NULL,
    
    -- AI model and token usage (relational — always present)
    model_id        VARCHAR(100) NOT NULL,
    prompt_tokens   INTEGER,
    completion_tokens INTEGER,
    
    -- Analysis output in JSONB (structure varies by analysis type)
    output          JSONB NOT NULL,
    -- Summary analysis example:
    -- {
    --   "summary": "Your checkout API handled 500 VUs well at P50 (72ms)...",
    --   "severity": "warning",
    --   "findings": [
    --     {
    --       "type": "bottleneck",
    --       "severity": "warning",
    --       "title": "Payment service latency increases under load",
    --       "description": "P99 latency for POST /api/payment grew from 120ms to 480ms...",
    --       "affected_endpoint": { "method": "POST", "url": "/api/payment" },
    --       "recommendation": "Increase payment-service connection pool size from 10 to 50",
    --       "confidence": 0.82
    --     },
    --     {
    --       "type": "regression",
    --       "severity": "critical",
    --       "title": "Product listing 35% slower than baseline",
    --       "description": "GET /api/products P95 regressed from 95ms to 128ms...",
    --       "baseline_run_id": "...",
    --       "baseline_value": 95.0,
    --       "current_value": 128.0,
    --       "statistical_significance": 0.98,
    --       "recommendation": "Review recent changes to product query or caching layer"
    --     }
    --   ],
    --   "capacity_estimate": {
    --     "current_safe_vus": 400,
    --     "slo_breach_projected_at_vus": 650,
    --     "limiting_factor": "payment-service connection pool"
    --   }
    -- }
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_run ON ai_analyses(test_run_id);
CREATE INDEX idx_ai_type ON ai_analyses(test_run_id, analysis_type);
```

## Schedules & API Tokens

```sql
-- ============================================================
-- SCHEDULES & API TOKENS
-- ============================================================

CREATE TABLE schedules (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    scenario_id     UUID NOT NULL REFERENCES scenarios(id),
    environment_id  UUID REFERENCES environments(id),
    
    name            VARCHAR(255) NOT NULL,
    cron_expression VARCHAR(100) NOT NULL,
    timezone        VARCHAR(50) NOT NULL DEFAULT 'UTC',
    enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    
    -- Run configuration in JSONB (mirrors test_runs execution config)
    run_config      JSONB NOT NULL,
    -- {
    --   "duration_seconds": 600,
    --   "target_vus": 500,
    --   "execution_mode": "kubernetes",
    --   "parallelism": 4,
    --   "execution_config": { ... },
    --   "auto_analyze": true
    -- }
    
    last_run_at     TIMESTAMPTZ,
    next_run_at     TIMESTAMPTZ,
    created_by      UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_schedules_project ON schedules(project_id);
CREATE INDEX idx_schedules_next ON schedules(next_run_at) WHERE enabled = TRUE;

CREATE TABLE api_tokens (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id),
    name            VARCHAR(255) NOT NULL,
    token_hash      VARCHAR(64) NOT NULL UNIQUE,
    token_prefix    VARCHAR(8) NOT NULL,
    scopes          JSONB NOT NULL DEFAULT '[]',
    -- ["run:create", "run:read", "scenario:edit", "project:admin"]
    expires_at      TIMESTAMPTZ,
    last_used_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_tokens_hash ON api_tokens(token_hash);
```

## Cost Tracking

```sql
-- ============================================================
-- COST TRACKING
-- ============================================================

CREATE TABLE run_costs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    
    total_cost_usd  DOUBLE PRECISION NOT NULL DEFAULT 0,
    
    -- Cost breakdown in JSONB (varies by execution mode)
    breakdown       JSONB NOT NULL,
    -- Kubernetes example:
    -- {
    --   "compute": {
    --     "type": "kubernetes_pod",
    --     "pod_count": 4,
    --     "cpu_seconds": 2400,
    --     "memory_gb_seconds": 9600,
    --     "cost_usd": 0.48
    --   },
    --   "data_transfer": {
    --     "egress_gb": 1.2,
    --     "cost_usd": 0.11
    --   },
    --   "ai_analysis": {
    --     "model": "claude-sonnet-4-20250514",
    --     "prompt_tokens": 12000,
    --     "completion_tokens": 3000,
    --     "cost_usd": 0.045
    --   },
    --   "storage": {
    --     "metrics_mb": 45.2,
    --     "traces_mb": 12.8,
    --     "cost_usd": 0.001
    --   }
    -- }
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_costs_run ON run_costs(test_run_id);
```

## Example: JSONB Queries

```sql
-- Find all runs triggered by a specific GitHub branch
SELECT id, started_at, status, summary_metrics->'latency'->'p95_ms' AS p95
FROM test_runs
WHERE trigger_context @> '{"type": "ci_cd", "branch": "main"}'
ORDER BY started_at DESC;

-- Find all scenarios generated from OpenAPI specs
SELECT id, name, generation_info->>'source_type' AS source,
       generation_info->>'model_id' AS model
FROM scenarios
WHERE generation_info @> '{"source_type": "openapi_spec"}';

-- Get browser Core Web Vitals from metric buckets
SELECT bucket_start,
       protocol_metrics->>'lcp_ms' AS lcp,
       protocol_metrics->>'inp_ms' AS inp,
       protocol_metrics->>'cls' AS cls
FROM metric_buckets
WHERE test_run_id = '...'
  AND protocol = 'browser'
ORDER BY bucket_start;

-- Find bottleneck services across all trace samples for a run
SELECT trace_context->'bottleneck'->>'service' AS bottleneck_service,
       COUNT(*) AS occurrence_count,
       AVG(response_time_ms) AS avg_response_ms
FROM trace_samples
WHERE test_run_id = '...'
  AND trace_context ? 'bottleneck'
GROUP BY trace_context->'bottleneck'->>'service'
ORDER BY avg_response_ms DESC;
```

---

## Table Count Summary

| Category | Tables | Notes |
|----------|--------|-------|
| Organization & Identity | 3 | organizations, users, organization_members |
| Projects & Environments | 2 | projects, environments |
| Scenarios | 2 | scenarios, scenario_sources |
| Test Execution | 2 | test_runs, workers |
| Metrics | 1 | metric_buckets (protocol-specific via JSONB) |
| Thresholds | 2 | thresholds, threshold_results |
| Trace Correlation | 1 | trace_samples |
| AI Analysis | 1 | ai_analyses (findings embedded in JSONB) |
| Schedules & Auth | 2 | schedules, api_tokens |
| Cost Tracking | 1 | run_costs |
| **Total** | **17** | 3 fewer than normalized model; protocol variability absorbed by JSONB |

---

## Key Design Decisions

1. **JSONB for protocol-specific metrics, not separate tables** — rather than `http_metrics`, `grpc_metrics`, `browser_metrics`, and `websocket_metrics` tables, a single `protocol_metrics` JSONB column on `metric_buckets` absorbs all protocol-specific data. Adding support for a new protocol (e.g., MQTT) requires zero DDL changes — just write new JSONB shapes.

2. **JSONB for execution-mode-specific config** — Kubernetes pod specs, Lambda function configs, and local execution metadata are structurally different. The `execution_config` JSONB on `test_runs` and `runtime_config` on `workers` avoid a subtype table explosion.

3. **AI findings embedded in analysis JSONB, not a separate table** — the normalized model has `ai_analyses` + `ai_findings` (2 tables). Here, findings are an array within the `output` JSONB. This is appropriate because findings are always read together with their analysis and never independently queried across analyses.

4. **Core metrics remain relational columns** — `request_count`, `error_count`, `p50_ms`, `p95_ms` etc. are promoted to real columns on `metric_buckets` because they are universally present and always aggregated. Only protocol-specific metrics (TLS handshake timing, Core Web Vitals, gRPC stream counts) go into JSONB.

5. **GIN indexes with `jsonb_path_ops`** — the `jsonb_path_ops` operator class is used for GIN indexes rather than the default, because it only supports the `@>` (containment) operator but is significantly smaller and faster. This is appropriate since most JSONB queries are containment checks ("find runs where trigger_context contains branch=main").

6. **`summary_metrics` JSONB on test_runs** — rather than denormalized numeric columns (the normalized model has 8 separate p50/p90/p95/p99/etc. columns), a single JSONB field holds the complete summary. This is cleaner for display and API serialization, at the cost of slightly more verbose query syntax.

7. **Organization settings in JSONB** — integration configurations (Slack webhooks, PagerDuty keys, default AI models, billing IDs) vary wildly between organizations. JSONB on `organizations.settings` avoids a settings key-value table or a wide table with 50 nullable columns.

8. **Scenario version history via script_hash + version integer** — rather than a separate `scenario_versions` table (as in the normalized model), this model tracks only the current version. Version history can be derived from git (since scripts are plain text and CI/CD-integrated). This reduces table count at the cost of losing in-platform version browsing.

9. **JSON Schema documentation in application code** — the trade-off of JSONB flexibility is that the DDL does not self-document the expected structure. Each JSONB column's schema is documented via JSON Schema definitions in the application validation layer, with examples provided as SQL comments in the DDL.

10. **Cost breakdown in JSONB** — compute costs vary structurally by execution mode (Kubernetes pod-hours vs. Lambda invocations vs. local CPU time). A JSONB `breakdown` field captures mode-specific line items while `total_cost_usd` remains a relational column for aggregation queries.
