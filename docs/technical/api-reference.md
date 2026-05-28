# API Reference

**LoadTest Platform (LTP)** -- REST API v1

Version: 0.1.0 | Last updated: 2026-05-12

---

## Overview

| Property | Value |
|----------|-------|
| Base URL | `/api/v1` |
| Content-Type | `application/json` |
| Versioning | URL path (`/api/v1`) |
| Rate Limit | 100 requests/minute per token or IP |
| Tenant Scoping | All data scoped by organization from auth context |

## Authentication

LTP supports two authentication methods, both passed via the `Authorization` header.

### JWT Bearer Tokens (Interactive Users)

Obtained by registering or logging in. Valid for 7 days.

```
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
```

The JWT payload contains:

```json
{
  "userId": "uuid",
  "organizationId": "uuid",
  "role": "owner | admin | member | viewer",
  "iat": 1715500000,
  "exp": 1716104800
}
```

### API Tokens (CI/CD and Programmatic Access)

Prefixed with `lt_`, intended for non-interactive use. Tokens are stored as SHA-256 hashes; the raw token is returned only once at creation time.

```
Authorization: Bearer lt_a1b2c3d4e5f6789012345678901234567890123456789012
```

**Token Scopes:**

| Scope | Grants |
|-------|--------|
| `run:create` | Create and trigger test runs |
| `run:read` | Read test run results and metrics |
| `scenario:read` | Read scenario definitions |
| `scenario:write` | Create and update scenarios |
| `analysis:read` | Read AI analyses |
| `analysis:create` | Trigger AI analysis |
| `project:read` | Read project metadata |
| `project:write` | Create and update projects |
| `admin` | Full access (equivalent to admin role) |

## Rate Limiting

- **Per API token:** 100 requests/minute
- **Per organization:** 1,000 requests/minute
- **Per IP (unauthenticated):** 100 requests/minute

Rate limit key generation: API tokens are identified by the first 11 characters of the token value. JWT requests fall back to IP-based limiting.

When rate limited, the API returns:

```
HTTP/1.1 429 Too Many Requests
Retry-After: 42
Content-Type: application/json

{ "error": "Rate limit exceeded", "statusCode": 429 }
```

## Error Format

All error responses follow a consistent format:

```json
{
  "error": "Short description of the error",
  "statusCode": 400,
  "details": {}
}
```

Common error codes:

| Status | Meaning |
|--------|---------|
| 400 | Bad Request -- invalid or missing parameters |
| 401 | Unauthorized -- missing or invalid authentication |
| 403 | Forbidden -- insufficient role or scope |
| 404 | Not Found -- resource does not exist or is not in your organization |
| 409 | Conflict -- action conflicts with current state |
| 429 | Too Many Requests -- rate limit exceeded |
| 500 | Internal Server Error |

---

## Auth Endpoints

### POST /auth/register

Create a user account and organization. Self-service: any user can register.

**Authentication:** None

**Request Body:**

```json
{
  "email": "jane@example.com",
  "password": "securePassword123",
  "display_name": "Jane Doe",
  "organization_name": "Acme Corp"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `email` | string | Yes | Unique email address |
| `password` | string | Yes | Minimum 8 characters |
| `display_name` | string | Yes | User display name |
| `organization_name` | string | Yes | Organization name (slug auto-generated) |

**Response (201):**

```json
{
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "jane@example.com",
    "display_name": "Jane Doe"
  },
  "organization": {
    "id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
    "name": "Acme Corp",
    "slug": "acme-corp"
  },
  "token": "eyJhbGciOiJIUzI1NiIs..."
}
```

**Errors:** 400 (validation failure), 409 (email already registered)

---

### POST /auth/login

Authenticate and receive a JWT token.

**Authentication:** None

**Request Body:**

```json
{
  "email": "jane@example.com",
  "password": "securePassword123"
}
```

**Response (200):**

```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "jane@example.com",
    "display_name": "Jane Doe"
  }
}
```

**Errors:** 401 (invalid credentials)

---

### POST /auth/tokens

Create a scoped API token for CI/CD or programmatic access.

**Authentication:** JWT required

**Request Body:**

```json
{
  "name": "CI Pipeline",
  "scopes": ["run:create", "run:read", "scenario:read"],
  "expiresIn": "90d"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | Yes | Human-readable token name |
| `scopes` | string[] | Yes | Permission scopes |
| `expiresIn` | string | No | Duration string (e.g., "30d", "90d", "1y"). Default: "90d" |

**Response (201):**

```json
{
  "id": "a1b2c3d4e5f6g7h8",
  "token": "lt_a1b2c3d4e5f6789012345678901234567890123456789012",
  "prefix": "lt_a1b2c",
  "name": "CI Pipeline",
  "scopes": ["run:create", "run:read", "scenario:read"],
  "expiresAt": "2026-08-10T00:00:00.000Z"
}
```

The `token` field contains the raw token and is returned only in this response. It cannot be retrieved later.

---

## Project Endpoints

### GET /projects

List all projects in the authenticated organization.

**Authentication:** Required

**Response (200):**

```json
{
  "data": [
    {
      "id": "uuid",
      "organization_id": "uuid",
      "name": "Checkout API",
      "slug": "checkout-api",
      "description": "Load tests for the checkout service",
      "created_at": "2026-05-12T10:00:00.000Z",
      "updated_at": "2026-05-12T10:00:00.000Z"
    }
  ],
  "total": 1
}
```

---

### POST /projects

Create a new project.

**Authentication:** Required (member or above)

**Request Body:**

```json
{
  "name": "Checkout API",
  "description": "Load tests for the checkout service"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | Yes | Project name |
| `description` | string | No | Project description |

**Response (201):** Full `Project` object with auto-generated `slug`.

---

### GET /projects/:id

Retrieve a project with metadata.

**Authentication:** Required

**Response (200):**

```json
{
  "id": "uuid",
  "organization_id": "uuid",
  "name": "Checkout API",
  "slug": "checkout-api",
  "description": "Load tests for the checkout service",
  "environment_count": 2,
  "last_run": null,
  "created_at": "2026-05-12T10:00:00.000Z",
  "updated_at": "2026-05-12T10:00:00.000Z"
}
```

**Errors:** 404 (not found or wrong organization)

---

### PATCH /projects/:id

Update project name or description.

**Authentication:** Required (member or above)

**Request Body:** Partial update -- include only fields to change.

```json
{
  "name": "Checkout API v2",
  "description": "Updated description"
}
```

**Response (200):** Updated `Project` object.

---

### DELETE /projects/:id

Delete a project and all associated data.

**Authentication:** Required (admin or above)

**Response (204):** No content.

**Errors:** 409 (project has active test runs)

---

## Scenario Endpoints

### GET /projects/:projectId/scenarios

List scenarios in a project.

**Authentication:** Required

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | integer | 20 | Page size |
| `offset` | integer | 0 | Offset for pagination |

**Response (200):**

```json
{
  "data": [
    {
      "id": "uuid",
      "project_id": "uuid",
      "name": "Checkout Flow",
      "script_language": "javascript",
      "version": 3,
      "protocol": "http",
      "created_at": "2026-05-12T10:00:00.000Z",
      "updated_at": "2026-05-12T12:00:00.000Z"
    }
  ],
  "total": 12
}
```

---

### POST /projects/:projectId/scenarios

Create a new scenario.

**Authentication:** Required (member or above)

**Request Body:**

```json
{
  "name": "Checkout Flow",
  "description": "Simulates users completing a purchase",
  "scriptLanguage": "javascript",
  "scriptContent": "import { http, check, sleep } from '@loadtest/core';\n\nexport default function() {\n  const res = http.get('https://api.example.com/products');\n  check(res, { 'status is 200': (r) => r.status === 200 });\n  sleep(1);\n}",
  "protocol": "http",
  "protocolConfig": {}
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | Yes | Scenario name |
| `description` | string | No | Description |
| `scriptLanguage` | string | No | `"javascript"` (default), `"typescript"`, `"yaml"` |
| `scriptContent` | string | Yes | Complete test script source |
| `protocol` | string | No | `"http"` (default), `"grpc"`, `"websocket"`, `"browser"` |
| `protocolConfig` | object | No | Protocol-specific configuration |

**Response (201):** Full `Scenario` with computed `script_hash` (SHA-256) and `version: 1`.

---

### GET /scenarios/:id

Retrieve a scenario with full script content.

**Authentication:** Required

**Response (200):** Full `Scenario` object including `script_content`.

---

### PUT /scenarios/:id

Update a scenario. If `scriptContent` changes, `version` increments and `script_hash` is recomputed.

**Authentication:** Required (member or above)

**Request Body:** Partial -- include only fields to change.

```json
{
  "name": "Checkout Flow v2",
  "scriptContent": "// updated script...",
  "description": "Updated checkout flow test"
}
```

**Response (200):** Updated `Scenario`.

---

### DELETE /scenarios/:id

Delete a scenario.

**Authentication:** Required (admin or above)

**Response (204):** No content.

**Errors:** 409 (scenario has associated test runs)

---

### POST /scenarios/:id/validate

Validate a scenario script without executing it.

**Authentication:** Required

**Request Body:**

```json
{
  "scriptContent": "import { http } from '@loadtest/core';\n..."
}
```

**Response (200):**

```json
{
  "valid": true,
  "warnings": [],
  "detectedEndpoints": ["GET /api/products", "POST /api/checkout"]
}
```

---

## Test Run Endpoints

### POST /projects/:projectId/runs

Create and start a test run.

**Authentication:** Required (member or above). Scope: `run:create`.

**Request Body:**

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

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `scenarioId` | string (UUID) | Yes | Scenario to execute |
| `environmentId` | string (UUID) | No | Target environment |
| `durationSeconds` | integer | Yes | Total test duration |
| `targetVus` | integer | Yes | Maximum virtual users |
| `stages` | Stage[] | No | Ramp-up/ramp-down stages |
| `executionMode` | string | No | `"local"` (default), `"kubernetes"`, `"lambda"` |
| `parallelism` | integer | No | Worker count for distributed (default: 1) |
| `executionConfig` | object | No | Mode-specific config (cluster name, Lambda function ARN, etc.) |

`Stage` schema: `{ "duration": <seconds>, "target": <vus> }`

**Response (201):**

```json
{
  "id": "uuid",
  "project_id": "uuid",
  "scenario_id": "uuid",
  "status": "pending",
  "execution_mode": "kubernetes",
  "trigger_type": "manual",
  "created_by": "uuid",
  "created_at": "2026-05-12T10:00:00.000Z"
}
```

---

### GET /projects/:projectId/runs

List test runs for a project with filtering.

**Authentication:** Required. Scope: `run:read`.

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `status` | string | Filter by status |
| `scenarioId` | string | Filter by scenario |
| `startedAfter` | ISO 8601 | Runs started after this time |
| `startedBefore` | ISO 8601 | Runs started before this time |
| `limit` | integer | Page size (default: 20) |
| `offset` | integer | Pagination offset |

**Response (200):** `{ "data": [TestRun], "total": 42 }`

---

### GET /runs/:runId

Retrieve a test run with summary metrics.

**Authentication:** Required. Scope: `run:read`.

**Response (200):**

```json
{
  "id": "uuid",
  "project_id": "uuid",
  "scenario_id": "uuid",
  "organization_id": "uuid",
  "status": "completed",
  "duration_seconds": 600,
  "target_vus": 500,
  "execution_mode": "kubernetes",
  "parallelism": 4,
  "trigger_context": {
    "type": "ci",
    "source": "github",
    "branch": "feature/checkout",
    "commit": "abc1234",
    "pr_number": 42
  },
  "started_at": "2026-05-12T10:00:00.000Z",
  "completed_at": "2026-05-12T10:10:00.000Z",
  "pass": true,
  "summary_metrics": {
    "total_requests": 450000,
    "total_errors": 123,
    "error_rate": 0.00027,
    "rps": 750.0,
    "avg_ms": 85.2,
    "p50_ms": 72.0,
    "p90_ms": 145.0,
    "p95_ms": 210.0,
    "p99_ms": 480.0,
    "max_ms": 2340.0,
    "duration_actual_seconds": 600,
    "peak_vus": 500
  },
  "created_at": "2026-05-12T09:59:50.000Z",
  "updated_at": "2026-05-12T10:10:00.000Z"
}
```

---

### POST /runs/:runId/abort

Stop a running test gracefully. Active iterations complete before shutdown.

**Authentication:** Required (member or above). Scope: `run:create`.

**Response (200):**

```json
{
  "id": "uuid",
  "status": "stopping"
}
```

---

### DELETE /runs/:runId

Delete a test run and all associated data (metrics, thresholds, traces, analyses, costs).

**Authentication:** Required (admin or above).

**Response (204):** No content.

---

### GET /runs/:runId/metrics

Retrieve metric buckets for a test run with optional filtering.

**Authentication:** Required. Scope: `run:read`.

**Query Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `startTime` | ISO 8601 | Filter buckets after this time |
| `endTime` | ISO 8601 | Filter buckets before this time |
| `method` | string | Filter by HTTP method |
| `urlPattern` | string | Filter by URL pattern |

**Response (200):**

```json
{
  "data": [
    {
      "id": "uuid",
      "test_run_id": "uuid",
      "bucket_start": "2026-05-12T10:01:00.000Z",
      "bucket_seconds": 10,
      "method": "GET",
      "url_pattern": "/api/products",
      "status_code": 200,
      "protocol": "http",
      "request_count": 125,
      "error_count": 0,
      "avg_ms": 82.5,
      "p50_ms": 71.0,
      "p90_ms": 140.0,
      "p95_ms": 205.0,
      "p99_ms": 470.0,
      "min_ms": 12.3,
      "max_ms": 890.0,
      "active_vus": 500,
      "created_at": "2026-05-12T10:01:10.000Z"
    }
  ]
}
```

---

### GET /runs/:runId/thresholds

Retrieve threshold results for a test run.

**Authentication:** Required. Scope: `run:read`.

**Response (200):**

```json
{
  "data": [
    {
      "id": "uuid",
      "test_run_id": "uuid",
      "threshold_id": "uuid",
      "passed": true,
      "actual_value": 210.0,
      "evaluated_at": "2026-05-12T10:10:00.000Z"
    }
  ]
}
```

---

### POST /runs/:runId/metrics/ingest

Internal endpoint for workers to submit metric buckets.

**Authentication:** Required (API token with `run:create` scope).

**Request Body:**

```json
{
  "buckets": [
    {
      "bucket_start": "2026-05-12T10:01:00.000Z",
      "bucket_seconds": 10,
      "method": "GET",
      "url_pattern": "/api/products",
      "request_count": 125,
      "error_count": 0,
      "avg_ms": 82.5,
      "p50_ms": 71.0,
      "p90_ms": 140.0,
      "p95_ms": 205.0,
      "p99_ms": 470.0
    }
  ],
  "vuSnapshot": {
    "activeVus": 500,
    "iterationCount": 5000
  }
}
```

**Response (202):** `{ "accepted": true }`

---

### GET /runs/:runId/export

Export full metric dataset for a test run.

**Authentication:** Required. Scope: `run:read`.

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `format` | string | `"json"` | Export format: `"json"` or `"csv"` |

**Response (200):** File download with `Content-Disposition` header.

```
Content-Disposition: attachment; filename="run-{runId}.json"
```

---

## Analysis Endpoints

### POST /runs/:runId/analyze

Trigger AI-powered analysis of a test run.

**Authentication:** Required (member or above). Scope: `analysis:create`.

**Request Body:**

```json
{
  "type": "summary"
}
```

| Field | Type | Required | Values |
|-------|------|----------|--------|
| `type` | string | Yes | `"summary"`, `"regression"`, `"all"` |

**Response (201):**

```json
{
  "id": "uuid",
  "test_run_id": "uuid",
  "analysis_type": "summary",
  "model_id": "claude-sonnet-4-20250514",
  "findings": [
    {
      "category": "bottleneck",
      "severity": "warning",
      "title": "High p95 latency on /api/checkout",
      "description": "The /api/checkout endpoint shows p95 latency of 850ms, 4x higher than other endpoints.",
      "metric": "p95_ms",
      "value": 850,
      "recommendation": "Consider increasing database connection pool size or adding a write-behind cache."
    }
  ],
  "prompt_tokens": 1250,
  "completion_tokens": 680,
  "created_at": "2026-05-12T10:12:00.000Z"
}
```

---

### GET /runs/:runId/analyses

List all analyses for a test run.

**Authentication:** Required. Scope: `analysis:read`.

**Response (200):** `{ "data": [AIAnalysis] }`

---

## Comparison Endpoints

### GET /runs/:runId/compare

Compare a test run against a baseline. If no baseline is specified, the most recent passing run for the same scenario is selected automatically.

**Authentication:** Required. Scope: `run:read`.

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `baseline` | string (UUID) | No | Baseline run ID. Defaults to auto-selection |

**Response (200):**

```json
{
  "currentRunId": "uuid",
  "baselineRunId": "uuid",
  "endpoints": [
    {
      "method": "GET",
      "urlPattern": "/api/products",
      "current": { "avgMs": 95, "p95Ms": 210, "errorRate": 0.001, "rps": 380 },
      "baseline": { "avgMs": 85, "p95Ms": 180, "errorRate": 0.0005, "rps": 400 },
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

Verdict values: `"regression"`, `"improvement"`, `"stable"`

---

## Trace Endpoints

### GET /runs/:runId/traces

List trace samples for a test run.

**Authentication:** Required. Scope: `run:read`.

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | integer | 20 | Page size |

**Response (200):** `{ "data": [TraceSample] }`

---

### GET /runs/:runId/traces/slowest

Retrieve the slowest traced requests.

**Authentication:** Required. Scope: `run:read`.

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | integer | 10 | Number of results |
| `method` | string | (all) | Filter by HTTP method |
| `minResponseMs` | number | (none) | Minimum response time filter |

**Response (200):**

```json
{
  "data": [
    {
      "id": "uuid",
      "test_run_id": "uuid",
      "method": "POST",
      "url": "https://api.example.com/api/checkout",
      "response_time_ms": 2340.5,
      "sampled_at": "2026-05-12T10:05:30.000Z",
      "trace_context": {
        "trace_id": "4bf92f3577b34da6a3ce929d0e0e4736",
        "span_id": "00f067aa0ba902b7",
        "attributes": { "http.method": "POST", "http.status_code": 200 }
      }
    }
  ],
  "limit": 10
}
```

---

### GET /runs/:runId/traces/bottlenecks

Aggregated bottleneck analysis from trace data.

**Authentication:** Required. Scope: `run:read`.

**Response (200):**

```json
{
  "data": [],
  "analysis": {
    "topBottlenecks": [
      {
        "service": "checkout-service",
        "operation": "processPayment",
        "avgDurationMs": 450,
        "occurrences": 128
      }
    ],
    "correlations": []
  }
}
```

---

## Cost Endpoints

### GET /runs/:runId/cost

Retrieve the computed infrastructure cost for a test run.

**Authentication:** Required. Scope: `run:read`.

**Response (200):**

```json
{
  "run_id": "uuid",
  "compute_cost_usd": 0.45,
  "ai_cost_usd": 0.08,
  "total_cost_usd": 0.53,
  "breakdown": {
    "workers": 4,
    "duration_seconds": 600,
    "prompt_tokens": 1250,
    "completion_tokens": 680
  }
}
```

---

### GET /projects/:projectId/costs

Retrieve cost summary for a project over a time period.

**Authentication:** Required. Scope: `project:read`.

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `period` | string | `"30d"` | Time period (e.g., "7d", "30d", "90d") |

**Response (200):**

```json
{
  "project_id": "uuid",
  "period": "30d",
  "total_cost_usd": 12.50,
  "runs": 25,
  "daily": [
    { "date": "2026-05-01", "cost_usd": 0.53, "runs": 1 }
  ]
}
```

---

### GET /organizations/:orgId/costs

Retrieve cost summary across all projects in an organization.

**Authentication:** Required (admin or above).

**Query Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `period` | string | `"30d"` | Time period |

**Response (200):**

```json
{
  "organization_id": "uuid",
  "period": "30d",
  "total_cost_usd": 45.80,
  "projects": [
    { "project_id": "uuid", "project_name": "Checkout API", "cost_usd": 12.50, "runs": 25 }
  ]
}
```

---

## Token Endpoints

### GET /tokens

List API tokens for the authenticated user. Raw token values are never returned.

**Authentication:** Required (JWT only).

**Response (200):**

```json
{
  "data": [
    {
      "id": "uuid",
      "name": "CI Pipeline",
      "prefix": "lt_a1b2c",
      "scopes": ["run:create", "run:read", "scenario:read"],
      "expiresAt": "2026-08-10T00:00:00.000Z",
      "lastUsedAt": "2026-05-12T08:30:00.000Z"
    }
  ]
}
```

---

### POST /tokens

Create a new API token.

**Authentication:** Required (JWT only).

**Request Body:**

```json
{
  "name": "Deploy Pipeline",
  "scopes": ["run:create", "run:read"],
  "expiresIn": "90d"
}
```

**Response (201):** Token object with raw `token` value (returned only once).

---

### DELETE /tokens/:id

Revoke an API token permanently.

**Authentication:** Required (JWT only).

**Response (204):** No content.

---

## Schedule Endpoints

### GET /projects/:projectId/schedules

List all schedules for a project.

**Authentication:** Required. Scope: `project:read`.

**Response (200):** `{ "data": [Schedule] }`

---

### POST /projects/:projectId/schedules

Create a scheduled test execution.

**Authentication:** Required (member or above). Scope: `run:create`.

**Request Body:**

```json
{
  "name": "Nightly Load Test",
  "scenarioId": "uuid",
  "cron": "0 2 * * *",
  "enabled": true,
  "durationSeconds": 600,
  "targetVus": 500
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | No | Schedule name |
| `scenarioId` | string (UUID) | Yes | Scenario to execute |
| `cron` | string | Yes | Cron expression (e.g., `"0 2 * * *"` for 2 AM daily) |
| `enabled` | boolean | No | Whether schedule is active (default: true) |
| `durationSeconds` | integer | No | Test duration |
| `targetVus` | integer | No | VU count |

**Response (201):** Schedule object with computed `next_run_at`.

---

### PUT /schedules/:scheduleId

Update a schedule.

**Authentication:** Required (member or above).

**Request Body:** Partial -- include only fields to change.

```json
{
  "enabled": false,
  "cron": "0 3 * * 1"
}
```

**Response (200):** Updated schedule object.

---

### POST /schedules/:scheduleId/trigger

Manually trigger an immediate run from a schedule's configuration.

**Authentication:** Required (member or above). Scope: `run:create`.

**Response (202):**

```json
{
  "schedule_id": "uuid",
  "triggered": true
}
```

---

### DELETE /schedules/:scheduleId

Delete a schedule.

**Authentication:** Required (admin or above).

**Response (204):** No content.

---

## Export Endpoints

### GET /projects/:projectId/exports

List export configurations for a project.

**Authentication:** Required. Scope: `project:read`.

**Response (200):** `{ "data": [ExportConfig] }`

---

### POST /projects/:projectId/exports

Configure a new metric export target.

**Authentication:** Required (admin or above). Scope: `project:write`.

**Request Body:**

```json
{
  "type": "prometheus",
  "config": {
    "remote_write_url": "https://prometheus.example.com/api/v1/write",
    "username": "...",
    "password": "..."
  }
}
```

| Field | Type | Required | Values |
|-------|------|----------|--------|
| `type` | string | Yes | `"prometheus"`, `"grafana"`, `"datadog"` |
| `config` | object | Yes | Target-specific credentials and options |

**Response (201):**

```json
{
  "project_id": "uuid",
  "type": "prometheus",
  "enabled": true,
  "created_at": "2026-05-12T10:00:00.000Z"
}
```

---

### POST /runs/:runId/export/push

Push metric data from a completed run to a configured export target.

**Authentication:** Required (member or above). Scope: `run:read`.

**Request Body:**

```json
{
  "exportId": "uuid"
}
```

**Response (202):**

```json
{
  "run_id": "uuid",
  "export_id": "uuid",
  "status": "queued"
}
```

---

## Health Endpoints

These endpoints are served outside the `/api/v1` prefix and do not require authentication.

### GET /healthz

Liveness probe. Returns 200 if the process is running.

**Response (200):** `{ "status": "ok" }`

### GET /readyz

Readiness probe. Returns 200 if PostgreSQL and Redis connections are established; 503 otherwise.

**Response (200):** `{ "status": "ready", "postgres": "connected", "redis": "connected" }`

**Response (503):** `{ "status": "not_ready", "postgres": "disconnected", "redis": "connected" }`

### GET /metrics

Prometheus exposition format metrics.

```
# HELP loadtest_api_request_duration_seconds API request duration
# TYPE loadtest_api_request_duration_seconds histogram
loadtest_api_request_duration_seconds_bucket{method="GET",route="/api/v1/runs/:runId",le="0.1"} 245

# HELP loadtest_active_test_runs Currently running test executions
# TYPE loadtest_active_test_runs gauge
loadtest_active_test_runs 3
```

---

## WebSocket API

### WS /api/v1/runs/:runId/live

Real-time metric streaming for active test runs. Connect via standard WebSocket upgrade.

**Authentication:** JWT or API token passed as query parameter (`?token=...`) or via the initial HTTP upgrade request `Authorization` header.

**Connection:**

```javascript
const ws = new WebSocket('wss://api.example.com/api/v1/runs/{runId}/live');
```

**Server-to-Client Messages:**

Connection acknowledgment:
```json
{
  "type": "connected",
  "data": { "runId": "uuid", "message": "Streaming metrics..." }
}
```

Metric bucket update (every 10 seconds):
```json
{
  "type": "metric_bucket",
  "data": {
    "bucket_start": "2026-05-12T10:01:00.000Z",
    "bucket_seconds": 10,
    "method": "GET",
    "url_pattern": "/api/products",
    "request_count": 125,
    "error_count": 0,
    "avg_ms": 82.5,
    "p95_ms": 205.0,
    "active_vus": 500
  }
}
```

Status change notification:
```json
{
  "type": "status_change",
  "data": { "status": "completed", "pass": true }
}
```

**Client-to-Server Messages:**

Clients may send subscription filters (optional):
```json
{
  "type": "subscribe",
  "data": { "methods": ["GET", "POST"], "urlPatterns": ["/api/products"] }
}
```

The WebSocket connection is automatically closed when the test run completes or fails.
