# Database Schema Documentation

**LoadTest Platform (LTP)** -- Data Model Reference

Version: 0.1.0 | Last updated: 2026-05-12

---

## 1. Entity Relationship Diagram

```
+------------------+       +------------------+       +------------------+
|  organizations   |       |     users        |       | org_members      |
+------------------+       +------------------+       +------------------+
| id          PK   |<---+  | id          PK   |<--+  | id          PK   |
| name             |    |  | email        UQ  |   |  | organization_id FK|--+
| slug         UQ  |    |  | display_name     |   +--| user_id      FK  |  |
| settings   JSONB |    |  | password_hash    |      | role             |  |
| created_at       |    |  | auth_config JSONB|      | permissions JSONB|  |
| updated_at       |    |  | preferences JSONB|      | joined_at        |  |
+------------------+    |  | created_at       |      +------------------+  |
         |              |  | updated_at       |                            |
         |              |  +------------------+                            |
         |              |           |                                      |
         |              |           |  +-----------------------------------+
         |              |           |  |
         v              |           v  v
+------------------+    |  +------------------+
|    projects      |    |  |   api_tokens     |
+------------------+    |  +------------------+
| id          PK   |    +--| organization_id FK|
| organization_id FK|---+  | user_id      FK  |
| name             |       | name             |
| slug             |       | token_hash   UQ  |
| description      |       | token_prefix     |
| config     JSONB |       | scopes     JSONB |
| created_by   FK  |       | expires_at       |
| created_at       |       | last_used_at     |
| updated_at       |       | created_at       |
+------------------+       +------------------+
    |           |
    |           +-----------------------------------+
    v                                               |
+------------------+       +------------------+     |
|  environments    |       |   scenarios      |     |
+------------------+       +------------------+     |
| id          PK   |       | id          PK   |     |
| project_id   FK  |       | project_id   FK  |-----+
| name             |       | name             |
| base_url         |       | description      |
| config     JSONB |       | script_language  |
| created_at       |       | script_content   |
+------------------+       | script_hash      |
         |                 | version          |
         |                 | protocol         |
         |                 | protocol_config  |
         |                 | generation_info  |
         |                 | created_by   FK  |
         |                 | created_at       |
         |                 | updated_at       |
         |                 +------------------+
         |                    |           |
         |                    |           v
         |                    |  +-------------------+
         |                    |  | scenario_sources   |
         |                    |  +-------------------+
         |                    |  | id           PK   |
         |                    |  | scenario_id  FK   |
         |                    |  | source_type       |
         |                    |  | filename          |
         |                    |  | content_type      |
         |                    |  | source_data  JSONB|
         |                    |  | source_raw        |
         |                    |  | file_hash         |
         |                    |  | created_at        |
         |                    |  +-------------------+
         |                    |
         |                    v
         |           +------------------+
         |           |   thresholds     |
         |           +------------------+
         |           | id          PK   |
         |           | scenario_id  FK  |
         |           | metric_name      |
         |           | aggregation      |
         |           | operator         |
         |           | value            |
         |           | abort_on_fail    |
         |           | config     JSONB |
         |           | created_at       |
         |           +------------------+
         |                    |
         v                    v
+-----------------------------------------------------+
|                     test_runs                        |
+-----------------------------------------------------+
| id              PK                                   |
| project_id      FK -> projects                       |
| scenario_id     FK -> scenarios                      |
| environment_id  FK -> environments (nullable)        |
| organization_id FK -> organizations                  |
| status          varchar(30)                          |
| duration_seconds integer                             |
| target_vus      integer                              |
| execution_mode  varchar(30)                          |
| parallelism     integer                              |
| execution_config JSONB                               |
| trigger_context  JSONB                               |
| started_at      timestamptz                          |
| completed_at    timestamptz                          |
| pass            boolean                              |
| summary_metrics JSONB                                |
| created_at      timestamptz                          |
| updated_at      timestamptz                          |
+-----------------------------------------------------+
    |           |           |           |           |
    v           v           v           v           v
+----------+ +----------+ +----------+ +----------+ +----------+
| workers  | | metric_  | | threshold| | trace_   | | ai_      |
|          | | buckets  | | _results | | samples  | | analyses |
+----------+ +----------+ +----------+ +----------+ +----------+
                                                        |
+----------+ +----------+                               |
| run_     | | schedules|                               |
| costs    | |          |                               |
+----------+ +----------+
```

## 2. Table Definitions

### Identity Domain

#### organizations

Top-level tenant entity. All data is scoped by organization.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Organization identifier |
| `name` | varchar(255) | NOT NULL | Display name |
| `slug` | varchar(100) | NOT NULL, UNIQUE | URL-safe identifier |
| `settings` | jsonb | NOT NULL, default `'{}'` | Organization settings (retention, limits) |
| `created_at` | timestamptz | NOT NULL, default now() | Creation timestamp |
| `updated_at` | timestamptz | NOT NULL, default now() | Last modification |

---

#### users

Individual user accounts. Users belong to organizations via `organization_members`.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | User identifier |
| `email` | varchar(255) | NOT NULL, UNIQUE | Login email |
| `display_name` | varchar(255) | NOT NULL | Display name |
| `password_hash` | varchar(255) | nullable | bcrypt hash (null for SSO users) |
| `auth_config` | jsonb | NOT NULL, default `'{}'` | Auth provider config (SSO, MFA) |
| `preferences` | jsonb | NOT NULL, default `'{}'` | UI preferences |
| `created_at` | timestamptz | NOT NULL, default now() | Registration time |
| `updated_at` | timestamptz | NOT NULL, default now() | Last modification |

---

#### organization_members

Junction table linking users to organizations with RBAC roles.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Membership identifier |
| `organization_id` | uuid | NOT NULL, FK -> organizations(id) ON DELETE CASCADE | Organization reference |
| `user_id` | uuid | NOT NULL, FK -> users(id) ON DELETE CASCADE | User reference |
| `role` | varchar(50) | NOT NULL, default `'member'` | Role: `owner`, `admin`, `member`, `viewer` |
| `permissions` | jsonb | NOT NULL, default `'[]'` | Additional granular permissions |
| `joined_at` | timestamptz | NOT NULL, default now() | Membership creation time |

**Indexes:** `UNIQUE(organization_id, user_id)` -- a user has exactly one role per org.

---

### Project Domain

#### projects

Logical grouping of scenarios and test runs within an organization.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Project identifier |
| `organization_id` | uuid | NOT NULL, FK -> organizations(id) ON DELETE CASCADE | Owning organization |
| `name` | varchar(255) | NOT NULL | Project name |
| `slug` | varchar(100) | NOT NULL | URL-safe identifier |
| `description` | text | nullable | Project description |
| `config` | jsonb | NOT NULL, default `'{}'` | Project configuration |
| `created_by` | uuid | NOT NULL, FK -> users(id) | Creator |
| `created_at` | timestamptz | NOT NULL, default now() | Creation time |
| `updated_at` | timestamptz | NOT NULL, default now() | Last modification |

**Indexes:** `UNIQUE(organization_id, slug)` -- slugs unique within org.

---

#### environments

Named target environments for test execution.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Environment identifier |
| `project_id` | uuid | NOT NULL, FK -> projects(id) ON DELETE CASCADE | Parent project |
| `name` | varchar(100) | NOT NULL | Environment name (e.g., "staging", "production") |
| `base_url` | varchar(2048) | NOT NULL | Target base URL |
| `config` | jsonb | NOT NULL, default `'{}'` | Environment-specific variables |
| `created_at` | timestamptz | NOT NULL, default now() | Creation time |

**Indexes:** `UNIQUE(project_id, name)` -- environment names unique within project.

---

#### scenarios

Versioned load test script definitions.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Scenario identifier |
| `project_id` | uuid | NOT NULL, FK -> projects(id) ON DELETE CASCADE | Parent project |
| `name` | varchar(255) | NOT NULL | Scenario name |
| `description` | text | nullable | Description |
| `script_language` | varchar(20) | NOT NULL, default `'javascript'` | `javascript`, `typescript`, `yaml` |
| `script_content` | text | NOT NULL | Full script source code |
| `script_hash` | varchar(64) | NOT NULL | SHA-256 hash of script_content |
| `version` | integer | NOT NULL, default 1 | Auto-incrementing version number |
| `protocol` | varchar(50) | NOT NULL, default `'http'` | `http`, `grpc`, `websocket`, `browser` |
| `protocol_config` | jsonb | NOT NULL, default `'{}'` | Protocol-specific settings |
| `generation_info` | jsonb | nullable | AI generation metadata (model, tokens, source) |
| `created_by` | uuid | NOT NULL, FK -> users(id) | Creator |
| `created_at` | timestamptz | NOT NULL, default now() | Creation time |
| `updated_at` | timestamptz | NOT NULL, default now() | Last modification |

---

#### scenario_sources

Source files used for AI-generated scenarios (OpenAPI specs, HAR files).

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Source identifier |
| `scenario_id` | uuid | NOT NULL, FK -> scenarios(id) ON DELETE CASCADE | Parent scenario |
| `source_type` | varchar(50) | NOT NULL | `openapi_spec`, `har_file`, `proto_file` |
| `filename` | varchar(255) | nullable | Original filename |
| `content_type` | varchar(100) | nullable | MIME type |
| `source_data` | jsonb | nullable | Parsed source data |
| `source_raw` | text | nullable | Raw source content |
| `file_hash` | varchar(64) | nullable | SHA-256 hash of source |
| `created_at` | timestamptz | NOT NULL, default now() | Upload time |

---

### Execution Domain

#### test_runs

Individual test execution records with summary metrics.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Run identifier |
| `project_id` | uuid | NOT NULL, FK -> projects(id) | Parent project |
| `scenario_id` | uuid | NOT NULL, FK -> scenarios(id) | Scenario executed |
| `environment_id` | uuid | nullable, FK -> environments(id) | Target environment |
| `organization_id` | uuid | NOT NULL, FK -> organizations(id) | Owning organization (denormalized for tenant query performance) |
| `status` | varchar(30) | NOT NULL, default `'pending'` | `pending`, `initializing`, `running`, `stopping`, `completed`, `failed`, `cancelled` |
| `duration_seconds` | integer | NOT NULL | Configured test duration |
| `target_vus` | integer | NOT NULL | Configured VU count |
| `execution_mode` | varchar(30) | NOT NULL, default `'local'` | `local`, `kubernetes`, `lambda` |
| `parallelism` | integer | default 1 | Worker count for distributed execution |
| `execution_config` | jsonb | NOT NULL, default `'{}'` | Mode-specific configuration |
| `trigger_context` | jsonb | NOT NULL, default `'{}'` | Trigger metadata (CI commit, branch, PR) |
| `started_at` | timestamptz | nullable | Actual start time |
| `completed_at` | timestamptz | nullable | Actual completion time |
| `pass` | boolean | nullable | Overall pass/fail verdict |
| `summary_metrics` | jsonb | nullable | Aggregated summary (SummaryMetrics type) |
| `created_at` | timestamptz | NOT NULL, default now() | Record creation time |
| `updated_at` | timestamptz | NOT NULL, default now() | Last status update |

**Indexes:**
- `(project_id, started_at)` -- project run listing sorted by time
- `(scenario_id)` -- find runs for a scenario (baseline lookup)
- `(organization_id)` -- tenant-scoped queries
- GIN on `trigger_context` -- query by CI metadata (branch, PR number)

---

#### workers

Worker instances within a distributed test run.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Worker identifier |
| `test_run_id` | uuid | NOT NULL, FK -> test_runs(id) ON DELETE CASCADE | Parent test run |
| `worker_index` | integer | NOT NULL | Zero-based worker index |
| `status` | varchar(30) | NOT NULL, default `'pending'` | `pending`, `provisioning`, `ready`, `running`, `completed`, `failed` |
| `vus_assigned` | integer | NOT NULL | VUs assigned to this worker |
| `runtime_config` | jsonb | NOT NULL, default `'{}'` | Worker-specific configuration |
| `resource_usage` | jsonb | nullable | CPU, memory, network metrics |
| `started_at` | timestamptz | nullable | Worker start time |
| `completed_at` | timestamptz | nullable | Worker completion time |
| `error_message` | text | nullable | Error details on failure |
| `created_at` | timestamptz | NOT NULL, default now() | Record creation |
| `updated_at` | timestamptz | NOT NULL, default now() | Last status update |

**Indexes:** `UNIQUE(test_run_id, worker_index)` -- unique worker per run.

---

#### metric_buckets

Time-windowed metric aggregations. This is the highest-volume table, partitioned by month.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Bucket identifier |
| `test_run_id` | uuid | NOT NULL, FK -> test_runs(id) ON DELETE CASCADE | Parent test run |
| `bucket_start` | timestamptz | NOT NULL | Bucket window start time |
| `bucket_seconds` | integer | NOT NULL, default 10 | Bucket window duration |
| `method` | varchar(10) | nullable | HTTP method (GET, POST, etc.) |
| `url_pattern` | varchar(2048) | nullable | Normalized URL pattern |
| `status_code` | smallint | nullable | HTTP response status code |
| `protocol` | varchar(20) | default `'http'` | Protocol identifier |
| `request_count` | integer | NOT NULL, default 0 | Requests in this bucket |
| `error_count` | integer | NOT NULL, default 0 | Errors in this bucket |
| `avg_ms` | double precision | nullable | Mean response time |
| `p50_ms` | double precision | nullable | 50th percentile (median) |
| `p90_ms` | double precision | nullable | 90th percentile |
| `p95_ms` | double precision | nullable | 95th percentile |
| `p99_ms` | double precision | nullable | 99th percentile |
| `min_ms` | double precision | nullable | Minimum response time |
| `max_ms` | double precision | nullable | Maximum response time |
| `protocol_metrics` | jsonb | nullable | Protocol-specific data |
| `active_vus` | integer | nullable | Active VUs at bucket boundary |
| `created_at` | timestamptz | NOT NULL, default now() | Ingestion time |

**Indexes:**
- `(test_run_id, bucket_start)` -- time-series queries for a run
- `(test_run_id, method, url_pattern)` -- per-endpoint queries

---

#### thresholds

Pass/fail rules defined against scenario metrics.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Threshold identifier |
| `scenario_id` | uuid | NOT NULL, FK -> scenarios(id) ON DELETE CASCADE | Parent scenario |
| `metric_name` | varchar(100) | NOT NULL | Metric name (e.g., `http_req_duration`) |
| `aggregation` | varchar(20) | NOT NULL | `p50`, `p90`, `p95`, `p99`, `avg`, `max`, `rate`, `count` |
| `operator` | varchar(5) | NOT NULL | `<`, `<=`, `>`, `>=`, `==` |
| `value` | double precision | NOT NULL | Threshold value |
| `abort_on_fail` | boolean | default false | Abort test immediately on breach |
| `config` | jsonb | NOT NULL, default `'{}'` | Additional configuration |
| `created_at` | timestamptz | NOT NULL, default now() | Creation time |

---

#### threshold_results

Evaluated threshold outcomes for a specific test run.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Result identifier |
| `test_run_id` | uuid | NOT NULL, FK -> test_runs(id) ON DELETE CASCADE | Test run evaluated |
| `threshold_id` | uuid | NOT NULL, FK -> thresholds(id) | Threshold definition |
| `passed` | boolean | NOT NULL | Whether threshold was met |
| `actual_value` | double precision | NOT NULL | Observed metric value |
| `evaluated_at` | timestamptz | NOT NULL, default now() | Evaluation time |

---

#### trace_samples

Sampled requests with W3C trace context for distributed trace correlation.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Sample identifier |
| `test_run_id` | uuid | NOT NULL, FK -> test_runs(id) ON DELETE CASCADE | Parent test run |
| `method` | varchar(10) | NOT NULL | HTTP method |
| `url` | varchar(2048) | NOT NULL | Full request URL |
| `response_time_ms` | double precision | NOT NULL | Response time in milliseconds |
| `sampled_at` | timestamptz | NOT NULL | When the request was made |
| `trace_context` | jsonb | NOT NULL | W3C trace context (trace_id, span_id, attributes) |
| `created_at` | timestamptz | NOT NULL, default now() | Record creation time |

**Indexes:**
- `(test_run_id, response_time_ms)` -- slowest request queries
- GIN on `trace_context` -- query by trace_id or span_id

---

### Operations Domain

#### ai_analyses

AI-generated analysis results stored for each test run.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Analysis identifier |
| `test_run_id` | uuid | NOT NULL, FK -> test_runs(id) ON DELETE CASCADE | Analyzed test run |
| `analysis_type` | varchar(50) | NOT NULL | `summary`, `bottleneck`, `regression`, `capacity_plan` |
| `model_id` | varchar(100) | NOT NULL | Claude model used (e.g., `claude-sonnet-4-20250514`) |
| `prompt_tokens` | integer | nullable | Input tokens consumed |
| `completion_tokens` | integer | nullable | Output tokens consumed |
| `output` | jsonb | NOT NULL | Structured analysis output (findings, recommendations) |
| `created_at` | timestamptz | NOT NULL, default now() | Analysis time |

---

#### schedules

Cron-based recurring test execution configurations.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Schedule identifier |
| `project_id` | uuid | NOT NULL, FK -> projects(id) ON DELETE CASCADE | Parent project |
| `scenario_id` | uuid | NOT NULL, FK -> scenarios(id) | Scenario to execute |
| `environment_id` | uuid | nullable, FK -> environments(id) | Target environment |
| `name` | varchar(255) | NOT NULL | Schedule name |
| `cron_expression` | varchar(100) | NOT NULL | Cron expression (e.g., `0 2 * * *`) |
| `timezone` | varchar(50) | NOT NULL, default `'UTC'` | IANA timezone |
| `enabled` | boolean | NOT NULL, default true | Whether schedule is active |
| `run_config` | jsonb | NOT NULL | Run parameters (VUs, duration, mode) |
| `last_run_at` | timestamptz | nullable | Last execution time |
| `next_run_at` | timestamptz | nullable | Next scheduled execution |
| `created_by` | uuid | NOT NULL, FK -> users(id) | Creator |
| `created_at` | timestamptz | NOT NULL, default now() | Creation time |
| `updated_at` | timestamptz | NOT NULL, default now() | Last modification |

**Indexes:** Partial index on `(next_run_at) WHERE enabled = TRUE` -- efficient schedule polling.

---

#### api_tokens

Hashed API tokens for programmatic access.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Token record identifier |
| `organization_id` | uuid | NOT NULL, FK -> organizations(id) ON DELETE CASCADE | Owning organization |
| `user_id` | uuid | NOT NULL, FK -> users(id) | Token creator |
| `name` | varchar(255) | NOT NULL | Human-readable name |
| `token_hash` | varchar(64) | NOT NULL, UNIQUE | SHA-256 hash of the raw token |
| `token_prefix` | varchar(8) | NOT NULL | First 8 characters for identification |
| `scopes` | jsonb | NOT NULL, default `'[]'` | Permission scopes (string array) |
| `expires_at` | timestamptz | nullable | Expiration time |
| `last_used_at` | timestamptz | nullable | Last authentication time |
| `created_at` | timestamptz | NOT NULL, default now() | Creation time |

**Indexes:** `(token_hash)` -- constant-time token lookup during authentication.

---

#### run_costs

Computed infrastructure cost breakdown per test run.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | uuid | PK, default random | Cost record identifier |
| `test_run_id` | uuid | NOT NULL, FK -> test_runs(id) ON DELETE CASCADE | Test run |
| `total_cost_usd` | double precision | NOT NULL, default 0 | Total cost in USD |
| `breakdown` | jsonb | NOT NULL | Cost breakdown by category (compute, AI, data transfer) |
| `created_at` | timestamptz | NOT NULL, default now() | Calculation time |

---

## 3. Partition Strategy

The `metric_buckets` table is the highest-volume table in the system. A single test run with 500 VUs targeting 10 endpoints for 10 minutes produces approximately 600 bucket rows (10 endpoints x 60 buckets). At enterprise scale with hundreds of runs per day, this table can grow to millions of rows per month.

### Range Partitioning by Month

The `metric_buckets` table uses PostgreSQL range partitioning on the `bucket_start` column:

```sql
-- Parent table definition (range partitioned)
CREATE TABLE metric_buckets (
    ...
) PARTITION BY RANGE (bucket_start);

-- Monthly partitions created automatically
CREATE TABLE metric_buckets_202605 PARTITION OF metric_buckets
    FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');

CREATE TABLE metric_buckets_202606 PARTITION OF metric_buckets
    FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
```

### Automatic Partition Management

The `@loadtest/db` package provides `generatePartitionSQL()` for creating partitions ahead of time:

```typescript
import { generatePartitionSQL, type PartitionConfig } from '@loadtest/db';

const config: PartitionConfig = {
  tableName: 'metric_buckets',
  partitionKey: 'bucket_start',
  interval: 'monthly',
  retentionDays: 90,
};

// Generate SQL for the next month
const sql = generatePartitionSQL(config, new Date('2026-06-01'));
// => CREATE TABLE IF NOT EXISTS metric_buckets_202606
//    PARTITION OF metric_buckets
//    FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
```

A scheduled job creates partitions 1 month ahead and drops partitions older than the retention window.

### Partition Benefits

- **Query performance:** Queries filtered by time range (e.g., metrics for a specific run) only scan relevant partitions via partition pruning
- **Maintenance:** Old partitions can be dropped instantly (`DROP TABLE metric_buckets_202603`) instead of running expensive DELETE queries
- **Vacuum efficiency:** Each partition is vacuumed independently, preventing table bloat

---

## 4. Retention and Purge Policies

| Data Type | Retention | Purge Method |
|-----------|-----------|--------------|
| Detailed metric buckets | 90 days | Drop monthly partition |
| Trace samples | 90 days | Bulk DELETE with partition-aligned timestamp filter |
| Test run summaries | 1 year | Soft delete, then hard purge after 1 year |
| AI analyses | 1 year | Cascade delete with test run |
| Cost records | Indefinite | Never purged |
| Organizations, users | Indefinite | Manual deletion only |

The purge job runs daily and:
1. Identifies monthly partitions older than 90 days
2. Drops the entire partition (`DROP TABLE metric_buckets_YYYYMM`)
3. Deletes trace samples with `sampled_at` older than 90 days
4. Marks test runs older than 1 year for archival

When detailed metrics have been purged for a run older than 90 days, the API returns the `summary_metrics` JSONB from the `test_runs` table and indicates that per-bucket data is no longer available.

---

## 5. Migration Strategy

Migrations are managed by **Drizzle Kit**, which generates SQL migration files from schema changes.

### Workflow

```bash
# Generate migration from schema changes
pnpm --filter @loadtest/db drizzle-kit generate

# Apply migrations
pnpm --filter @loadtest/db migrate

# Rollback last migration
pnpm --filter @loadtest/db migrate:down
```

### Migration File Structure

```
packages/db/
  src/
    schema/         # Drizzle table definitions (source of truth)
    migrations/     # Generated SQL migration files
    migrate.ts      # Forward migration runner
    migrate-down.ts # Rollback runner
  seeds/
    dev-seed.ts     # Development seed data
```

### Conventions

- Schema definitions in `packages/db/src/schema/` are the single source of truth
- Drizzle Kit generates migration SQL by diffing the current schema against the database
- Migrations are applied in order during deployment
- Seed data is applied only in development and test environments
- The `@loadtest/db` package exports `createDb()` which initializes a Drizzle client with all schema modules

---

## 6. Index Strategy and Query Optimization

### Primary Query Patterns

| Query | Tables | Indexes Used |
|-------|--------|-------------|
| List runs for a project | `test_runs` | `(project_id, started_at)` |
| Find baseline run for regression | `test_runs` | `(scenario_id)` + filter on `pass = true` |
| Tenant-scoped run listing | `test_runs` | `(organization_id)` |
| CI-triggered run lookup | `test_runs` | GIN on `trigger_context` |
| Time-series metrics for a run | `metric_buckets` | `(test_run_id, bucket_start)` + partition pruning |
| Per-endpoint metrics | `metric_buckets` | `(test_run_id, method, url_pattern)` |
| Slowest traces | `trace_samples` | `(test_run_id, response_time_ms)` |
| Trace correlation lookup | `trace_samples` | GIN on `trace_context` |
| Token authentication | `api_tokens` | `(token_hash)` |
| Next schedule to run | `schedules` | Partial: `(next_run_at) WHERE enabled = TRUE` |
| Org member lookup | `organization_members` | `UNIQUE(organization_id, user_id)` |

### JSONB Index Strategy

GIN indexes are used on two JSONB columns where query-time filtering is required:

1. **`test_runs.trigger_context`** -- enables querying runs by CI metadata:
   ```sql
   SELECT * FROM test_runs
   WHERE trigger_context @> '{"type": "ci", "branch": "main"}'::jsonb;
   ```

2. **`trace_samples.trace_context`** -- enables trace correlation queries:
   ```sql
   SELECT * FROM trace_samples
   WHERE trace_context @> '{"trace_id": "4bf92f3577b34da6a3ce929d0e0e4736"}'::jsonb;
   ```

### Denormalization Decisions

- `test_runs.organization_id` is denormalized from `projects.organization_id` to avoid a JOIN on every tenant-scoped query. This is the most frequently filtered column and the JOIN cost is not justified.
- `test_runs.summary_metrics` stores an aggregated JSONB summary to avoid recomputing from `metric_buckets` on every run detail view. This data is immutable once the run completes.
