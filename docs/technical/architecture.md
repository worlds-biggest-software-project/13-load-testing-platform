# System Architecture

**LoadTest Platform (LTP)** -- AI-Powered Load Testing Platform

Version: 0.1.0 | Last updated: 2026-05-12

---

## 1. High-Level Architecture

```
+------------------------------------------------------------------+
|                       User / CI/CD Agent                         |
+------------------------------------------------------------------+
        |              |                |                 |
        v              v                v                 v
  +----------+   +-----------+   +------------+   +------------+
  | CLI (lt) |   | Dashboard |   | GitHub     |   | Scheduled  |
  | @loadtest|   | Next.js   |   | Action     |   | Cron       |
  | /cli     |   | @loadtest |   |            |   | Trigger    |
  +----------+   | /web      |   +------------+   +------------+
        |        +-----------+        |                 |
        |              |              |                 |
        +---------+----+--------------+-----------------+
                  |
                  v
        +-------------------+         +------------------+
        |  REST API         |<------->|  PostgreSQL 16   |
        |  Fastify 5        |         |  (port 5433)     |
        |  @loadtest/api    |         |  17 tables       |
        |  /api/v1          |         +------------------+
        +-------------------+
           |    |    ^
           |    |    |
     +-----+    |    +------------+
     |          v                 |
     |   +-------------+         |
     |   | Redis 7     |         |
     |   | Streams +   |    +----------+
     |   | Pub/Sub     |    | Claude   |
     |   +-------------+    | API      |
     |      ^    |          | @loadtest|
     |      |    v          | /ai      |
     |   +-------------+   +----------+
     |   | Engine      |
     |   | @loadtest/  |
     v   | engine      |
  +------+-------+-----+
  |              |
  v              v
+-----------+ +-----------+    +--------------+
| Local     | | K8s       |    | Lambda       |
| Workers   | | Workers   |    | Workers      |
| (threads) | | (pods)    |    | (functions)  |
+-----------+ +-----------+    +--------------+
                  ^
                  |
           +-----------+
           | K8s       |
           | Operator  |
           | (Go)      |
           | @loadtest |
           | /k8s-     |
           | operator  |
           +-----------+
```

## 2. Package Dependency Graph

The platform is structured as a pnpm monorepo with eight packages. Dependencies flow strictly downward; circular dependencies are prohibited.

```
                    @loadtest/core
                   (types, schemas,
                    runtime API)
                  /    |    |     \
                 /     |    |      \
                v      v    v       v
  @loadtest/   @loadtest/  @loadtest/  @loadtest/
  engine       api         ai         cli
     |            |           |          |
     |            v           |          |
     |        @loadtest/db    |          |
     |            |           |          |
     +------------+-----------+----------+
                  |
                  v
            @loadtest/core
```

| Package | Direct Dependencies |
|---------|-------------------|
| `@loadtest/core` | None (leaf package) |
| `@loadtest/db` | `@loadtest/core`, `drizzle-orm`, `postgres` |
| `@loadtest/engine` | `@loadtest/core`, `undici`, `ioredis`, `hdr-histogram-js` |
| `@loadtest/api` | `@loadtest/core`, `@loadtest/db`, `fastify`, `ioredis`, `bcrypt` |
| `@loadtest/ai` | `@loadtest/core`, `@anthropic-ai/sdk`, `yaml`, `zod` |
| `@loadtest/cli` | `@loadtest/core`, `@loadtest/engine`, `@loadtest/ai`, `commander` |
| `@loadtest/web` | `@loadtest/core`, `next`, `recharts`, `tailwindcss` |
| `@loadtest/k8s-operator` | Go module (kubebuilder, client-go, controller-runtime) |

## 3. Data Flow: Test Execution to Dashboard

The complete lifecycle of a test execution follows this path:

```
[1] CLI/API trigger
        |
        v
[2] Engine initializes VU pool
        |
        v
[3] VUs execute iterations (HTTP requests via undici)
        |
        +---> [3a] Sub-millisecond timing instrumentation
        |          (DNS, TCP, TLS, TTFB, download)
        |
        +---> [3b] W3C traceparent header injection
        |
        v
[4] Metric Collector aggregates into 10-second buckets
        |
        +---> HDR Histogram for percentile accuracy (<1% error)
        |
        v
[5] Buckets published to Redis Stream
        |     (XADD metrics:{runId})
        |
        +--> [5a] API subscribes via XREAD/XREADGROUP
        |
        v
[6] API persists to PostgreSQL (metric_buckets table)
        |
        +--> [6a] WebSocket broadcasts to connected dashboard clients
        |
        v
[7] Dashboard renders Recharts time-series in real time
        |
        v
[8] On completion: threshold evaluation, summary generation
        |
        v
[9] AI analysis (optional): Claude API produces findings
```

### Metric Collection Detail

The engine uses HDR Histogram (High Dynamic Range) for percentile computation. Each metric bucket captures:

- Request count and error count per URL pattern
- Latency percentiles: p50, p90, p95, p99, min, max, avg
- Active VU count at bucket boundary
- Protocol-specific metrics (HTTP status codes, gRPC status, WebSocket frames)

Buckets are flushed every 10 seconds to Redis Streams, providing bounded memory usage regardless of test duration.

## 4. Request Lifecycle

### CLI-initiated test run

```
User runs: lt run checkout.js --vus 100 --duration 5m
  |
  v
CLI parses script, validates syntax
  |
  v
Engine.createTestRun(script, config)
  |
  +--> Creates VU pool (100 worker threads)
  +--> Initializes MetricCollector with HDR histograms
  +--> Starts ramp controller (manages VU lifecycle per stages)
  |
  v
Each VU executes default() function in a loop:
  |
  +--> http.get/post/put/del() calls via undici
  |      |
  |      +--> TraceInjector adds W3C traceparent header
  |      +--> Response timings recorded to MetricCollector
  |      +--> check() results accumulated in CheckResultsRegistry
  |
  v
Every 10s: MetricCollector flushes bucket
  |
  +--> Local mode: bucket stored in memory
  +--> Distributed mode: XADD to Redis Stream
  |
  v
On completion or abort:
  +--> Final bucket flush
  +--> ThresholdEvaluator checks all threshold rules
  +--> Summary computed (total requests, error rate, percentiles)
  +--> Exit code: 0 (pass) or 99 (threshold breach)
```

### API-initiated test run (CI/CD or dashboard)

```
POST /api/v1/projects/:id/runs
  |
  v
Auth middleware validates JWT or API token (lt_ prefix)
  |
  v
Tenant isolation: organization_id from auth context
  |
  v
TestRun record created in PostgreSQL (status: pending)
  |
  v
Engine coordinator starts execution:
  |
  +--> Local: spawns worker threads in API process
  +--> Kubernetes: creates LoadTest CRD (operator handles pods)
  +--> Lambda: LambdaOrchestrator invokes functions via AWS SDK
  |
  v
Workers publish metrics to Redis Streams
  |
  v
API consumer reads stream, persists to metric_buckets table
  |
  v
WebSocket server broadcasts to subscribed dashboard clients
  |
  v
On completion: status updated, summary_metrics written
```

## 5. Authentication Flow

LTP supports two authentication mechanisms: JWT tokens for interactive users and API tokens for programmatic access.

### JWT Authentication (Web Dashboard)

```
POST /api/v1/auth/register
  |
  +--> bcrypt hash password (10 rounds)
  +--> Create user + organization records
  +--> Sign JWT: { userId, organizationId, role: "owner" }
  +--> JWT expires in 7 days
  |
  v
Subsequent requests:
  Authorization: Bearer eyJhbGci...
  |
  v
  fastify.jwtVerify() decodes payload
  +--> request.authUser = { userId, organizationId, role, tokenType: "jwt" }
```

### API Token Authentication (CI/CD)

```
POST /api/v1/auth/tokens
  |
  +--> Generate: lt_ + 48 random hex characters
  +--> Store: SHA-256(token) in api_tokens table
  +--> Return raw token ONCE to user (never stored plaintext)
  |
  v
Subsequent requests:
  Authorization: Bearer lt_a1b2c3d4e5f6...
  |
  v
  Token middleware detects lt_ prefix
  +--> SHA-256 hash the token
  +--> Lookup hash in api_tokens table
  +--> request.authUser = { userId, organizationId, role, tokenType: "api_token", scopes }
```

### RBAC Role Hierarchy

```
owner  > admin  > member  > viewer
  |        |        |         |
  |        |        |         +-- read (view projects, runs, metrics)
  |        |        +-- write (create scenarios, trigger runs)
  |        +-- admin (manage members, delete projects)
  +-- owner (transfer ownership, delete organization)
```

## 6. Distributed Execution Architecture

### Kubernetes Mode

```
+------------------------------------------------------------------+
|  Kubernetes Cluster                                              |
|                                                                  |
|  +-----------------------+                                       |
|  | K8s Operator (Go)     |                                       |
|  | - Watches LoadTest CR |                                       |
|  | - Reconciliation loop |                                       |
|  +-----------+-----------+                                       |
|              |                                                   |
|              | creates/manages                                   |
|              v                                                   |
|  +-----+  +-----+  +-----+  +-----+                             |
|  |Pod 0|  |Pod 1|  |Pod 2|  |Pod 3|  (parallelism: 4)           |
|  |250  |  |250  |  |250  |  |250  |  (1000 VUs / 4)             |
|  |VUs  |  |VUs  |  |VUs  |  |VUs  |                              |
|  +--+--+  +--+--+  +--+--+  +--+--+                             |
|     |        |        |        |                                 |
|     +--------+--------+--------+                                 |
|              |                                                   |
|              v                                                   |
|     +------------------+                                         |
|     | Redis Streams    |                                         |
|     | metrics:{runId}  |                                         |
|     +--------+---------+                                         |
|              |                                                   |
+------------------------------------------------------------------+
               |
               v
      +------------------+       +------------------+
      | API Server       |------>| PostgreSQL       |
      | (stream consumer)|       | (metric_buckets) |
      +------------------+       +------------------+
```

**Operator Reconciliation Loop:**

1. User creates `LoadTest` custom resource (via kubectl or API)
2. Operator detects new CR, validates spec
3. Operator creates `parallelism` worker pods with even VU distribution
4. Each pod runs `@loadtest/engine` as a `DistributedWorker`
5. Workers publish metric buckets to Redis Streams (`XADD`)
6. Workers use Redis pub/sub for coordination signals (start, stop)
7. On completion: operator aggregates worker statuses
8. On failure: operator marks CR as Failed, cleans up remaining pods
9. After TTL: all worker pods and ConfigMaps are garbage collected

**LoadTest CRD Spec:**

```yaml
apiVersion: loadtest.io/v1alpha1
kind: LoadTest
metadata:
  name: checkout-load-test
spec:
  scenarioRef: "uuid-of-scenario"
  targetVUs: 1000
  parallelism: 4
  duration: "10m"
  stages:
    - duration: "2m"
      target: 1000
    - duration: "6m"
      target: 1000
    - duration: "2m"
      target: 0
  image: "loadtest/engine:0.1.0"
  resources:
    cpu: "500m"
    memory: "512Mi"
  redisUrl: "redis://redis:6379"
  apiUrl: "http://api:3000"
  cleanupTTLSeconds: 300
```

### Lambda Mode

```
+------------------------------------------------------------------+
|                                                                  |
|  +-----------------------+                                       |
|  | LambdaOrchestrator   |                                       |
|  | (runs in API/CLI)    |                                       |
|  +-----------+-----------+                                       |
|              |                                                   |
|              | invoke (parallelism count)                        |
|              v                                                   |
|  +--------+ +--------+ +--------+ +--------+                    |
|  |Lambda 0| |Lambda 1| |Lambda 2| |Lambda 3|                    |
|  |250 VUs | |250 VUs | |250 VUs | |250 VUs |                    |
|  +---+----+ +---+----+ +---+----+ +---+----+                    |
|      |          |          |          |                          |
|      +----------+----------+----------+                          |
|                 |                                                |
|                 v                                                |
|        +------------------+                                      |
|        | S3 Bucket        |                                      |
|        | metric-results/  |                                      |
|        +--------+---------+                                      |
|                 |                                                |
+------------------------------------------------------------------+
                  |
                  v
         +------------------+
         | Orchestrator     |
         | (aggregation)    |
         +------------------+
```

Each Lambda function executes the engine with its assigned VU share. Metrics are written to S3 as JSON files. The orchestrator polls for completion and aggregates results.

## 7. Database Schema Overview

PostgreSQL 16 with 17 tables organized into four domains:

| Domain | Tables | Purpose |
|--------|--------|---------|
| Identity | `organizations`, `users`, `organization_members` | Multi-tenant identity and RBAC |
| Project | `projects`, `environments`, `scenarios`, `scenario_sources` | Test configuration and scripts |
| Execution | `test_runs`, `workers`, `metric_buckets`, `thresholds`, `threshold_results`, `trace_samples` | Test results and metrics |
| Operations | `schedules`, `api_tokens`, `ai_analyses`, `run_costs`, `export_configs` | Scheduling, auth, AI, costs |

**Partition Strategy:** The `metric_buckets` table is partitioned by month on `bucket_start` using PostgreSQL range partitioning. Partitions are created automatically ahead of time and dropped after the 90-day retention window. This keeps per-partition sizes manageable for large-scale testing (a single run with 1000 VUs for 10 minutes produces ~60 bucket rows per endpoint).

**Retention Policy:**
- Detailed metric buckets and trace samples: 90 days
- Run summaries and AI analyses: 1 year
- Cost records: indefinite

## 8. Technology Decision Rationale

| Technology | Choice | Rationale |
|-----------|--------|-----------|
| **Runtime** | Node.js 22+ | Native ESM, excellent async I/O, `worker_threads` for VU isolation |
| **Type System** | TypeScript 5.x strict | Shared type definitions across all packages; Zod for runtime validation |
| **HTTP Client** | undici | Built into Node.js 22, HTTP/2 support, sub-millisecond timing hooks |
| **API Framework** | Fastify 5 | Schema-based validation, native WebSocket plugin, 2-3x Express throughput |
| **Dashboard** | Next.js 15 | App Router with React Server Components, streaming SSR for large datasets |
| **Charts** | Recharts | React-native, handles 1000+ data points with acceptable performance |
| **ORM** | Drizzle ORM | Type-safe SQL builder, no query abstraction overhead, native ESM |
| **Database** | PostgreSQL 16 | Range partitioning for metrics, JSONB for flexible config, GIN indexes |
| **Cache/Stream** | Redis 7 | Streams for ordered metric transport, pub/sub for worker coordination |
| **AI** | Claude API (Anthropic SDK) | `tool_use` for structured output (Zod-validated), high-quality analysis |
| **K8s Operator** | Go (kubebuilder) | CNCF-standard operator framework; no mature TypeScript alternative |
| **Testing** | Vitest | ESM-native, workspace-aware, compatible with TypeScript paths |
| **Linting** | ESLint 9 flat config | Modern config format, shared across all packages |
| **Package Manager** | pnpm | Workspace support, strict dependency resolution, disk-efficient |
| **CI/CD** | GitHub Actions | Native integration target for the load test action |
| **Container** | Docker multi-stage | Minimal production images, layer caching for monorepo |
| **Deployment** | Helm chart | Kubernetes-native deployment with configurable values |

## 9. External Integration Points

### Export Integrations

The platform supports three push-based metric export targets:

```
metric_buckets (PostgreSQL)
       |
       v
  Export Worker (background)
       |
       +---> Prometheus Remote Write (protobuf over HTTP)
       +---> Grafana Cloud (Grafana Mimir API)
       +---> Datadog (v2 series API)
```

Export configurations are stored per-project in the `export_configs` table. When a test run completes, the export worker reads metric buckets from PostgreSQL and pushes them to configured targets.

### CI/CD Integration

```
GitHub Actions Workflow
       |
       v
  uses: loadtest/action@v1
    with:
      api-url: https://loadtest.example.com
      api-token: ${{ secrets.LT_TOKEN }}
      scenario-id: uuid
       |
       v
  POST /api/v1/projects/:id/runs (trigger)
       |
       v
  Poll GET /runs/:id until completed
       |
       v
  POST PR comment with AI summary + metrics
       |
       v
  Exit 0 (pass) or 1 (regression/threshold fail)
```

### Observability

All services expose standard observability endpoints:

- `GET /healthz` -- liveness probe (always 200 if process running)
- `GET /readyz` -- readiness probe (200 if PostgreSQL + Redis connected)
- `GET /metrics` -- Prometheus exposition format

Exposed Prometheus metrics:
- `loadtest_api_request_duration_seconds` (histogram)
- `loadtest_active_test_runs` (gauge)
- `loadtest_metric_buckets_ingested_total` (counter)
- `loadtest_ai_tokens_used_total` (counter)

Structured logging uses pino with request correlation IDs (`x-request-id` header) propagated across all service boundaries.
