# Data Model: AI-Powered Load Testing Platform

**Date**: 2026-05-12
**Approach**: Hybrid Relational + JSONB (Data Model Suggestion 3)
**Tables**: 17

## Entity Relationship Overview

```text
Organization (1) ──< (N) OrganizationMember >── (1) User
Organization (1) ──< (N) Project
Organization (1) ──< (N) ApiToken
Project (1) ──< (N) Environment
Project (1) ──< (N) Scenario
Project (1) ──< (N) Schedule
Project (1) ──< (N) TestRun
Scenario (1) ──< (N) ScenarioSource
Scenario (1) ──< (N) Threshold
Scenario (1) ──< (N) TestRun
TestRun (1) ──< (N) Worker
TestRun (1) ──< (N) MetricBucket
TestRun (1) ──< (N) ThresholdResult
TestRun (1) ──< (N) TraceSample
TestRun (1) ──< (N) AIAnalysis
TestRun (1) ──< (1) RunCost
```

## Entities

### Organization

Top-level tenant boundary. All data access is scoped by organization ID.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| name | VARCHAR(255) | NOT NULL | Display name |
| slug | VARCHAR(100) | NOT NULL, UNIQUE | URL-safe identifier |
| settings | JSONB | NOT NULL, DEFAULT '{}' | Plan, limits, integrations, billing |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

### User

Self-registered platform user. Unique by email.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| email | VARCHAR(255) | NOT NULL, UNIQUE | Login identifier |
| display_name | VARCHAR(255) | NOT NULL | |
| password_hash | VARCHAR(255) | | bcrypt/argon2 hash |
| auth_config | JSONB | NOT NULL, DEFAULT '{}' | Provider, MFA settings |
| preferences | JSONB | NOT NULL, DEFAULT '{}' | Theme, timezone, defaults |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

### OrganizationMember

Join table: User belongs to Organization with a role.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| organization_id | UUID | NOT NULL, FK organizations | CASCADE delete |
| user_id | UUID | NOT NULL, FK users | CASCADE delete |
| role | VARCHAR(50) | NOT NULL, DEFAULT 'member' | owner/admin/member/viewer |
| permissions | JSONB | NOT NULL, DEFAULT '[]' | Fine-grained scope overrides |
| joined_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

**Unique**: (organization_id, user_id)

### Project

Logical grouping of scenarios and test runs within an organization.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| organization_id | UUID | NOT NULL, FK organizations | CASCADE delete |
| name | VARCHAR(255) | NOT NULL | |
| slug | VARCHAR(100) | NOT NULL | URL-safe within org |
| description | TEXT | | |
| config | JSONB | NOT NULL, DEFAULT '{}' | Target URL, defaults, notifications, observability, AI config |
| created_by | UUID | NOT NULL, FK users | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

**Unique**: (organization_id, slug)

### Environment

Named target environment with configuration variables.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| project_id | UUID | NOT NULL, FK projects | CASCADE delete |
| name | VARCHAR(100) | NOT NULL | e.g., staging, production |
| base_url | VARCHAR(2048) | NOT NULL | Target service URL |
| config | JSONB | NOT NULL, DEFAULT '{}' | Variables, headers, TLS config |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

**Unique**: (project_id, name)

### Scenario

Versioned load test script. Version increments on script content changes.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| project_id | UUID | NOT NULL, FK projects | CASCADE delete |
| name | VARCHAR(255) | NOT NULL | |
| description | TEXT | | |
| script_language | VARCHAR(20) | NOT NULL, DEFAULT 'javascript' | javascript/typescript/yaml |
| script_content | TEXT | NOT NULL | Full script source |
| script_hash | VARCHAR(64) | NOT NULL | SHA-256 of content |
| version | INTEGER | NOT NULL, DEFAULT 1 | Incremented on content change |
| protocol | VARCHAR(50) | NOT NULL, DEFAULT 'http' | http/grpc/websocket/browser |
| protocol_config | JSONB | NOT NULL, DEFAULT '{}' | Protocol-specific settings |
| generation_info | JSONB | | AI generation provenance |
| created_by | UUID | NOT NULL, FK users | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

### ScenarioSource

Large source files (OpenAPI specs, HAR captures) stored separately from scenario.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| scenario_id | UUID | NOT NULL, FK scenarios | CASCADE delete |
| source_type | VARCHAR(50) | NOT NULL | openapi_spec/har_file/proto_file |
| filename | VARCHAR(255) | | Original filename |
| content_type | VARCHAR(100) | | MIME type |
| source_data | JSONB | | Parsed structured data |
| source_raw | TEXT | | Raw text (YAML, proto) |
| file_hash | VARCHAR(64) | | SHA-256 |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

### TestRun

Single execution of a scenario. Subject to retention policy: summary kept 1 year.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| project_id | UUID | NOT NULL, FK projects | |
| scenario_id | UUID | NOT NULL, FK scenarios | |
| environment_id | UUID | FK environments | Optional |
| organization_id | UUID | NOT NULL, FK organizations | Denormalized for tenant query |
| status | VARCHAR(30) | NOT NULL, DEFAULT 'pending' | See state machine below |
| duration_seconds | INTEGER | NOT NULL | Configured duration |
| target_vus | INTEGER | NOT NULL | |
| execution_mode | VARCHAR(30) | NOT NULL, DEFAULT 'local' | local/kubernetes/lambda |
| parallelism | INTEGER | DEFAULT 1 | Worker count |
| execution_config | JSONB | NOT NULL, DEFAULT '{}' | Mode-specific config |
| trigger_context | JSONB | NOT NULL, DEFAULT '{}' | Trigger source metadata |
| started_at | TIMESTAMPTZ | | |
| completed_at | TIMESTAMPTZ | | |
| pass | BOOLEAN | | NULL until completed |
| summary_metrics | JSONB | | Denormalized aggregation |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

**TestRun State Machine**:

```text
pending → initializing → running → completed
                           ↓         ↑
                         stopping ───┘
                           ↓
pending → initializing → running → failed
                                 → cancelled
```

### Worker

Execution unit within a distributed test run.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| test_run_id | UUID | NOT NULL, FK test_runs | CASCADE delete |
| worker_index | INTEGER | NOT NULL | 0-based |
| status | VARCHAR(30) | NOT NULL, DEFAULT 'pending' | pending/provisioning/ready/running/completed/failed |
| vus_assigned | INTEGER | NOT NULL | |
| runtime_config | JSONB | NOT NULL, DEFAULT '{}' | Pod name, Lambda ARN, etc. |
| resource_usage | JSONB | | CPU, memory, network snapshots |
| started_at | TIMESTAMPTZ | | |
| completed_at | TIMESTAMPTZ | | |
| error_message | TEXT | | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

**Unique**: (test_run_id, worker_index)

### MetricBucket

Time-windowed metric aggregation per endpoint. Subject to 90-day retention purge.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| test_run_id | UUID | NOT NULL, FK test_runs | CASCADE delete |
| bucket_start | TIMESTAMPTZ | NOT NULL | Window start time |
| bucket_seconds | INTEGER | NOT NULL, DEFAULT 10 | Window duration |
| method | VARCHAR(10) | | HTTP method |
| url_pattern | VARCHAR(2048) | | Normalized URL |
| status_code | SMALLINT | | |
| protocol | VARCHAR(20) | DEFAULT 'http' | |
| request_count | INTEGER | NOT NULL, DEFAULT 0 | |
| error_count | INTEGER | NOT NULL, DEFAULT 0 | |
| avg_ms | DOUBLE PRECISION | | |
| p50_ms | DOUBLE PRECISION | | |
| p90_ms | DOUBLE PRECISION | | |
| p95_ms | DOUBLE PRECISION | | |
| p99_ms | DOUBLE PRECISION | | |
| min_ms | DOUBLE PRECISION | | |
| max_ms | DOUBLE PRECISION | | |
| protocol_metrics | JSONB | | Protocol-specific (TTFB, CWV, etc.) |
| active_vus | INTEGER | | VU snapshot at bucket time |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

**Partitioned by**: `created_at` (monthly range partitions, pruned at 90 days)

### Threshold

Pass/fail rule defined on a metric aggregation.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| scenario_id | UUID | NOT NULL, FK scenarios | CASCADE delete |
| metric_name | VARCHAR(100) | NOT NULL | e.g., http_req_duration |
| aggregation | VARCHAR(20) | NOT NULL | p50/p90/p95/p99/avg/max/rate/count |
| operator | VARCHAR(5) | NOT NULL | </<=/>/>=/== |
| value | DOUBLE PRECISION | NOT NULL | Target value |
| abort_on_fail | BOOLEAN | DEFAULT FALSE | Stop test on breach |
| config | JSONB | NOT NULL, DEFAULT '{}' | Selector, SLO ref, grace period |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

### ThresholdResult

Evaluation outcome for a threshold against a specific test run.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| test_run_id | UUID | NOT NULL, FK test_runs | CASCADE delete |
| threshold_id | UUID | NOT NULL, FK thresholds | |
| passed | BOOLEAN | NOT NULL | |
| actual_value | DOUBLE PRECISION | NOT NULL | Observed metric value |
| evaluated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

### TraceSample

Sampled request with W3C trace context. Subject to 90-day retention purge.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| test_run_id | UUID | NOT NULL, FK test_runs | CASCADE delete |
| method | VARCHAR(10) | NOT NULL | |
| url | VARCHAR(2048) | NOT NULL | |
| response_time_ms | DOUBLE PRECISION | NOT NULL | |
| sampled_at | TIMESTAMPTZ | NOT NULL | |
| trace_context | JSONB | NOT NULL | trace_id, span_id, attributes, bottleneck |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

**Partitioned by**: `created_at` (monthly, pruned at 90 days)

### AIAnalysis

AI-generated analysis of a test run.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| test_run_id | UUID | NOT NULL, FK test_runs | CASCADE delete |
| analysis_type | VARCHAR(50) | NOT NULL | summary/bottleneck/regression/capacity_plan |
| model_id | VARCHAR(100) | NOT NULL | e.g., claude-sonnet-4-20250514 |
| prompt_tokens | INTEGER | | |
| completion_tokens | INTEGER | | |
| output | JSONB | NOT NULL | Summary, findings, capacity estimate |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

### Schedule

Cron-based recurring test execution configuration.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| project_id | UUID | NOT NULL, FK projects | CASCADE delete |
| scenario_id | UUID | NOT NULL, FK scenarios | |
| environment_id | UUID | FK environments | Optional |
| name | VARCHAR(255) | NOT NULL | |
| cron_expression | VARCHAR(100) | NOT NULL | |
| timezone | VARCHAR(50) | NOT NULL, DEFAULT 'UTC' | |
| enabled | BOOLEAN | NOT NULL, DEFAULT TRUE | |
| run_config | JSONB | NOT NULL | Duration, VUs, mode, parallelism |
| last_run_at | TIMESTAMPTZ | | |
| next_run_at | TIMESTAMPTZ | | |
| created_by | UUID | NOT NULL, FK users | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

### ApiToken

Scoped authentication token for CI/CD and programmatic access.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| organization_id | UUID | NOT NULL, FK organizations | CASCADE delete |
| user_id | UUID | NOT NULL, FK users | Creator |
| name | VARCHAR(255) | NOT NULL | Human label |
| token_hash | VARCHAR(64) | NOT NULL, UNIQUE | SHA-256 of raw token |
| token_prefix | VARCHAR(8) | NOT NULL | First 8 chars for identification |
| scopes | JSONB | NOT NULL, DEFAULT '[]' | Array of scope strings |
| expires_at | TIMESTAMPTZ | | NULL = no expiry |
| last_used_at | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

### RunCost

Computed infrastructure cost breakdown for a completed test run.

| Field | Type | Constraints | Notes |
| --- | --- | --- | --- |
| id | UUID | PK, auto-generated | |
| test_run_id | UUID | NOT NULL, FK test_runs | CASCADE delete |
| total_cost_usd | DOUBLE PRECISION | NOT NULL, DEFAULT 0 | Aggregate for sorting/summing |
| breakdown | JSONB | NOT NULL | Compute, data transfer, AI, storage costs by category |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |

## Indexes

Key indexes for query performance:

- `test_runs(project_id, started_at DESC)` — run listing
- `test_runs(scenario_id)` — baseline lookup for regression
- `test_runs(organization_id)` — tenant scoping
- `test_runs USING GIN (trigger_context)` — CI/CD branch queries
- `metric_buckets(test_run_id, bucket_start)` — time-series charts
- `metric_buckets(test_run_id, method, url_pattern)` — endpoint table
- `trace_samples(test_run_id, response_time_ms DESC)` — slowest traces
- `trace_samples USING GIN (trace_context)` — trace ID lookups
- `api_tokens(token_hash)` — token authentication lookup
- `schedules(next_run_at) WHERE enabled = TRUE` — scheduler polling

## Retention Policy

| Data Type | Retention | Mechanism |
| --- | --- | --- |
| MetricBucket | 90 days | Monthly partition pruning via pg_cron |
| TraceSample | 90 days | Monthly partition pruning via pg_cron |
| TestRun (summary_metrics) | 1 year | Separate retention; summary JSONB preserved after metric purge |
| TestRun (row itself) | 1 year | Deleted after 1 year via scheduled job |
| All other entities | Indefinite | No automatic purge |
