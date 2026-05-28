# Configuration Reference

**LoadTest Platform (LTP)** -- Configuration Guide

Version: 0.1.0 | Last updated: 2026-05-12

---

## 1. Environment Variables

### Core Variables (All Packages)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `NODE_ENV` | No | `"development"` | Environment: `"development"`, `"production"`, `"test"` |
| `LOG_LEVEL` | No | `"info"` | Pino log level: `"trace"`, `"debug"`, `"info"`, `"warn"`, `"error"`, `"fatal"` |

### API Server (`@loadtest/api`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | -- | PostgreSQL connection string. Format: `postgresql://user:pass@host:5433/loadtest` |
| `REDIS_URL` | No | -- | Redis connection string. Format: `redis://host:6379`. Required for live metrics and distributed execution |
| `JWT_SECRET` | Yes | -- | Secret key for signing JWT tokens. Minimum 32 characters recommended |
| `PORT` | No | `3000` | HTTP server listen port |
| `HOST` | No | `"0.0.0.0"` | HTTP server bind address |
| `CORS_ORIGIN` | No | `"*"` | Allowed CORS origin. Set to dashboard URL in production |
| `RATE_LIMIT_MAX` | No | `100` | Maximum requests per rate limit window |
| `RATE_LIMIT_WINDOW` | No | `"1 minute"` | Rate limit time window |

### Engine (`@loadtest/engine`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `REDIS_URL` | No | -- | Redis connection for distributed worker mode |
| `API_URL` | No | -- | Platform API URL for result upload |
| `API_TOKEN` | No | -- | API token for authenticating with the platform API |
| `WORKER_ID` | No | auto | Worker identifier for distributed execution |
| `MAX_CONNECTIONS` | No | `100` | Maximum concurrent HTTP connections per worker |
| `CONNECTION_TIMEOUT_MS` | No | `30000` | HTTP connection timeout in milliseconds |
| `IDLE_TIMEOUT_MS` | No | `60000` | HTTP keep-alive idle timeout |

### AI (`@loadtest/ai`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `ANTHROPIC_API_KEY` | Yes* | -- | Anthropic API key for Claude. *Required only when using AI features |
| `AI_MODEL` | No | `"claude-sonnet-4-20250514"` | Claude model ID for generation and analysis |
| `AI_MAX_TOKENS` | No | `4096` | Maximum tokens in AI responses |

### CLI (`@loadtest/cli`)

The CLI reads environment variables and the `.loadtestrc.yaml` config file (see Section 7). Command-line flags always take precedence.

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `ANTHROPIC_API_KEY` | No* | -- | *Required for `scenario-gen` and `analyze` commands |
| `LT_API_URL` | No | -- | Default API URL for result upload |
| `LT_API_TOKEN` | No | -- | Default API token |

### Database (`@loadtest/db`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | -- | PostgreSQL connection string (port 5433) |

### Web Dashboard (`@loadtest/web`)

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `NEXT_PUBLIC_API_URL` | Yes | -- | Public API base URL for client-side requests |
| `NEXT_PUBLIC_WS_URL` | No | -- | WebSocket URL (derived from API URL if not set) |

---

## 2. Scenario YAML Schema

Scenarios can be defined in YAML format as an alternative to JavaScript/TypeScript scripts. The YAML format is parsed by the CLI and converted to an executable configuration.

```yaml
# scenario.yaml - Complete reference
name: "Checkout Flow Load Test"
description: "Simulates users browsing products and completing checkout"

# Execution configuration
options:
  # Virtual user stages (ramp-up, sustain, ramp-down)
  stages:
    - duration: "2m"      # Duration string: "30s", "5m", "1h"
      target: 100         # Target VU count at end of stage
    - duration: "5m"
      target: 100
    - duration: "1m"
      target: 0

  # Alternative to stages: flat VU count with duration
  # vus: 100
  # duration: "10m"

  # Protocol configuration
  protocol: "http"          # "http" | "grpc" | "websocket"
  protocolConfig:
    http2: false            # Enable HTTP/2 (default: false)
    insecureSkipVerify: false  # Skip TLS verification
    maxRedirects: 5         # Maximum redirect follows

# Environment and target
env:
  BASE_URL: "https://staging.example.com"
  API_KEY: "${API_KEY}"     # Reference environment variable

# Threshold definitions
thresholds:
  http_req_duration:
    - aggregation: "p95"
      operator: "<"
      value: 500            # p95 latency must be under 500ms
      abortOnFail: false
    - aggregation: "p99"
      operator: "<"
      value: 2000
  http_req_failed:
    - aggregation: "rate"
      operator: "<"
      value: 0.01           # Error rate must be under 1%
      abortOnFail: true     # Abort test immediately on breach

# Request definitions (YAML-mode only)
requests:
  - name: "Browse Products"
    method: "GET"
    url: "${BASE_URL}/api/products"
    headers:
      Authorization: "Bearer ${API_KEY}"
    checks:
      "status is 200": "response.status === 200"
    thinkTime: 2            # Seconds to wait after this request

  - name: "Add to Cart"
    method: "POST"
    url: "${BASE_URL}/api/cart"
    body:
      productId: "{{randomUUID}}"
      quantity: 1
    headers:
      Content-Type: "application/json"
      Authorization: "Bearer ${API_KEY}"
    checks:
      "status is 201": "response.status === 201"
    thinkTime: 1

  - name: "Checkout"
    method: "POST"
    url: "${BASE_URL}/api/checkout"
    body:
      paymentMethod: "credit_card"
    checks:
      "status is 200": "response.status === 200"
      "has order ID": "JSON.parse(response.body).orderId !== undefined"
```

### Schema Field Reference

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `name` | string | Required | Scenario name |
| `description` | string | `""` | Human-readable description |
| `options.stages` | Stage[] | -- | VU ramp stages |
| `options.stages[].duration` | string | Required | Stage duration (e.g., "30s", "5m") |
| `options.stages[].target` | integer | Required | Target VU count |
| `options.vus` | integer | `1` | Flat VU count (alternative to stages) |
| `options.duration` | string | `"1m"` | Flat duration (used with `vus`) |
| `options.protocol` | string | `"http"` | Protocol: `"http"`, `"grpc"`, `"websocket"` |
| `options.protocolConfig` | object | `{}` | Protocol-specific settings |
| `env` | object | `{}` | Key-value environment variables |
| `thresholds` | object | `{}` | Metric threshold rules (see Section 3) |
| `requests` | Request[] | -- | Ordered request definitions (YAML mode) |
| `requests[].name` | string | Required | Request display name |
| `requests[].method` | string | Required | HTTP method |
| `requests[].url` | string | Required | Request URL (supports `${VAR}` interpolation) |
| `requests[].headers` | object | `{}` | Request headers |
| `requests[].body` | object/string | -- | Request body (auto-serialized to JSON for objects) |
| `requests[].checks` | object | `{}` | Named check expressions |
| `requests[].thinkTime` | number | `0` | Seconds to sleep after this request |

---

## 3. Threshold Configuration

Thresholds define pass/fail criteria for test metrics. They can be specified in scenario YAML, JavaScript scripts, or via the API.

### Syntax

```
<metric_name>{<aggregation>} <operator> <value>
```

**Examples:**

```
http_req_duration{p(95)} < 500
http_req_duration{p(99)} < 2000
http_req_duration{avg} < 200
http_req_failed{rate} < 0.01
http_reqs{count} > 10000
http_req_duration{max} < 5000
```

### Available Aggregations

| Aggregation | Description |
|-------------|-------------|
| `p50` | 50th percentile (median) |
| `p90` | 90th percentile |
| `p95` | 95th percentile |
| `p99` | 99th percentile |
| `avg` | Arithmetic mean |
| `max` | Maximum observed value |
| `rate` | Rate (0.0 - 1.0), used for error rate |
| `count` | Total count |

### Available Operators

| Operator | Description |
|----------|-------------|
| `<` | Less than |
| `<=` | Less than or equal |
| `>` | Greater than |
| `>=` | Greater than or equal |
| `==` | Equal to |

### Threshold Configuration Object

When defining thresholds programmatically (API or YAML):

```json
{
  "metricName": "http_req_duration",
  "aggregation": "p95",
  "operator": "<",
  "value": 500,
  "abortOnFail": false,
  "config": {}
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `metricName` | string | Yes | Metric name |
| `aggregation` | string | Yes | Aggregation function |
| `operator` | string | Yes | Comparison operator |
| `value` | number | Yes | Threshold value |
| `abortOnFail` | boolean | No | Abort test immediately on breach (default: false) |
| `config` | object | No | Additional configuration |

### Threshold in JavaScript Scripts

```javascript
export const options = {
  thresholds: {
    'http_req_duration': ['p(95)<500', 'p(99)<2000'],
    'http_req_failed': ['rate<0.01'],
  },
};
```

---

## 4. API Server Configuration

The `ServerConfig` type defines the API server configuration:

```typescript
type ServerConfig = {
  port?: number;         // Default: 3000
  host?: string;         // Default: "0.0.0.0"
  jwtSecret: string;     // Required: JWT signing secret
  databaseUrl: string;   // Required: PostgreSQL connection string
  redisUrl?: string;     // Optional: Redis for live metrics
  logLevel?: string;     // Default: "info"
};
```

### CORS Configuration

CORS is enabled globally. In production, restrict the origin:

```typescript
// Configured via @fastify/cors
{
  origin: process.env.CORS_ORIGIN || true,  // true = reflect request origin
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  credentials: true,
}
```

### Rate Limit Customization

Rate limiting is configured via `@fastify/rate-limit`:

```typescript
{
  max: parseInt(process.env.RATE_LIMIT_MAX || '100'),
  timeWindow: process.env.RATE_LIMIT_WINDOW || '1 minute',
  keyGenerator: (request) => {
    // API tokens: key by token prefix
    const auth = request.headers.authorization ?? '';
    if (auth.startsWith('Bearer lt_')) {
      return `token:${auth.slice(7, 18)}`;
    }
    // JWT/anonymous: key by IP
    return request.ip;
  },
}
```

---

## 5. Engine Configuration

### Worker Pool Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `maxVUsPerWorker` | `250` | Maximum VUs per worker thread |
| `bucketIntervalMs` | `10000` | Metric bucket flush interval (10 seconds) |
| `gracefulShutdownMs` | `10000` | Maximum wait for active iterations on abort |

### Connection Limits

| Setting | Default | Description |
|---------|---------|-------------|
| `maxConnections` | `100` | Maximum concurrent HTTP connections per worker |
| `connectionTimeout` | `30000` | TCP connection timeout (ms) |
| `idleTimeout` | `60000` | Keep-alive idle timeout (ms) |
| `maxRedirects` | `5` | Maximum HTTP redirects to follow |
| `tlsRejectUnauthorized` | `true` | Validate TLS certificates |

### Redis Publisher Configuration

```typescript
type RedisPublisherConfig = {
  url: string;            // Redis connection URL
  streamKey?: string;     // Default: "metrics:{runId}"
  maxStreamLength?: number;  // Default: 10000 entries
  batchSize?: number;     // Default: 100 metric entries per XADD
};
```

---

## 6. CLI Configuration File (.loadtestrc.yaml)

The CLI loads configuration from `.loadtestrc.yaml` in the current directory or any parent directory. Command-line flags override file values.

```yaml
# .loadtestrc.yaml
# Project defaults for the lt CLI

# API connection (for result upload and remote execution)
api:
  url: "https://loadtest.example.com"
  token: "${LT_API_TOKEN}"          # Can reference env vars

# Default project and environment
defaults:
  projectId: "uuid"
  environmentId: "uuid"
  executionMode: "local"            # "local" | "kubernetes" | "lambda"

# Default test options
options:
  vus: 10
  duration: "1m"
  thinkTime: 1

# AI configuration
ai:
  model: "claude-sonnet-4-20250514"
  # apiKey loaded from ANTHROPIC_API_KEY env var

# Output configuration
output:
  format: "terminal"                # "terminal" | "json" | "csv"
  verbose: false

# Kubernetes defaults
kubernetes:
  context: "my-cluster"
  namespace: "loadtest"
  image: "loadtest/engine:0.1.0"
  resources:
    cpu: "500m"
    memory: "512Mi"

# Lambda defaults
lambda:
  functionName: "loadtest-worker"
  region: "us-east-1"
  memoryMB: 1024
  timeoutSeconds: 900
```

### Config File Search Order

1. `.loadtestrc.yaml` in the current directory
2. `.loadtestrc.yaml` in parent directories (up to home)
3. `~/.config/loadtest/config.yaml` (global config)

---

## 7. Kubernetes CRD Specification

### LoadTest Custom Resource

```yaml
apiVersion: loadtest.io/v1alpha1
kind: LoadTest
metadata:
  name: checkout-load-test
  namespace: loadtest
spec:
  # Required: scenario reference
  scenarioRef: "uuid"              # Scenario ID from the platform

  # Required: test configuration
  targetVUs: 1000                  # Total virtual users across all workers
  parallelism: 4                   # Number of worker pods
  duration: "10m"                  # Total test duration

  # Optional: ramp stages
  stages:
    - duration: "2m"
      target: 1000
    - duration: "6m"
      target: 1000
    - duration: "2m"
      target: 0

  # Required: worker pod configuration
  image: "loadtest/engine:0.1.0"   # Engine container image
  imagePullPolicy: "IfNotPresent"

  # Optional: resource limits per worker pod
  resources:
    requests:
      cpu: "250m"
      memory: "256Mi"
    limits:
      cpu: "1000m"
      memory: "1Gi"

  # Required: infrastructure connection
  redisUrl: "redis://redis.loadtest.svc:6379"
  apiUrl: "http://api.loadtest.svc:3000"
  apiToken: "lt_..."               # Or reference a Secret

  # Optional: secret reference for API token
  apiTokenSecretRef:
    name: "loadtest-api-token"
    key: "token"

  # Optional: pod scheduling
  nodeSelector:
    kubernetes.io/os: "linux"
  tolerations: []
  affinity: {}

  # Optional: cleanup
  cleanupTTLSeconds: 300           # Delete worker pods N seconds after completion

  # Optional: environment variables for workers
  env:
    - name: "TARGET_URL"
      value: "https://staging.example.com"

status:
  phase: "Running"                 # Pending | Running | Completed | Failed
  startTime: "2026-05-12T10:00:00Z"
  completionTime: null
  activeWorkers: 4
  succeededWorkers: 0
  failedWorkers: 0
  conditions:
    - type: "Ready"
      status: "True"
      lastTransitionTime: "2026-05-12T10:00:05Z"
      reason: "AllWorkersRunning"
      message: "All 4 worker pods are running"
```

### CRD Field Reference

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `spec.scenarioRef` | string | Yes | Scenario UUID |
| `spec.targetVUs` | integer | Yes | Total VUs (divided across workers) |
| `spec.parallelism` | integer | Yes | Worker pod count |
| `spec.duration` | string | Yes | Test duration (e.g., "10m") |
| `spec.stages` | Stage[] | No | Ramp stages (overrides flat VU/duration) |
| `spec.image` | string | Yes | Container image for worker pods |
| `spec.resources` | ResourceRequirements | No | Kubernetes resource requests/limits |
| `spec.redisUrl` | string | Yes | Redis connection for metric streaming |
| `spec.apiUrl` | string | Yes | Platform API for result submission |
| `spec.apiToken` | string | Conditional | API token (or use `apiTokenSecretRef`) |
| `spec.apiTokenSecretRef` | SecretRef | Conditional | Kubernetes Secret reference |
| `spec.cleanupTTLSeconds` | integer | No | Pod cleanup delay after completion (default: 300) |
| `spec.env` | EnvVar[] | No | Additional env vars for workers |
| `spec.nodeSelector` | object | No | Pod scheduling node selector |

---

## 8. Helm Chart Values

The Helm chart deploys the complete platform (API, dashboard, Redis, operator).

```yaml
# helm/load-testing-platform/values.yaml

# Global settings
global:
  imageTag: "0.1.0"
  imagePullPolicy: "IfNotPresent"
  imagePullSecrets: []

# API server
api:
  replicas: 2
  image:
    repository: "loadtest/api"
    tag: ""                        # Defaults to global.imageTag
  port: 3000
  resources:
    requests:
      cpu: "250m"
      memory: "256Mi"
    limits:
      cpu: "1000m"
      memory: "512Mi"
  env:
    JWT_SECRET: ""                 # Required: set via --set or values override
    LOG_LEVEL: "info"
  service:
    type: "ClusterIP"
    port: 3000
  ingress:
    enabled: false
    className: "nginx"
    hosts:
      - host: "api.loadtest.example.com"
        paths:
          - path: "/"
            pathType: "Prefix"
    tls: []

# Web dashboard
web:
  replicas: 2
  image:
    repository: "loadtest/web"
    tag: ""
  port: 3001
  resources:
    requests:
      cpu: "100m"
      memory: "128Mi"
    limits:
      cpu: "500m"
      memory: "256Mi"
  env:
    NEXT_PUBLIC_API_URL: ""        # Required: public API URL
  ingress:
    enabled: false
    className: "nginx"
    hosts:
      - host: "loadtest.example.com"
        paths:
          - path: "/"
            pathType: "Prefix"

# PostgreSQL
postgresql:
  enabled: true                    # Set false to use external database
  image:
    repository: "postgres"
    tag: "16-alpine"
  port: 5433
  auth:
    database: "loadtest"
    username: "loadtest"
    password: ""                   # Required
  persistence:
    enabled: true
    size: "20Gi"
    storageClass: ""
  resources:
    requests:
      cpu: "250m"
      memory: "256Mi"
    limits:
      cpu: "1000m"
      memory: "1Gi"

# External database (when postgresql.enabled=false)
externalDatabase:
  url: ""                          # Full connection string

# Redis
redis:
  enabled: true                    # Set false to use external Redis
  image:
    repository: "redis"
    tag: "7-alpine"
  port: 6379
  persistence:
    enabled: true
    size: "5Gi"
  resources:
    requests:
      cpu: "100m"
      memory: "128Mi"
    limits:
      cpu: "500m"
      memory: "256Mi"

# External Redis (when redis.enabled=false)
externalRedis:
  url: ""

# Kubernetes operator
operator:
  enabled: true
  image:
    repository: "loadtest/k8s-operator"
    tag: ""
  resources:
    requests:
      cpu: "100m"
      memory: "64Mi"
    limits:
      cpu: "500m"
      memory: "128Mi"
  rbac:
    create: true
  serviceAccount:
    create: true
    name: ""

# Worker defaults (for distributed test execution)
worker:
  image:
    repository: "loadtest/engine"
    tag: ""
  defaultResources:
    requests:
      cpu: "250m"
      memory: "256Mi"
    limits:
      cpu: "1000m"
      memory: "512Mi"
  serviceAccount:
    create: true
    name: ""

# Monitoring
monitoring:
  serviceMonitor:
    enabled: false
    interval: "30s"
    namespace: ""
  prometheusRule:
    enabled: false
```

---

## 9. Export Integration Configurations

### Prometheus Remote Write

```json
{
  "type": "prometheus",
  "config": {
    "remote_write_url": "https://prometheus.example.com/api/v1/write",
    "username": "prom_user",
    "password": "prom_pass",
    "headers": {},
    "batch_size": 500,
    "flush_interval_ms": 5000,
    "metric_prefix": "loadtest_"
  }
}
```

### Grafana Cloud

```json
{
  "type": "grafana",
  "config": {
    "url": "https://influx-prod-us-central1.grafana.net/api/v1/push/influx/write",
    "user_id": "12345",
    "api_key": "glc_...",
    "org_slug": "myorg",
    "metric_prefix": "loadtest_"
  }
}
```

### Datadog

```json
{
  "type": "datadog",
  "config": {
    "api_key": "dd_...",
    "site": "datadoghq.com",
    "metric_prefix": "loadtest.",
    "tags": ["env:staging", "team:platform"],
    "batch_size": 500
  }
}
```

All export credentials are stored encrypted in the `export_configs` table. The export worker decrypts credentials at push time and never logs them.
