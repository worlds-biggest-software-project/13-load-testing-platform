# Research: AI-Powered Load Testing Platform

**Date**: 2026-05-12
**Phase**: 0 — Outline & Research

## Technology Decisions

### 1. HTTP Client Library

**Decision**: undici (Node.js built-in HTTP/1.1 client) + native `node:http2` module
**Rationale**: undici is the fastest Node.js HTTP client, already bundled with Node.js 22+. It provides a diagnostics channel for sub-millisecond timing instrumentation without monkey-patching. The native `http2` module handles ALPN negotiation for H2 connections.
**Alternatives considered**:
- `got` — higher-level but slower due to convenience wrapping; timing hooks less granular
- `axios` — no HTTP/2 support; heavier bundle; timing requires interceptors
- `node-fetch` — minimal API; no built-in timing instrumentation

### 2. HDR Histogram Implementation

**Decision**: `hdr-histogram-js` (JavaScript port of Gil Tene's HdrHistogram)
**Rationale**: Provides O(1) recording and O(1) percentile queries with configurable precision. The 3-significant-digit configuration yields < 0.1% error for latency values up to 60 seconds — exceeding our < 1% accuracy requirement (FR-003).
**Alternatives considered**:
- `tdigest` — streaming approximation; more memory-efficient but higher error at tail percentiles (p99)
- Custom fixed-bucket histogram — simpler but fixed precision across the value range
- `ddsketch` — Datadog's sketch; good accuracy but less mature JS implementation

### 3. Database Schema Approach

**Decision**: Hybrid Relational + JSONB (Data Model Suggestion 3)
**Rationale**: 17 tables with relational backbone for core entities (runs, scenarios, metrics) and JSONB for variable data (protocol-specific configs, execution mode configs, AI findings). Matches the PostgreSQL JSONB-heavy patterns used by GitLab and Stripe. Avoids table explosion for multi-protocol support (adding gRPC/WebSocket requires no DDL changes).
**Alternatives considered**:
- Fully normalized (Suggestion 1) — 20+ tables; cleaner foreign keys but NULL-heavy wide tables for protocol-specific fields
- EAV pattern (Suggestion 2) — maximum flexibility but terrible query performance for analytics
- Suggestion 4 (TimescaleDB-first) — best for time-series but adds operational complexity for MVP

### 4. Real-Time Metric Transport

**Decision**: Redis Streams
**Rationale**: Lightweight pub/sub with persistence. Workers publish metric buckets to a stream keyed by test run ID; the aggregation service consumes with a consumer group. Redis Streams support automatic message acknowledgment and dead-letter handling. No Kafka dependency for MVP.
**Alternatives considered**:
- Apache Kafka — production-grade streaming but massive operational overhead for a dev tool
- NATS — simpler but lacks the persistence guarantees of Redis Streams
- Direct HTTP push from workers — simpler but loses buffering under burst; no replay on aggregator restart

### 5. Script Sandboxing

**Decision**: Node.js `vm.Module` API (ES modules in isolated contexts)
**Rationale**: Provides module-level isolation without spawning child processes. The `vm.createContext` function creates a sandbox with only whitelisted globals (`@loadtest/core` runtime API). Filesystem and network access beyond the test target are excluded from the sandbox context.
**Alternatives considered**:
- `isolated-vm` — V8 isolate with memory limits; stronger isolation but does not support async I/O needed for HTTP requests
- Worker threads — process-level isolation but heavier; share memory via SharedArrayBuffer which complicates security
- Deno subprocesses — strongest sandbox but requires users to install Deno runtime

### 6. AI Structured Output

**Decision**: Claude API `tool_use` with typed Zod schemas
**Rationale**: The Anthropic `tool_use` feature forces structured JSON output matching a defined schema. Combined with Zod schema definitions in the `@loadtest/ai` package, this provides compile-time type safety for AI outputs. Token usage is returned in the API response for cost tracking (Constitution Principle III).
**Alternatives considered**:
- Free-text parsing with regex — fragile; fails on format variations
- JSON mode without schema enforcement — risk of missing fields or wrong types
- Function calling via OpenAI-compatible API — would break vendor lock-in to Anthropic per constitution

### 7. Kubernetes Operator Framework

**Decision**: kubebuilder (Go, CNCF)
**Rationale**: kubebuilder is the standard operator framework, generating CRD types, RBAC manifests, and controller scaffolding. The controller-runtime library handles leader election, informer caching, and reconciliation loop mechanics. All production-grade K8s operators (cert-manager, ArgoCD, Prometheus Operator) use this pattern.
**Alternatives considered**:
- Operator SDK (Go) — wraps kubebuilder with additional scaffolding; extra abstraction layer without significant benefit
- kopf (Python) — simpler but less mature; no controller-runtime equivalent; poor for high-throughput reconciliation
- TypeScript operator (custom) — no mature controller-runtime equivalent; client-go is the only production-grade K8s client

### 8. Frontend Charting

**Decision**: Recharts (time-series) + Tremor (dashboard cards)
**Rationale**: Recharts is a React-native charting library with responsive design, composable API, and strong TypeScript support. Tremor provides pre-built dashboard card components (KPI cards, bar charts, area charts) that integrate with Tailwind CSS. Both avoid the D3 learning curve.
**Alternatives considered**:
- Nivo — beautiful but heavier bundle; overkill for time-series dashboards
- Chart.js via react-chartjs-2 — imperative API doesn't compose well with React Server Components
- D3 directly — maximum flexibility but significant implementation time for standard chart types

### 9. Metric Export Push Connectors

**Decision**: Prometheus remote-write protocol as the primary push mechanism, with thin adapters for Grafana Cloud and Datadog
**Rationale**: Prometheus remote-write is a standardized protocol (now under OpenMetrics/CNCF). Grafana Cloud natively accepts remote-write. Datadog has a Prometheus remote-write endpoint. Building one connector covers both, plus any other Prometheus-compatible backend.
**Alternatives considered**:
- Native Datadog API client — vendor-specific; duplicates effort
- OpenTelemetry Collector sidecar — powerful but adds deployment complexity
- StatsD — legacy protocol; no built-in histogram support

### 10. Data Retention Implementation

**Decision**: PostgreSQL partition pruning + scheduled pg_cron job
**Rationale**: The `metric_buckets` and `trace_samples` tables will be range-partitioned by `created_at` (monthly partitions). A pg_cron job runs daily to drop partitions older than 90 days. Run summaries in `test_runs.summary_metrics` persist for 1 year (separate retention). This avoids application-level deletion queries that lock tables.
**Alternatives considered**:
- Application-level DELETE with LIMIT — risks lock contention on large tables
- TimescaleDB retention policies — elegant but adds a PostgreSQL extension dependency
- Soft delete with background reaper — wastes storage; complicates queries with WHERE clauses
