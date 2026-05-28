# Data Model Suggestion 4: Time-Series + Relational Hybrid (TimescaleDB)

> Project: Load Testing Platform · Created: 2026-05-11

## Philosophy

This approach separates the data model into two tiers: a standard PostgreSQL relational layer for entity management (projects, scenarios, test runs, thresholds, AI analyses) and a TimescaleDB hypertable layer for high-throughput time-series metric ingestion during test execution. The relational layer provides referential integrity and rich querying for operational CRUD, while the hypertable layer is purpose-built for the write-heavy, time-ordered metric streams that are the core output of distributed load testing.

A load test generating 10,000 requests per second across 4 workers for 10 minutes produces 6 million individual data points. Even pre-aggregated into 10-second buckets per endpoint, a busy platform running hundreds of tests daily accumulates billions of metric rows. Standard PostgreSQL tables degrade at this scale — query planning suffers, VACUUM becomes expensive, and index bloat grows. TimescaleDB solves this by automatically partitioning data into time-based chunks, applying native compression (88%+ reduction demonstrated in production), and providing continuous aggregates that maintain real-time rollups without manual materialization.

This is the architecture used by production observability platforms. Grafana Cloud stores k6 test metrics in a time-series backend. Datadog uses a custom Rust-based time-series engine. The approach is proven at the scale a load testing platform will reach. The relational layer handles everything that is entity-shaped (projects, scenarios, users), and the time-series layer handles everything that is metric-shaped (request latencies, throughput, VU counts, resource utilization).

**Best for:** Platforms expecting high test volume, teams running continuous performance testing in CI/CD, deployments that need long-term metric retention with efficient storage, and use cases requiring real-time dashboards during test execution.

**Trade-offs:**
- (+) Purpose-built for high-throughput write workloads (metric ingestion from distributed workers)
- (+) Native compression reduces storage 85-90% for historical metrics
- (+) Continuous aggregates provide automatic real-time rollups (1-minute, 1-hour, 1-day)
- (+) Time-range queries are extremely fast due to chunk exclusion
- (+) Standard PostgreSQL for all non-metric tables; single database technology
- (+) TimescaleDB is a PostgreSQL extension, not a separate database — same connection, same transactions
- (-) Requires TimescaleDB extension (not vanilla PostgreSQL)
- (-) Hypertable partitioning decisions (chunk interval) affect query and compression performance
- (-) Continuous aggregates add operational complexity (refresh policies, lag windows)
- (-) High-cardinality dimensions (unique URLs) can reduce compression effectiveness
- (-) Not available on all managed PostgreSQL providers (available on Timescale Cloud, Aiven, self-managed)

---

## Standards Alignment

| Standard | How It's Used |
|----------|---------------|
| ISO/IEC 25010:2023 | Quality characteristics mapped to continuous aggregate views for standards-compliant reporting |
| OpenTelemetry | Metric naming conventions follow OTel semantic conventions (e.g., `http.server.request.duration`) |
| Prometheus | Metric exposition format compatible; labels map to hypertable dimension columns |
| OpenAPI 3.1 | Scenario source storage in relational layer for AI generation provenance |
| W3C HAR Format | HAR file parsing stored in relational scenario_sources table |
| W3C Trace Context | Trace correlation samples stored in dedicated hypertable for time-range queries |
| Core Web Vitals | Browser metrics stored in dedicated hypertable with LCP/INP/CLS columns |
| Kubernetes CRD | Worker lifecycle tracked in relational layer; resource metrics in hypertable |

---

## Relational Layer (Standard PostgreSQL)

```sql
-- ============================================================
-- RELATIONAL LAYER — standard PostgreSQL tables
-- Entity management, configuration, and relationships
-- ============================================================

-- Organizations, users, and membership (identical to other models)
CREATE TABLE organizations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(255) NOT NULL,
    slug            VARCHAR(100) NOT NULL UNIQUE,
    plan            VARCHAR(50) NOT NULL DEFAULT 'free',
    settings        JSONB NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) NOT NULL UNIQUE,
    display_name    VARCHAR(255) NOT NULL,
    password_hash   VARCHAR(255),
    auth_provider   VARCHAR(50) DEFAULT 'local',
    auth_provider_id VARCHAR(255),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE organization_members (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role            VARCHAR(50) NOT NULL DEFAULT 'member',
    joined_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, user_id)
);

CREATE TABLE projects (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL,
    slug            VARCHAR(100) NOT NULL,
    description     TEXT,
    config          JSONB NOT NULL DEFAULT '{}',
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
    variables       JSONB DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, name)
);

CREATE TABLE scenarios (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name            VARCHAR(255) NOT NULL,
    description     TEXT,
    script_language VARCHAR(20) NOT NULL DEFAULT 'javascript',
    script_content  TEXT NOT NULL,
    script_hash     VARCHAR(64) NOT NULL,
    version         INTEGER NOT NULL DEFAULT 1,
    protocol        VARCHAR(50) NOT NULL DEFAULT 'http',
    protocol_config JSONB NOT NULL DEFAULT '{}',
    generation_info JSONB,
    created_by      UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_scenarios_project ON scenarios(project_id);

CREATE TABLE scenario_sources (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scenario_id     UUID NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    source_type     VARCHAR(50) NOT NULL,
    filename        VARCHAR(255),
    source_data     JSONB,
    source_raw      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE test_runs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id),
    scenario_id     UUID NOT NULL REFERENCES scenarios(id),
    environment_id  UUID REFERENCES environments(id),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    
    status          VARCHAR(30) NOT NULL DEFAULT 'pending',
    duration_seconds INTEGER NOT NULL,
    target_vus      INTEGER NOT NULL,
    execution_mode  VARCHAR(30) NOT NULL DEFAULT 'local',
    parallelism     INTEGER DEFAULT 1,
    execution_config JSONB NOT NULL DEFAULT '{}',
    
    triggered_by    VARCHAR(50) NOT NULL DEFAULT 'manual',
    triggered_by_user UUID REFERENCES users(id),
    trigger_context JSONB NOT NULL DEFAULT '{}',
    
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    pass            BOOLEAN,
    
    -- Summary metrics (computed from hypertable data when run completes)
    summary_metrics JSONB,
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_runs_project ON test_runs(project_id, started_at DESC);
CREATE INDEX idx_runs_org ON test_runs(organization_id);
CREATE INDEX idx_runs_status ON test_runs(status);

CREATE TABLE workers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    worker_index    INTEGER NOT NULL,
    status          VARCHAR(30) NOT NULL DEFAULT 'pending',
    vus_assigned    INTEGER NOT NULL,
    runtime_config  JSONB NOT NULL DEFAULT '{}',
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    error_message   TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (test_run_id, worker_index)
);

CREATE INDEX idx_workers_run ON workers(test_run_id);

CREATE TABLE thresholds (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scenario_id     UUID NOT NULL REFERENCES scenarios(id) ON DELETE CASCADE,
    metric_name     VARCHAR(100) NOT NULL,
    aggregation     VARCHAR(20) NOT NULL,
    operator        VARCHAR(5) NOT NULL,
    value           DOUBLE PRECISION NOT NULL,
    config          JSONB NOT NULL DEFAULT '{}',
    abort_on_fail   BOOLEAN DEFAULT FALSE,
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

CREATE TABLE ai_analyses (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
    analysis_type   VARCHAR(50) NOT NULL,
    model_id        VARCHAR(100) NOT NULL,
    prompt_tokens   INTEGER,
    completion_tokens INTEGER,
    output          JSONB NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_run ON ai_analyses(test_run_id);

CREATE TABLE schedules (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    scenario_id     UUID NOT NULL REFERENCES scenarios(id),
    environment_id  UUID REFERENCES environments(id),
    name            VARCHAR(255) NOT NULL,
    cron_expression VARCHAR(100) NOT NULL,
    timezone        VARCHAR(50) NOT NULL DEFAULT 'UTC',
    enabled         BOOLEAN NOT NULL DEFAULT TRUE,
    run_config      JSONB NOT NULL,
    last_run_at     TIMESTAMPTZ,
    next_run_at     TIMESTAMPTZ,
    created_by      UUID NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_schedules_project ON schedules(project_id);

CREATE TABLE api_tokens (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id),
    name            VARCHAR(255) NOT NULL,
    token_hash      VARCHAR(64) NOT NULL UNIQUE,
    token_prefix    VARCHAR(8) NOT NULL,
    scopes          JSONB NOT NULL DEFAULT '[]',
    expires_at      TIMESTAMPTZ,
    last_used_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

## Time-Series Layer (TimescaleDB Hypertables)

```sql
-- ============================================================
-- TIME-SERIES LAYER — TimescaleDB hypertables
-- High-throughput metric ingestion and time-range queries
-- ============================================================

-- Enable TimescaleDB extension
CREATE EXTENSION IF NOT EXISTS timescaledb;

-- ============================================================
-- HTTP/Protocol Metrics Hypertable
-- One row per endpoint per bucket per worker
-- ============================================================

CREATE TABLE ts_request_metrics (
    time            TIMESTAMPTZ NOT NULL,
    test_run_id     UUID NOT NULL,
    worker_index    SMALLINT,
    
    -- Dimensions (low cardinality — good for compression)
    method          VARCHAR(10),
    url_pattern     VARCHAR(2048),              -- path-parameter-normalized URL
    status_code     SMALLINT,
    protocol        VARCHAR(20) DEFAULT 'http',
    scenario_group  VARCHAR(255),
    
    -- Counters
    request_count   INTEGER NOT NULL DEFAULT 0,
    error_count     INTEGER NOT NULL DEFAULT 0,
    
    -- Latency distribution
    avg_ms          DOUBLE PRECISION,
    min_ms          DOUBLE PRECISION,
    max_ms          DOUBLE PRECISION,
    p50_ms          DOUBLE PRECISION,
    p90_ms          DOUBLE PRECISION,
    p95_ms          DOUBLE PRECISION,
    p99_ms          DOUBLE PRECISION,
    stddev_ms       DOUBLE PRECISION,
    
    -- Throughput
    bytes_sent      BIGINT DEFAULT 0,
    bytes_received  BIGINT DEFAULT 0,
    
    -- Connection timing (HTTP-specific)
    avg_dns_ms      DOUBLE PRECISION,
    avg_tcp_ms      DOUBLE PRECISION,
    avg_tls_ms      DOUBLE PRECISION,
    avg_ttfb_ms     DOUBLE PRECISION
);

-- Convert to hypertable with 1-hour chunks
-- (1 hour = good balance for tests lasting 5-60 minutes)
SELECT create_hypertable('ts_request_metrics', by_range('time'),
    chunk_time_interval => INTERVAL '1 hour'
);

-- Composite index for per-run time-range queries (most common access pattern)
CREATE INDEX idx_ts_req_run_time ON ts_request_metrics (test_run_id, time DESC);

-- Index for per-endpoint drill-down
CREATE INDEX idx_ts_req_endpoint ON ts_request_metrics (test_run_id, method, url_pattern, time DESC);

-- ============================================================
-- VU & Iteration Metrics Hypertable
-- Tracks active virtual user count and iteration throughput
-- ============================================================

CREATE TABLE ts_vu_metrics (
    time            TIMESTAMPTZ NOT NULL,
    test_run_id     UUID NOT NULL,
    worker_index    SMALLINT,
    
    active_vus      INTEGER NOT NULL,
    target_vus      INTEGER,                    -- for ramp-up visualization
    iterations      BIGINT NOT NULL DEFAULT 0,
    iteration_duration_avg_ms DOUBLE PRECISION
);

SELECT create_hypertable('ts_vu_metrics', by_range('time'),
    chunk_time_interval => INTERVAL '1 hour'
);

CREATE INDEX idx_ts_vu_run_time ON ts_vu_metrics (test_run_id, time DESC);

-- ============================================================
-- Browser Metrics Hypertable (Core Web Vitals)
-- Separate hypertable because browser VUs produce different metrics
-- ============================================================

CREATE TABLE ts_browser_metrics (
    time            TIMESTAMPTZ NOT NULL,
    test_run_id     UUID NOT NULL,
    worker_index    SMALLINT,
    
    url             VARCHAR(2048) NOT NULL,
    navigation_type VARCHAR(20),                -- navigate, reload, back_forward
    
    -- Core Web Vitals (Google/W3C thresholds)
    lcp_ms          DOUBLE PRECISION,           -- Largest Contentful Paint (good: <2500)
    inp_ms          DOUBLE PRECISION,           -- Interaction to Next Paint (good: <200)
    cls             DOUBLE PRECISION,           -- Cumulative Layout Shift (good: <0.1)
    
    -- Supplementary browser metrics
    fcp_ms          DOUBLE PRECISION,           -- First Contentful Paint
    ttfb_ms         DOUBLE PRECISION,           -- Time to First Byte
    dom_content_loaded_ms DOUBLE PRECISION,
    dom_interactive_ms DOUBLE PRECISION,
    load_event_ms   DOUBLE PRECISION,
    
    -- Resource metrics
    js_heap_mb      DOUBLE PRECISION,
    dom_nodes       INTEGER,
    resource_count  INTEGER,
    transfer_size_kb DOUBLE PRECISION
);

SELECT create_hypertable('ts_browser_metrics', by_range('time'),
    chunk_time_interval => INTERVAL '1 hour'
);

CREATE INDEX idx_ts_browser_run_time ON ts_browser_metrics (test_run_id, time DESC);

-- ============================================================
-- Worker Resource Metrics Hypertable
-- CPU, memory, network usage of test worker instances
-- ============================================================

CREATE TABLE ts_worker_resources (
    time            TIMESTAMPTZ NOT NULL,
    test_run_id     UUID NOT NULL,
    worker_index    SMALLINT NOT NULL,
    
    cpu_millicores  INTEGER,
    memory_mb       INTEGER,
    memory_percent  DOUBLE PRECISION,
    network_rx_bytes BIGINT,
    network_tx_bytes BIGINT,
    disk_io_read_bytes BIGINT,
    disk_io_write_bytes BIGINT
);

SELECT create_hypertable('ts_worker_resources', by_range('time'),
    chunk_time_interval => INTERVAL '1 hour'
);

CREATE INDEX idx_ts_worker_res_run ON ts_worker_resources (test_run_id, time DESC);

-- ============================================================
-- Trace Samples Hypertable
-- Sampled request-level trace correlation data
-- ============================================================

CREATE TABLE ts_trace_samples (
    time            TIMESTAMPTZ NOT NULL,
    test_run_id     UUID NOT NULL,
    
    method          VARCHAR(10) NOT NULL,
    url             VARCHAR(2048) NOT NULL,
    status_code     SMALLINT,
    response_time_ms DOUBLE PRECISION NOT NULL,
    
    -- W3C Trace Context
    trace_id        VARCHAR(32) NOT NULL,
    span_id         VARCHAR(16) NOT NULL,
    parent_span_id  VARCHAR(16),
    
    -- Bottleneck attribution (populated by AI or span analysis)
    bottleneck_service VARCHAR(255),
    bottleneck_operation VARCHAR(255),
    bottleneck_duration_ms DOUBLE PRECISION
);

SELECT create_hypertable('ts_trace_samples', by_range('time'),
    chunk_time_interval => INTERVAL '1 hour'
);

CREATE INDEX idx_ts_trace_run ON ts_trace_samples (test_run_id, time DESC);
CREATE INDEX idx_ts_trace_id ON ts_trace_samples (trace_id);
CREATE INDEX idx_ts_trace_slow ON ts_trace_samples (test_run_id, response_time_ms DESC);
```

## Continuous Aggregates (Automatic Rollups)

```sql
-- ============================================================
-- CONTINUOUS AGGREGATES — real-time materialized rollups
-- TimescaleDB automatically keeps these up to date
-- ============================================================

-- 1-minute aggregate for dashboard rendering during active tests
CREATE MATERIALIZED VIEW cagg_request_metrics_1m
WITH (timescaledb.continuous) AS
SELECT
    time_bucket('1 minute', time) AS bucket,
    test_run_id,
    method,
    url_pattern,
    protocol,
    
    SUM(request_count)          AS total_requests,
    SUM(error_count)            AS total_errors,
    
    -- Weighted average latency
    SUM(avg_ms * request_count) / NULLIF(SUM(request_count), 0) AS avg_ms,
    
    -- Approximate percentiles from pre-aggregated buckets
    -- (true percentiles would require raw samples; these are bucket-weighted approximations)
    MIN(min_ms)                 AS min_ms,
    MAX(max_ms)                 AS max_ms,
    MAX(p95_ms)                 AS p95_ms_approx,
    MAX(p99_ms)                 AS p99_ms_approx,
    
    SUM(bytes_sent)             AS total_bytes_sent,
    SUM(bytes_received)         AS total_bytes_received
FROM ts_request_metrics
GROUP BY bucket, test_run_id, method, url_pattern, protocol;

-- Refresh policy: update every 30 seconds, with a 1-minute lag
SELECT add_continuous_aggregate_policy('cagg_request_metrics_1m',
    start_offset    => INTERVAL '10 minutes',
    end_offset      => INTERVAL '1 minute',
    schedule_interval => INTERVAL '30 seconds'
);

-- 1-hour aggregate for historical comparison and trending
CREATE MATERIALIZED VIEW cagg_request_metrics_1h
WITH (timescaledb.continuous) AS
SELECT
    time_bucket('1 hour', time) AS bucket,
    test_run_id,
    method,
    url_pattern,
    protocol,
    
    SUM(request_count)          AS total_requests,
    SUM(error_count)            AS total_errors,
    SUM(avg_ms * request_count) / NULLIF(SUM(request_count), 0) AS avg_ms,
    MIN(min_ms)                 AS min_ms,
    MAX(max_ms)                 AS max_ms,
    MAX(p95_ms)                 AS p95_ms_approx,
    MAX(p99_ms)                 AS p99_ms_approx,
    SUM(bytes_sent)             AS total_bytes_sent,
    SUM(bytes_received)         AS total_bytes_received
FROM ts_request_metrics
GROUP BY bucket, test_run_id, method, url_pattern, protocol;

SELECT add_continuous_aggregate_policy('cagg_request_metrics_1h',
    start_offset    => INTERVAL '3 hours',
    end_offset      => INTERVAL '1 hour',
    schedule_interval => INTERVAL '1 hour'
);

-- VU aggregate for ramp-up/ramp-down visualization
CREATE MATERIALIZED VIEW cagg_vu_metrics_1m
WITH (timescaledb.continuous) AS
SELECT
    time_bucket('1 minute', time) AS bucket,
    test_run_id,
    
    MAX(active_vus)             AS peak_vus,
    AVG(active_vus)             AS avg_vus,
    SUM(iterations)             AS total_iterations
FROM ts_vu_metrics
GROUP BY bucket, test_run_id;

SELECT add_continuous_aggregate_policy('cagg_vu_metrics_1m',
    start_offset    => INTERVAL '10 minutes',
    end_offset      => INTERVAL '1 minute',
    schedule_interval => INTERVAL '30 seconds'
);
```

## Compression Policies

```sql
-- ============================================================
-- COMPRESSION POLICIES
-- Compress old data for 85-90% storage reduction
-- ============================================================

-- Enable compression on request metrics
-- Segment by test_run_id (queries always filter by run)
-- Order by time within each segment (time-range queries)
ALTER TABLE ts_request_metrics SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'test_run_id',
    timescaledb.compress_orderby = 'time DESC'
);

-- Compress chunks older than 24 hours (completed tests)
SELECT add_compression_policy('ts_request_metrics', INTERVAL '24 hours');

-- Same pattern for other hypertables
ALTER TABLE ts_vu_metrics SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'test_run_id',
    timescaledb.compress_orderby = 'time DESC'
);
SELECT add_compression_policy('ts_vu_metrics', INTERVAL '24 hours');

ALTER TABLE ts_browser_metrics SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'test_run_id',
    timescaledb.compress_orderby = 'time DESC'
);
SELECT add_compression_policy('ts_browser_metrics', INTERVAL '24 hours');

ALTER TABLE ts_worker_resources SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'test_run_id',
    timescaledb.compress_orderby = 'time DESC'
);
SELECT add_compression_policy('ts_worker_resources', INTERVAL '24 hours');

ALTER TABLE ts_trace_samples SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'test_run_id',
    timescaledb.compress_orderby = 'time DESC'
);
SELECT add_compression_policy('ts_trace_samples', INTERVAL '24 hours');
```

## Retention Policies

```sql
-- ============================================================
-- RETENTION POLICIES
-- Automatically drop old data based on plan
-- ============================================================

-- Free tier: retain raw metrics for 30 days
-- (Continuous aggregates preserved longer)
SELECT add_retention_policy('ts_request_metrics', INTERVAL '30 days');
SELECT add_retention_policy('ts_vu_metrics', INTERVAL '30 days');
SELECT add_retention_policy('ts_browser_metrics', INTERVAL '30 days');
SELECT add_retention_policy('ts_worker_resources', INTERVAL '30 days');
SELECT add_retention_policy('ts_trace_samples', INTERVAL '14 days');

-- For paid tiers, override with longer retention:
-- SELECT remove_retention_policy('ts_request_metrics');
-- SELECT add_retention_policy('ts_request_metrics', INTERVAL '365 days');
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
    breakdown       JSONB NOT NULL,
    
    -- Storage-specific costs (unique to this model)
    metrics_rows_ingested BIGINT DEFAULT 0,
    metrics_storage_bytes BIGINT DEFAULT 0,
    metrics_compressed_bytes BIGINT DEFAULT 0,
    compression_ratio DOUBLE PRECISION,
    
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_costs_run ON run_costs(test_run_id);
```

## Example: Real-Time Dashboard Query

```sql
-- Live dashboard: per-endpoint metrics for an active test run
-- Uses the 1-minute continuous aggregate for fast reads
SELECT
    bucket,
    method,
    url_pattern,
    total_requests,
    total_errors,
    avg_ms,
    p95_ms_approx,
    p99_ms_approx,
    total_bytes_received
FROM cagg_request_metrics_1m
WHERE test_run_id = '550e8400-e29b-41d4-a716-446655440000'
  AND bucket >= now() - INTERVAL '10 minutes'
ORDER BY bucket DESC, total_requests DESC;
```

## Example: Historical Baseline Comparison

```sql
-- Compare current run against the previous run of the same scenario
WITH current_run AS (
    SELECT
        method,
        url_pattern,
        SUM(request_count) AS total_requests,
        SUM(error_count) AS total_errors,
        SUM(avg_ms * request_count) / NULLIF(SUM(request_count), 0) AS avg_ms,
        MAX(p95_ms) AS p95_ms,
        MAX(p99_ms) AS p99_ms
    FROM ts_request_metrics
    WHERE test_run_id = :current_run_id
    GROUP BY method, url_pattern
),
baseline_run AS (
    SELECT
        method,
        url_pattern,
        SUM(avg_ms * request_count) / NULLIF(SUM(request_count), 0) AS avg_ms,
        MAX(p95_ms) AS p95_ms,
        MAX(p99_ms) AS p99_ms
    FROM ts_request_metrics
    WHERE test_run_id = :baseline_run_id
    GROUP BY method, url_pattern
)
SELECT
    c.method,
    c.url_pattern,
    c.avg_ms AS current_avg,
    b.avg_ms AS baseline_avg,
    ROUND(((c.avg_ms - b.avg_ms) / NULLIF(b.avg_ms, 0)) * 100, 1) AS pct_change,
    c.p95_ms AS current_p95,
    b.p95_ms AS baseline_p95,
    CASE
        WHEN c.avg_ms > b.avg_ms * 1.1 THEN 'REGRESSION'
        WHEN c.avg_ms < b.avg_ms * 0.9 THEN 'IMPROVEMENT'
        ELSE 'STABLE'
    END AS status
FROM current_run c
LEFT JOIN baseline_run b USING (method, url_pattern)
ORDER BY pct_change DESC NULLS LAST;
```

## Example: Storage Efficiency Query

```sql
-- Check compression ratio and storage savings
SELECT
    hypertable_name,
    pg_size_pretty(before_compression_total_bytes) AS before,
    pg_size_pretty(after_compression_total_bytes) AS after,
    ROUND((1 - after_compression_total_bytes::numeric / 
           NULLIF(before_compression_total_bytes, 0)) * 100, 1) AS savings_pct,
    number_compressed_chunks,
    total_chunks
FROM timescaledb_information.hypertable_compression_stats;

-- Expected output:
-- hypertable_name     | before  | after   | savings_pct | compressed | total
-- ts_request_metrics  | 2.4 GB  | 280 MB  | 88.6%       | 156        | 160
-- ts_vu_metrics       | 120 MB  | 15 MB   | 87.5%       | 156        | 160
-- ts_browser_metrics  | 45 MB   | 6 MB    | 86.7%       | 24         | 28
```

---

## Table Count Summary

| Category | Tables | Notes |
|----------|--------|-------|
| Organization & Identity | 3 | organizations, users, organization_members |
| Projects & Config | 2 | projects, environments |
| Scenarios | 2 | scenarios, scenario_sources |
| Test Execution | 2 | test_runs, workers |
| Thresholds | 2 | thresholds, threshold_results |
| AI Analysis | 1 | ai_analyses |
| Scheduling & Auth | 2 | schedules, api_tokens |
| Cost Tracking | 1 | run_costs |
| **Relational subtotal** | **15** | Standard PostgreSQL tables |
| Hypertables | 5 | ts_request_metrics, ts_vu_metrics, ts_browser_metrics, ts_worker_resources, ts_trace_samples |
| Continuous Aggregates | 3 | cagg_request_metrics_1m, cagg_request_metrics_1h, cagg_vu_metrics_1m |
| **Time-series subtotal** | **8** | TimescaleDB hypertables and continuous aggregates |
| **Total** | **23** | 15 relational + 8 time-series |

---

## Key Design Decisions

1. **Separate hypertables per metric type rather than a single wide metrics table** — `ts_request_metrics`, `ts_vu_metrics`, `ts_browser_metrics`, `ts_worker_resources`, and `ts_trace_samples` each have their own schema optimized for their specific write pattern and query access. A single wide table with NULL columns for unused metric types would waste storage and complicate compression.

2. **1-hour chunk interval** — load tests typically run 5-60 minutes. A 1-hour chunk means most tests span 1-2 chunks, keeping chunk exclusion efficient for per-run queries. Shorter chunks (15 minutes) would increase chunk management overhead; longer chunks (1 day) would reduce compression granularity.

3. **Compression segmented by test_run_id** — since virtually all metric queries filter by `test_run_id`, segmenting compression by this column means decompression only touches the relevant run's data. This is the single most important compression configuration choice.

4. **Continuous aggregates at 1-minute and 1-hour granularity** — the 1-minute aggregate serves real-time dashboards during active tests (refreshed every 30 seconds). The 1-hour aggregate serves historical comparison and trend analysis. Additional granularities (1-day) can be added without affecting raw data.

5. **Raw data retention policies by plan tier** — free plans retain raw metrics for 30 days; paid plans longer. Continuous aggregates are retained indefinitely, preserving trend data even after raw data is dropped. This mirrors k6 Cloud's tiered retention model.

6. **Browser metrics in a separate hypertable** — Core Web Vitals (LCP, INP, CLS) have completely different column profiles from HTTP request metrics. Mixing them in one table would produce mostly-NULL columns that reduce compression effectiveness. Separation enables optimal compression for each metric type.

7. **Trace samples as a hypertable rather than a relational table** — trace samples are time-ordered, append-only, and queried primarily by time range within a test run — classic time-series access pattern. Hypertable storage with compression provides better performance and storage efficiency than a standard relational table for this data.

8. **TimescaleDB as a PostgreSQL extension, not a separate database** — the entire schema runs in a single PostgreSQL instance with the TimescaleDB extension. Relational tables and hypertables share the same connection, enabling transactional consistency between entity updates and metric ingestion. No separate database to manage, backup, or connect.

9. **Worker resource metrics in their own hypertable** — CPU, memory, and network utilization of test workers is tracked separately from request metrics. This data is essential for cost tracking and capacity planning ("how much infrastructure did this test consume?") but is not co-queried with request latency data, justifying separation.

10. **Approximate percentiles in continuous aggregates** — true percentile aggregation across pre-aggregated buckets is mathematically imprecise (you cannot accurately compute p99 from a set of p99 values). The continuous aggregates use `MAX(p95_ms)` as a conservative upper bound. For precise percentile calculation, queries must go to the raw hypertable data or use HDR histogram libraries in the application layer.
