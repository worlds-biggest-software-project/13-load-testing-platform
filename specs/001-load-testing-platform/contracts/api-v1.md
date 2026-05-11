# API Contract: REST API v1

**Base URL**: `/api/v1`
**Auth**: JWT Bearer (web UI) or API Token (`Authorization: Bearer lt_...`)
**Content-Type**: `application/json`
**Tenant Scoping**: All endpoints scoped by organization from auth context

## Authentication

### POST /auth/register

Create a user account and organization (self-service).

**Request**:

```json
{
  "email": "user@example.com",
  "password": "...",
  "display_name": "Jane Doe",
  "organization_name": "Acme Corp"
}
```

**Response** (201):

```json
{
  "user": { "id": "uuid", "email": "...", "display_name": "..." },
  "organization": { "id": "uuid", "name": "...", "slug": "acme-corp" },
  "token": "eyJhbGci..."
}
```

### POST /auth/login

**Request**: `{ "email": "...", "password": "..." }`
**Response** (200): `{ "token": "eyJhbGci...", "user": {...} }`
**Error** (401): `{ "error": "Invalid credentials" }`

### POST /auth/tokens

Create a scoped API token for CI/CD.

**Request**:

```json
{
  "name": "CI Pipeline",
  "scopes": ["run:create", "run:read", "scenario:read"],
  "expiresIn": "90d"
}
```

**Response** (201):

```json
{
  "id": "uuid",
  "token": "lt_a1b2c3d4e5f6...",
  "prefix": "lt_a1b2c",
  "name": "CI Pipeline",
  "scopes": ["run:create", "run:read", "scenario:read"],
  "expiresAt": "2026-08-10T00:00:00Z"
}
```

## Projects

### GET /projects

List projects for the authenticated organization.

**Response** (200): `{ "data": [Project], "total": 5 }`

### POST /projects

**Request**: `{ "name": "Checkout API", "description": "..." }`
**Response** (201): `Project`

### GET /projects/:id

**Response** (200): `Project` with nested environment count and last run summary.

## Scenarios

### GET /projects/:projectId/scenarios

**Query**: `?limit=20&offset=0`
**Response** (200): `{ "data": [Scenario], "total": 12 }`

### POST /projects/:projectId/scenarios

**Request**:

```json
{
  "name": "Checkout Flow",
  "description": "...",
  "scriptLanguage": "javascript",
  "scriptContent": "import { http } from '@loadtest/core';\n...",
  "protocol": "http",
  "protocolConfig": {}
}
```

**Response** (201): `Scenario` with `version: 1` and computed `scriptHash`.

### GET /scenarios/:id

**Response** (200): Full `Scenario` with `scriptContent`.

### PUT /scenarios/:id

Partial update. If `scriptContent` changes, `version` increments and `scriptHash` is recomputed.

**Request**: `{ "scriptContent": "..." }` (partial)
**Response** (200): Updated `Scenario`

### DELETE /scenarios/:id

**Error** (409): If scenario has associated test runs.
**Response** (204): No content.

## Test Runs

### POST /projects/:projectId/runs

Create and start a test run.

**Request**:

```json
{
  "scenarioId": "uuid",
  "environmentId": "uuid",
  "durationSeconds": 600,
  "targetVus": 500,
  "stages": [
    { "duration": 60, "target": 500 },
    { "duration": 480, "target": 500 },
    { "duration": 60, "target": 0 }
  ],
  "executionMode": "kubernetes",
  "parallelism": 4,
  "executionConfig": {}
}
```

**Response** (201): `TestRun` with `status: "pending"`.

### GET /projects/:projectId/runs

**Query**: `?status=completed&limit=20&offset=0&startedAfter=ISO&startedBefore=ISO&scenarioId=uuid`
**Response** (200): `{ "data": [TestRun], "total": 42 }`

### GET /runs/:runId

**Response** (200): `TestRun` with `summaryMetrics`.

### GET /runs/:runId/metrics

**Query**: `?startTime=ISO&endTime=ISO&method=GET&urlPattern=/api/products`
**Response** (200): `{ "data": [MetricBucket] }`

### GET /runs/:runId/thresholds

**Response** (200): `{ "data": [ThresholdResult] }`

### POST /runs/:runId/abort

**Response** (200): `TestRun` with `status: "stopping"`.

### DELETE /runs/:runId

Deletes run and all associated data (metrics, thresholds, traces, analyses, costs).
**Response** (204): No content.

## Metrics Ingestion (internal, worker → API)

### POST /runs/:runId/metrics/ingest

**Request**:

```json
{
  "buckets": [MetricBucket],
  "vuSnapshot": { "activeVus": 100, "iterationCount": 5000 }
}
```

**Response** (202): Accepted.

## Metric Export

### GET /runs/:runId/export

**Query**: `?format=json` or `?format=csv`
**Response** (200): Full metric dataset in requested format.
**Headers**: `Content-Disposition: attachment; filename="run-{id}.{format}"`

## Comparison

### GET /runs/:runId/compare

**Query**: `?baseline=uuid` (optional — defaults to most recent passing run for same scenario)
**Response** (200):

```json
{
  "currentRunId": "uuid",
  "baselineRunId": "uuid",
  "endpoints": [
    {
      "method": "GET",
      "urlPattern": "/api/products",
      "current": { "avgMs": 95, "p95Ms": 210, "errorRate": 0.001 },
      "baseline": { "avgMs": 85, "p95Ms": 180, "errorRate": 0.0005 },
      "pctChange": { "avgMs": 11.7, "p95Ms": 16.6 },
      "status": "regression"
    }
  ],
  "overall": {
    "avgMsChange": 11.7,
    "p95MsChange": 16.6,
    "errorRateChange": 100,
    "rpsChange": -5.2,
    "verdict": "regression"
  }
}
```

## Traces

### GET /runs/:runId/traces

**Query**: `?limit=20`
**Response** (200): `{ "data": [TraceSample] }`

### GET /runs/:runId/traces/slowest

**Query**: `?limit=20&method=POST&minResponseMs=500`
**Response** (200): `{ "data": [TraceSample] }` ordered by `responseTimeMs DESC`.

### GET /runs/:runId/traces/bottlenecks

**Response** (200): `{ "data": [BottleneckAggregation] }`

## AI Analysis

### POST /runs/:runId/analyze

**Request**: `{ "type": "summary" }` (or `"regression"`, `"all"`)
**Response** (201): `AIAnalysis`

### GET /runs/:runId/analyses

**Response** (200): `{ "data": [AIAnalysis] }`

## Schedules

### POST /projects/:projectId/schedules

**Request**:

```json
{
  "name": "Nightly Load Test",
  "scenarioId": "uuid",
  "cronExpression": "0 2 * * *",
  "timezone": "America/New_York",
  "runConfig": {
    "durationSeconds": 600,
    "targetVus": 500,
    "executionMode": "kubernetes",
    "parallelism": 4
  }
}
```

**Response** (201): `Schedule` with computed `nextRunAt`.

### GET /projects/:projectId/schedules

**Response** (200): `{ "data": [Schedule] }`

### PUT /schedules/:id

**Response** (200): Updated `Schedule`.

### DELETE /schedules/:id

**Response** (204): No content.

### POST /schedules/:id/trigger

Manually trigger an immediate run from schedule config.
**Response** (201): `TestRun`

## Tokens

### GET /tokens

List tokens for the authenticated user (prefix and metadata only, never raw token).
**Response** (200): `{ "data": [{ "id", "name", "prefix", "scopes", "expiresAt", "lastUsedAt" }] }`

### DELETE /tokens/:id

Revoke a token.
**Response** (204): No content.

## Cost

### GET /runs/:runId/cost

**Response** (200): `RunCost`

### GET /projects/:projectId/costs

**Query**: `?startDate=ISO&endDate=ISO`
**Response** (200): `CostSummary`

### GET /organizations/:orgId/costs

**Query**: `?startDate=ISO&endDate=ISO`
**Response** (200): `CostSummary` with per-project breakdown.

## WebSocket

### WS /runs/:runId/live

Real-time metric streaming for running tests.

**Message format** (server → client):

```json
{
  "type": "metric_bucket",
  "data": MetricBucket
}
```

```json
{
  "type": "status_change",
  "data": { "status": "completed", "pass": true }
}
```

## Health

### GET /healthz

Liveness probe. Always returns 200 if the process is running.

### GET /readyz

Readiness probe. Returns 200 if PostgreSQL and Redis are connected; 503 otherwise.

### GET /metrics

Prometheus exposition format. Metrics: `loadtest_api_request_duration_seconds`, `loadtest_active_test_runs`, `loadtest_metric_buckets_ingested_total`, `loadtest_ai_tokens_used_total`.

## Error Format

All errors follow:

```json
{
  "error": "Short error description",
  "statusCode": 400,
  "details": {}
}
```

## Rate Limiting

- 100 requests/minute per API token
- 1,000 requests/minute per organization
- Response: 429 Too Many Requests with `Retry-After` header
