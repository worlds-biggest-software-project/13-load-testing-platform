# Data Model Suggestion 2: Event-Sourced / Audit-First (CQRS)

> Project: Load Testing Platform · Created: 2026-05-11

## Philosophy

This approach treats every state change in the load testing platform as an immutable event appended to an event store. The current state of any entity — a test run, a scenario, a worker — is derived by replaying its event history. Read-optimized projections (materialized views) serve the UI and API, while the event store remains the single source of truth.

Event sourcing is the industry-standard pattern for systems where audit trails are non-negotiable. In a load testing platform, this is particularly valuable: teams need to understand not just what the current test results are, but how the test evolved over time — when workers joined and left, when thresholds were breached, when VU ramp-up phases transitioned, and what the AI analyzer concluded at each stage. Financial services, healthcare, and regulated industries increasingly require full provenance of performance testing evidence for compliance audits.

The CQRS (Command-Query Responsibility Segregation) layer separates write operations (append events) from read operations (query projections). This enables independent scaling: event ingestion can handle high-throughput metric streams from distributed workers, while read projections can be optimized with materialized views, denormalized tables, or even search indexes for different query patterns (live dashboards vs. historical reports vs. CI/CD checks).

**Best for:** Regulated environments requiring full audit trails, teams needing temporal queries ("what was the state of this test run at T+5 minutes?"), and platforms where AI analysis needs to replay and reinterpret historical test data.

**Trade-offs:**
- (+) Complete, immutable audit trail of every state change
- (+) Temporal queries: reconstruct state at any point in time
- (+) AI can re-analyze historical runs by replaying events with new models
- (+) Event replay enables debugging of distributed execution issues
- (+) Independent scaling of write (event ingestion) and read (projections)
- (-) Higher implementation complexity; event replay logic required
- (-) Eventual consistency between event store and read projections
- (-) Schema evolution requires event versioning and upcasting strategies
- (-) More storage than a mutable-state model (events are never deleted)
- (-) Debugging requires understanding both event store and projection state

---

## Standards Alignment

| Standard | How It's Used |
|----------|---------------|
| ISO/IEC 25010:2023 | Quality characteristic assessments stored as ThresholdEvaluated events with ISO classification |
| OpenTelemetry / W3C Trace Context | TraceCorrelated events link test requests to distributed trace spans |
| OCSF (Open Cybersecurity Schema Framework) | Event schema structure influenced by OCSF's category/class/activity taxonomy |
| OpenAPI 3.1 | ScenarioGeneratedFromSpec events capture OpenAPI parsing provenance |
| W3C HAR Format | ScenarioGeneratedFromHAR events capture traffic recording provenance |
| Kubernetes CRD | WorkerProvisioned/WorkerReady/WorkerFailed events mirror Kubernetes pod lifecycle |
| Google SRE Practices | SLO validation events (SLOBreached, SLOPassed) align with SRE performance budgets |

---

## Event Store (Source of Truth)

```sql
-- ============================================================
-- EVENT STORE — the single source of truth
-- ============================================================

-- Core event store: append-only, immutable
CREATE TABLE events (
    event_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Aggregate identification
    aggregate_type  VARCHAR(50) NOT NULL,       -- TestRun, Scenario, Project, Worker
    aggregate_id    UUID NOT NULL,              -- ID of the entity this event belongs to
    
    -- Event metadata
    event_type      VARCHAR(100) NOT NULL,      -- e.g., TestRunStarted, MetricBucketRecorded
    event_version   SMALLINT NOT NULL DEFAULT 1, -- schema version for upcasting
    sequence_number BIGINT NOT NULL,            -- monotonic within aggregate
    
    -- Event payload
    payload         JSONB NOT NULL,             -- event-specific data
    metadata        JSONB NOT NULL DEFAULT '{}', -- correlation IDs, causation, actor info
    
    -- Timing
    occurred_at     TIMESTAMPTZ NOT NULL,       -- when the event happened in the real world
    recorded_at     TIMESTAMPTZ NOT NULL DEFAULT now(), -- when it was persisted
    
    -- Tenant isolation
    organization_id UUID NOT NULL,
    
    UNIQUE (aggregate_type, aggregate_id, sequence_number)
);

-- Primary query: replay all events for an aggregate
CREATE INDEX idx_events_aggregate ON events(aggregate_type, aggregate_id, sequence_number);

-- Secondary: query events by type across aggregates (for projections)
CREATE INDEX idx_events_type_time ON events(event_type, occurred_at);

-- Tenant isolation
CREATE INDEX idx_events_org ON events(organization_id);

-- Time-based partitioning for large-scale deployments
-- PARTITION BY RANGE (occurred_at); -- enable for production scale
```

## Event Type Catalog

```sql
-- ============================================================
-- EVENT TYPE CATALOG
-- Documents all event types and their payload schemas
-- ============================================================

CREATE TABLE event_type_registry (
    event_type      VARCHAR(100) PRIMARY KEY,
    aggregate_type  VARCHAR(50) NOT NULL,
    description     TEXT NOT NULL,
    payload_schema  JSONB NOT NULL,             -- JSON Schema for the payload
    current_version SMALLINT NOT NULL DEFAULT 1,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Example event type registrations:
-- 
-- Project lifecycle:
--   ProjectCreated          { name, slug, organization_id, created_by }
--   ProjectUpdated          { changes: { field: [old, new] } }
--   ProjectDeleted          { deleted_by }
--
-- Scenario lifecycle:
--   ScenarioCreated         { name, script_language, protocol, script_hash }
--   ScenarioUpdated         { version, script_hash, change_summary }
--   ScenarioGeneratedFromSpec { openapi_version, endpoint_count, model_id, prompt }
--   ScenarioGeneratedFromHAR { entry_count, unique_endpoints, model_id }
--   ScenarioGeneratedFromNL  { natural_language_prompt, model_id }
--
-- Test run lifecycle:
--   TestRunScheduled        { scenario_id, environment_id, target_vus, duration_seconds }
--   TestRunInitializing     { execution_mode, parallelism }
--   TestRunStarted          { started_at, worker_count }
--   TestRunRampUpCompleted  { active_vus, elapsed_seconds }
--   TestRunStopping         { reason: manual|threshold_breach|error_limit|timeout }
--   TestRunCompleted        { summary_metrics }
--   TestRunFailed           { error_message, error_code }
--   TestRunCancelled        { cancelled_by, reason }
--
-- Worker lifecycle:
--   WorkerProvisioned       { worker_index, pod_name, node_name }
--   WorkerReady             { vus_assigned }
--   WorkerStarted           { started_at }
--   WorkerHealthCheck       { cpu_millicores, memory_mb, active_vus }
--   WorkerCompleted         { iterations_completed }
--   WorkerFailed            { error_message, exit_code }
--
-- Metrics (high-frequency):
--   MetricBucketRecorded    { method, url_pattern, status_code, bucket_start,
--                             request_count, error_count, p50_ms, p90_ms, p95_ms, p99_ms,
--                             avg_ms, min_ms, max_ms, bytes_sent, bytes_received }
--   VUSnapshotRecorded      { active_vus, iteration_count }
--   CoreWebVitalRecorded    { lcp_ms, inp_ms, cls, url }
--
-- Threshold evaluation:
--   ThresholdDefined        { metric_name, aggregation, operator, value, quality_characteristic }
--   ThresholdEvaluated      { threshold_id, passed, actual_value }
--   ThresholdBreached       { threshold_id, actual_value, abort_triggered }
--
-- Trace correlation:
--   TraceCorrelated         { method, url, trace_id, span_id, response_time_ms }
--   BottleneckAttributed    { trace_id, service, operation, duration_ms }
--
-- AI analysis:
--   AIAnalysisRequested     { analysis_type, model_id }
--   AIAnalysisCompleted     { analysis_type, summary, findings_count, severity }
--   AIFindingRecorded       { finding_type, severity, title, description, recommendation }
--   AIRegressionDetected    { baseline_run_id, metric, baseline_value, current_value, significance }
--
-- Cost tracking:
--   CostRecorded            { compute_type, compute_seconds, compute_cost_usd,
--                             ai_tokens, ai_cost_usd, total_cost_usd }
```

## Read Projections (Materialized Views)

```sql
-- ============================================================
-- READ PROJECTIONS — query-optimized views built from events
-- ============================================================

-- Projection: current state of all test runs (built by event processor)
CREATE TABLE proj_test_runs (
    id              UUID PRIMARY KEY,
    project_id      UUID NOT NULL,
    scenario_id     UUID NOT NULL,
    organization_id UUID NOT NULL,
    environment_id  UUID,
    
    status          VARCHAR(30) NOT NULL,
    duration_seconds INTEGER NOT NULL,
    target_vus      INTEGER NOT NULL,
    execution_mode  VARCHAR(30) NOT NULL,
    parallelism     INTEGER DEFAULT 1,
    
    triggered_by    VARCHAR(50) NOT NULL,
    triggered_by_user UUID,
    ci_pipeline_url VARCHAR(2048),
    ci_commit_sha   VARCHAR(40),
    
    scheduled_at    TIMESTAMPTZ,
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    
    -- Denormalized summary (updated by MetricBucketRecorded events)
    total_requests  BIGINT DEFAULT 0,
    total_errors    BIGINT DEFAULT 0,
    avg_response_ms DOUBLE PRECISION,
    p50_response_ms DOUBLE PRECISION,
    p90_response_ms DOUBLE PRECISION,
    p95_response_ms DOUBLE PRECISION,
    p99_response_ms DOUBLE PRECISION,
    requests_per_second DOUBLE PRECISION,
    pass            BOOLEAN,
    
    -- Event tracking
    last_event_id   UUID NOT NULL,
    last_event_seq  BIGINT NOT NULL,
    projection_updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_proj_runs_project ON proj_test_runs(project_id, started_at DESC);
CREATE INDEX idx_proj_runs_org ON proj_test_runs(organization_id);
CREATE INDEX idx_proj_runs_status ON proj_test_runs(status);

-- Projection: current state of all scenarios
CREATE TABLE proj_scenarios (
    id              UUID PRIMARY KEY,
    project_id      UUID NOT NULL,
    organization_id UUID NOT NULL,
    name            VARCHAR(255) NOT NULL,
    description     TEXT,
    script_language VARCHAR(20) NOT NULL,
    protocol        VARCHAR(50) NOT NULL,
    version         INTEGER NOT NULL DEFAULT 1,
    script_hash     VARCHAR(64),
    
    -- Generation provenance
    generation_source VARCHAR(50),             -- openapi_spec, har_file, natural_language, manual
    generation_model VARCHAR(100),
    
    created_by      UUID,
    created_at      TIMESTAMPTZ,
    updated_at      TIMESTAMPTZ,
    
    last_event_id   UUID NOT NULL,
    last_event_seq  BIGINT NOT NULL,
    projection_updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_proj_scenarios_project ON proj_scenarios(project_id);

-- Projection: current state of workers for active test runs
CREATE TABLE proj_workers (
    id              UUID PRIMARY KEY,
    test_run_id     UUID NOT NULL,
    organization_id UUID NOT NULL,
    worker_index    INTEGER NOT NULL,
    status          VARCHAR(30) NOT NULL,
    vus_assigned    INTEGER NOT NULL,
    
    pod_name        VARCHAR(255),
    node_name       VARCHAR(255),
    
    cpu_millicores  INTEGER,
    memory_mb       INTEGER,
    
    provisioned_at  TIMESTAMPTZ,
    started_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    
    last_event_id   UUID NOT NULL,
    last_event_seq  BIGINT NOT NULL,
    projection_updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_proj_workers_run ON proj_workers(test_run_id);

-- Projection: metric time series for dashboard rendering
CREATE TABLE proj_metric_timeseries (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    test_run_id     UUID NOT NULL,
    organization_id UUID NOT NULL,
    
    bucket_start    TIMESTAMPTZ NOT NULL,
    method          VARCHAR(10),
    url_pattern     VARCHAR(2048),
    
    request_count   INTEGER NOT NULL,
    error_count     INTEGER NOT NULL,
    p50_ms          DOUBLE PRECISION,
    p90_ms          DOUBLE PRECISION,
    p95_ms          DOUBLE PRECISION,
    p99_ms          DOUBLE PRECISION,
    avg_ms          DOUBLE PRECISION,
    rps             DOUBLE PRECISION,
    active_vus      INTEGER,
    
    source_event_id UUID NOT NULL
);

CREATE INDEX idx_proj_metrics_run_time ON proj_metric_timeseries(test_run_id, bucket_start);
CREATE INDEX idx_proj_metrics_endpoint ON proj_metric_timeseries(test_run_id, method, url_pattern, bucket_start);

-- Projection: AI analysis summaries
CREATE TABLE proj_ai_analyses (
    id              UUID PRIMARY KEY,
    test_run_id     UUID NOT NULL,
    organization_id UUID NOT NULL,
    
    analysis_type   VARCHAR(50) NOT NULL,
    model_id        VARCHAR(100) NOT NULL,
    summary         TEXT NOT NULL,
    severity        VARCHAR(20),
    findings_count  INTEGER DEFAULT 0,
    
    created_at      TIMESTAMPTZ,
    source_event_id UUID NOT NULL
);

CREATE INDEX idx_proj_ai_run ON proj_ai_analyses(test_run_id);
```

## Projection Tracking

```sql
-- ============================================================
-- PROJECTION TRACKING — checkpoints for event processors
-- ============================================================

CREATE TABLE projection_checkpoints (
    projection_name VARCHAR(100) PRIMARY KEY,
    last_event_id   UUID NOT NULL,
    last_event_seq  BIGINT NOT NULL,
    last_processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    status          VARCHAR(20) NOT NULL DEFAULT 'running', -- running, paused, rebuilding
    error_message   TEXT
);

-- Tracks which projections need to be rebuilt when event schemas change
CREATE TABLE projection_rebuild_log (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    projection_name VARCHAR(100) NOT NULL,
    reason          TEXT NOT NULL,              -- schema_change, corruption, new_projection
    started_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at    TIMESTAMPTZ,
    events_processed BIGINT DEFAULT 0,
    status          VARCHAR(20) NOT NULL DEFAULT 'in_progress'
);
```

## Snapshot Store (Performance Optimization)

```sql
-- ============================================================
-- SNAPSHOT STORE — periodic aggregate snapshots to avoid full replay
-- ============================================================

CREATE TABLE snapshots (
    aggregate_type  VARCHAR(50) NOT NULL,
    aggregate_id    UUID NOT NULL,
    sequence_number BIGINT NOT NULL,            -- event sequence at snapshot time
    state           JSONB NOT NULL,             -- serialized aggregate state
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (aggregate_type, aggregate_id, sequence_number)
);

-- Example: snapshot every 1000 events for a TestRun aggregate
-- To restore: load latest snapshot, then replay events after snapshot.sequence_number
```

## Multi-Tenancy & Auth (Minimal Mutable State)

```sql
-- ============================================================
-- IDENTITY & AUTH — the small set of mutable state tables
-- These are NOT event-sourced because they are infrastructure,
-- not domain entities. Auth state must be immediately consistent.
-- ============================================================

CREATE TABLE organizations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(255) NOT NULL,
    slug            VARCHAR(100) NOT NULL UNIQUE,
    plan            VARCHAR(50) NOT NULL DEFAULT 'free',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) NOT NULL UNIQUE,
    display_name    VARCHAR(255) NOT NULL,
    password_hash   VARCHAR(255),
    auth_provider   VARCHAR(50) DEFAULT 'local',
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

CREATE TABLE api_tokens (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id),
    name            VARCHAR(255) NOT NULL,
    token_hash      VARCHAR(64) NOT NULL UNIQUE,
    token_prefix    VARCHAR(8) NOT NULL,
    scopes          VARCHAR(255)[] NOT NULL,
    expires_at      TIMESTAMPTZ,
    last_used_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

## Example: Event Replay Query

```sql
-- Reconstruct the full lifecycle of a test run from events
SELECT 
    event_type,
    occurred_at,
    payload,
    metadata
FROM events
WHERE aggregate_type = 'TestRun'
  AND aggregate_id = '550e8400-e29b-41d4-a716-446655440000'
ORDER BY sequence_number ASC;

-- Result: chronological story of the test run
-- 1. TestRunScheduled     { scenario_id, target_vus: 500, duration: 600 }
-- 2. TestRunInitializing  { execution_mode: kubernetes, parallelism: 4 }
-- 3. WorkerProvisioned    { worker_index: 0, pod_name: "lt-run-abc-0" }
-- 4. WorkerProvisioned    { worker_index: 1, pod_name: "lt-run-abc-1" }
-- ...
-- 8. TestRunStarted       { started_at: "2026-05-11T10:00:00Z", worker_count: 4 }
-- 9. MetricBucketRecorded { method: GET, url: /api/products, p95_ms: 120 }
-- 10. ThresholdBreached   { threshold_id: ..., actual_value: 520, abort: false }
-- ...
-- N. TestRunCompleted     { summary: { total_requests: 450000, pass: false } }
```

## Example: Temporal Query

```sql
-- "What was the state of this test run 5 minutes after it started?"
-- Replay events up to the target timestamp

SELECT payload
FROM events
WHERE aggregate_type = 'TestRun'
  AND aggregate_id = '550e8400-e29b-41d4-a716-446655440000'
  AND occurred_at <= '2026-05-11T10:05:00Z'
ORDER BY sequence_number ASC;

-- The application replays these events to reconstruct the state at T+5min
-- This answers: "How many VUs were active? What were the metrics? Had any threshold breached?"
```

---

## Table Count Summary

| Category | Tables | Notes |
|----------|--------|-------|
| Event Store | 2 | events, event_type_registry |
| Read Projections | 5 | proj_test_runs, proj_scenarios, proj_workers, proj_metric_timeseries, proj_ai_analyses |
| Projection Infrastructure | 2 | projection_checkpoints, projection_rebuild_log |
| Snapshot Store | 1 | snapshots |
| Identity & Auth (mutable) | 4 | organizations, users, organization_members, api_tokens |
| **Total** | **14** | Plus projection tables can be added/removed without affecting the event store |

---

## Key Design Decisions

1. **Single event store table with JSONB payloads** — rather than separate tables per event type, all events share one table. This simplifies event replay and cross-aggregate queries. The payload is JSONB for flexibility; the event_type_registry documents the expected schema for each type.

2. **Aggregate-based event grouping** — events are organized by aggregate (TestRun, Scenario, Worker), following DDD (Domain-Driven Design) conventions. The aggregate_id + sequence_number pair enables correct ordering for replay.

3. **Identity/auth tables are NOT event-sourced** — authentication state must be immediately consistent (no eventual consistency for login checks). These four tables are the only mutable state in the system.

4. **Projection checkpoints enable resumable processing** — each projection processor tracks its position in the event stream, enabling crash recovery without reprocessing all events.

5. **Snapshots every N events** — for long-lived aggregates (a test run with thousands of metric events), snapshots avoid replaying the full history. Load the latest snapshot, then replay only events after the snapshot's sequence_number.

6. **Event versioning via event_version field** — when event schemas evolve, the version field enables upcasting (transforming old event shapes to new ones during replay). This avoids breaking existing events.

7. **MetricBucketRecorded as events, not raw samples** — high-frequency metric data is pre-aggregated into bucket events (same 10-second window as the normalized model) before appending to the event store. This prevents the event store from growing at raw-sample rate (10,000 events/second) while preserving the audit trail of what metrics were observed.

8. **Projections are disposable and rebuildable** — any projection can be dropped and rebuilt from the event store. This enables adding new query patterns (e.g., a cost analytics projection) without backfilling data — just replay all CostRecorded events.

9. **Correlation IDs in event metadata** — the metadata JSONB field carries causation_id (which command caused this event) and correlation_id (which user action triggered the chain), enabling distributed tracing of the platform itself.

10. **AI re-analysis via replay** — when a new AI model is released, historical test runs can be re-analyzed by replaying their metric events through the new model, generating fresh AIAnalysisCompleted events. The old analyses are preserved as historical artifacts.
