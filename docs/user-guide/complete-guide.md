# LoadTest Platform Complete Guide

This is the authoritative reference for the LoadTest Platform (LTP). It covers every major feature in detail: scenario authoring, AI-powered generation, execution modes, load profiles, thresholds, metrics, analysis, project management, scheduling, and data-driven testing. If the [Getting Started](getting-started.md) guide introduced you to the platform, this guide takes you deep.

---

## Table of Contents

1. [Core Concepts](#core-concepts)
2. [Scenario Authoring](#scenario-authoring)
3. [AI Scenario Generation](#ai-scenario-generation)
4. [Execution Modes](#execution-modes)
5. [Load Profiles](#load-profiles)
6. [Thresholds](#thresholds)
7. [Metrics and Analysis](#metrics-and-analysis)
8. [Working with Projects](#working-with-projects)
9. [Scheduling](#scheduling)
10. [Environment Variables and Secrets](#environment-variables-and-secrets)
11. [Data-Driven Testing](#data-driven-testing)
12. [CI/CD Integration](#cicd-integration)
13. [Observability and Exports](#observability-and-exports)

---

## Core Concepts

### Scenarios

A scenario is the definition of a load test. It describes what your virtual users will do: which endpoints they will call, in what order, with what data, and how long they will wait between actions. Scenarios can be written in YAML, JavaScript, or TypeScript. Each scenario is versioned -- every time you change the script content, the version number increments and a new content hash is computed.

### Test Runs

A test run is a single execution of a scenario with specific parameters: the number of virtual users, the duration, the execution mode, and so on. Each run has its own unique ID, a status that progresses through a state machine (`pending` -> `initializing` -> `running` -> `completed` or `failed` or `cancelled`), and its own collected metrics.

### Virtual Users (VUs)

Virtual users are simulated clients that execute your scenario concurrently. Each VU independently follows the scenario script in a loop: it makes requests, waits for responses, checks assertions, pauses for think times, and then starts the next iteration. The number of active VUs at any given moment is the "load" being placed on your application.

### Protocols

LTP supports multiple network protocols. HTTP/1.1 and HTTP/2 are fully supported with sub-millisecond timing instrumentation that breaks down each request into DNS resolution, TCP connection, TLS handshake, time to first byte (TTFB), and content download phases. WebSocket and gRPC protocol support is planned for a future release.

### Metrics

During a test run, the engine collects metrics in periodic time buckets (default: 10 seconds). Each bucket records the request count, error count, and latency percentiles (p50, p90, p95, p99, min, max, average) for each endpoint. These buckets are what get plotted as time-series charts in the dashboard and are stored in the database for historical analysis.

### Thresholds

Thresholds are pass/fail rules that you define for your test. For example, "the 95th percentile latency must be under 500ms" or "the error rate must be below 1%." If any threshold is breached when the test completes, the test is marked as failed and the CLI exits with a non-zero exit code -- making thresholds ideal for CI/CD quality gates.

---

## Scenario Authoring

Scenarios can be authored in YAML format (recommended for most users) or in JavaScript/TypeScript (for advanced use cases requiring programmatic logic).

### YAML Scenario Format

A YAML scenario file has three main sections: `config`, `thresholds`, and `scenarios`.

```yaml
config:
  target: "https://api.example.com"
  phases:
    - duration: 30s
      arrivalRate: 10
      name: "Warm-up"
    - duration: 2m
      arrivalRate: 50
      name: "Sustained load"
    - duration: 30s
      arrivalRate: 0
      name: "Ramp-down"
  defaults:
    headers:
      Content-Type: "application/json"
      Accept: "application/json"

thresholds:
  http_req_duration:
    - p95 < 500
    - p99 < 1000
  http_req_failed:
    - rate < 0.01

scenarios:
  - name: "Browse and Purchase"
    weight: 70
    flow:
      - post:
          url: "/auth/login"
          json:
            email: "testuser@example.com"
            password: "testpass123"
          capture:
            - json: "$.token"
              as: "authToken"

      - think: 2

      - get:
          url: "/api/products"
          headers:
            Authorization: "Bearer {{ authToken }}"
          expect:
            - statusCode: 200

      - think: 3

      - get:
          url: "/api/products/{{ $randomInt(1, 100) }}"
          headers:
            Authorization: "Bearer {{ authToken }}"
          capture:
            - json: "$.id"
              as: "productId"
            - json: "$.price"
              as: "productPrice"

      - think: 1

      - post:
          url: "/api/cart/items"
          headers:
            Authorization: "Bearer {{ authToken }}"
          json:
            productId: "{{ productId }}"
            quantity: 1
          expect:
            - statusCode: 201

      - think: 5

      - post:
          url: "/api/checkout"
          headers:
            Authorization: "Bearer {{ authToken }}"
          json:
            paymentMethod: "card"
          expect:
            - statusCode: 200

  - name: "Browse Only"
    weight: 30
    flow:
      - get:
          url: "/api/products"
          expect:
            - statusCode: 200

      - think: 2

      - get:
          url: "/api/products/{{ $randomInt(1, 100) }}"
          expect:
            - statusCode: 200
```

### HTTP Requests

Each step in a scenario flow defines an HTTP request. Supported methods are `get`, `post`, `put`, `patch`, and `delete`.

**Request options:**

| Option | Description |
| --- | --- |
| `url` | The request path (appended to `config.target`) |
| `headers` | Key-value pairs of HTTP headers |
| `json` | JSON request body (automatically sets Content-Type) |
| `body` | Raw string request body |
| `form` | URL-encoded form data |
| `querystring` | Query parameters as key-value pairs |
| `followRedirect` | Whether to follow HTTP redirects (default: true) |
| `timeout` | Request timeout in milliseconds |

### Assertions (Expectations)

The `expect` block on any request defines assertions that are checked for each response:

```yaml
expect:
  - statusCode: 200
  - contentType: "application/json"
  - hasHeader: "X-Request-Id"
  - jsonPath: "$.data.length"
    greaterThan: 0
  - body: "success"
```

Available assertion types:

| Assertion | Description |
| --- | --- |
| `statusCode` | Exact HTTP status code match |
| `contentType` | Response Content-Type contains this string |
| `hasHeader` | Response includes this header |
| `jsonPath` + comparison | Evaluate a JSONPath expression and compare |
| `body` | Response body contains this string |

### Data Extraction (Capture)

Use `capture` to extract values from responses and use them in subsequent requests:

```yaml
capture:
  - json: "$.token"           # JSONPath expression
    as: "authToken"            # Variable name for later use
  - header: "X-Request-Id"
    as: "requestId"
  - regex: "csrf_token=([a-f0-9]+)"
    as: "csrfToken"
```

Extracted values are available in subsequent steps using `{{ variableName }}` syntax.

### Think Times

Think times simulate realistic user pauses between actions. Without think times, virtual users would fire requests as fast as possible, which does not represent real user behavior.

```yaml
- think: 3          # Pause for 3 seconds
- think:            # Randomized pause
    min: 1
    max: 5
```

### Template Expressions

Scenarios support template expressions for dynamic values:

| Expression | Description |
| --- | --- |
| `{{ variableName }}` | Captured variable from a previous step |
| `{{ $randomInt(min, max) }}` | Random integer in range |
| `{{ $randomString(length) }}` | Random alphanumeric string |
| `{{ $uuid() }}` | Random UUID v4 |
| `{{ $timestamp() }}` | Current Unix timestamp in seconds |
| `{{ $isoDate() }}` | Current date in ISO 8601 format |
| `{{ $env.VAR_NAME }}` | Environment variable |

### JavaScript/TypeScript Scenarios

For scenarios that need programmatic logic (conditional flows, loops, computed values), you can write JavaScript or TypeScript:

```javascript
import { http, check, sleep, group } from '@loadtest/core';

export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '2m', target: 50 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    'http_req_duration': ['p(95)<500'],
    'http_req_failed': ['rate<0.01'],
  },
};

export default function () {
  // Login
  const loginRes = http.post('https://api.example.com/auth/login', {
    json: { email: 'testuser@example.com', password: 'testpass123' },
  });

  check(loginRes, {
    'login successful': (r) => r.status === 200,
    'has token': (r) => r.json('token') !== undefined,
  });

  const token = loginRes.json('token');

  sleep(2);

  // Browse products
  group('Browse', () => {
    const products = http.get('https://api.example.com/api/products', {
      headers: { Authorization: `Bearer ${token}` },
    });

    check(products, {
      'products loaded': (r) => r.status === 200,
      'has items': (r) => r.json('data').length > 0,
    });
  });

  sleep(3);

  // Checkout
  group('Checkout', () => {
    const checkout = http.post('https://api.example.com/api/checkout', {
      headers: { Authorization: `Bearer ${token}` },
      json: { paymentMethod: 'card' },
    });

    check(checkout, {
      'checkout successful': (r) => r.status === 200,
    });
  });

  sleep(1);
}
```

---

## AI Scenario Generation

LTP's standout feature is its ability to automatically generate complete, runnable test scenarios from various sources using AI. This turns what is normally a multi-hour scripting task into a single command.

### Supported Sources

#### OpenAPI 3.x and Swagger 2.0 Specifications

The most reliable source for AI generation. LTP parses your API specification, identifies all endpoints with their methods, parameters, request bodies, and authentication schemes, and then uses AI to compose them into realistic user journeys.

```bash
lt scenarios generate --source ./openapi.yaml --output checkout-test.yaml
```

The AI does not just list your endpoints sequentially. It understands API semantics and creates realistic flows: authenticate first, then browse, then add to cart, then checkout. It generates appropriate think times between steps and includes assertions based on the documented response schemas.

**What the AI reads from your spec:**
- Endpoint paths, methods, and summaries
- Request parameters (path, query, header)
- Request body schemas with example values
- Response schemas for assertion generation
- Security schemes (API key, Bearer token, OAuth2)
- Server URLs for target configuration

#### HAR Files (HTTP Archive)

HAR files are recordings of real browser traffic that you can export from your browser's developer tools (Network tab -> Export HAR). LTP parses the HAR file, identifies unique endpoints, calculates average response times, and uses AI to generate a scenario that replays the recorded traffic pattern.

```bash
lt scenarios generate --source ./traffic-recording.har --output replay-test.yaml
```

The AI preserves the original request sequencing and generates think times that match the actual pauses between requests in the recording (within 20% tolerance). It also normalizes dynamic URL segments (like IDs) into patterns.

**How to export a HAR file:**
1. Open your browser's developer tools (F12 or Cmd+Shift+I)
2. Go to the Network tab
3. Navigate through the user flow you want to test
4. Right-click in the Network panel and select "Save all as HAR"

#### cURL Commands

You can generate scenarios from individual cURL commands or collections of them:

```bash
lt scenarios generate --source "curl -X POST https://api.example.com/login -H 'Content-Type: application/json' -d '{\"email\":\"user@test.com\"}'" --output login-test.yaml
```

#### Natural Language Descriptions

For quick prototyping or when you do not have formal API documentation, you can describe what you want in plain English:

```bash
lt scenarios generate --source "simulate 200 users browsing an e-commerce store, searching for products, adding items to cart, and completing checkout with credit card payment" --output ecommerce-test.yaml
```

The AI generates a plausible scenario based on common API patterns, but the endpoint URLs and request bodies will need to be adjusted to match your actual API.

### Generation Options

| Option | Description |
| --- | --- |
| `--output <file>` | Output file path (default: stdout) |
| `--model <name>` | AI model to use for generation |
| `--include-auth` | Include authentication steps in generated scenarios |
| `--think-times` | Include think times between steps (default: enabled) |
| `--vus <count>` | Target virtual user count for the generated load profile |
| `--duration <time>` | Target duration for the generated load profile |
| `--focus <endpoints>` | Comma-separated list of endpoint paths to prioritize |
| `--language <lang>` | Output language: yaml (default), javascript, typescript |
| `--dry-run` | Parse the source and show detected endpoints without calling the AI |

### Customizing Generated Scenarios

AI-generated scenarios are a starting point. You will typically want to customize them:

1. **Review the flow logic.** The AI makes reasonable assumptions about user journeys, but your application may have specific flows that differ.
2. **Update authentication.** Replace placeholder credentials with test account credentials or environment variable references.
3. **Adjust think times.** The defaults are reasonable, but you may want shorter think times for stress tests or longer ones for soak tests.
4. **Tune thresholds.** The AI sets conservative thresholds. Adjust them based on your SLOs.
5. **Add data variety.** Replace hardcoded values with template expressions or CSV data files for more realistic tests.

### Dry Run Mode

Use `--dry-run` to preview what the AI will generate without making an API call:

```bash
lt scenarios generate --source ./openapi.yaml --dry-run
```

This parses your source file and displays the detected endpoints, methods, and any identified security schemes. Useful for verifying that your spec file is being read correctly before spending AI tokens on generation.

---

## Execution Modes

LTP supports three execution modes, each suited to different scale requirements.

### Local Execution

The default mode. The test runs on your local machine using a single process. Best for development, debugging, and moderate load levels.

```bash
lt run my-test.yaml --vus 100 --duration 5m
```

**Capacity:** A single machine can typically support 1,000-2,000 virtual users depending on the test scenario complexity, the protocol, and the machine's resources (CPU, memory, network bandwidth).

**Requirements:** Only the CLI package. No database, API server, or infrastructure dependencies needed.

**When to use:** Development and debugging of scenarios, quick sanity checks, CI/CD pipeline tests at moderate load levels.

### Distributed Execution (Kubernetes)

For tests that exceed single-machine capacity. LTP deploys worker pods across your Kubernetes cluster, distributes virtual users evenly among them, streams metrics back to the controller, and aggregates results.

```bash
lt run my-test.yaml --vus 5000 --duration 10m --distributed --parallelism 10
```

This creates 10 worker pods, each running 500 virtual users. The Kubernetes operator manages the entire lifecycle: creating pods, distributing configuration, monitoring health, aggregating metrics, and cleaning up when the test completes.

**Capacity:** 10,000+ concurrent virtual users depending on cluster size.

**Requirements:** A Kubernetes 1.28+ cluster with the LTP operator installed, sufficient RBAC permissions to create pods and custom resources.

**How it works:**
1. The CLI (or API) creates a `LoadTest` custom resource in your cluster
2. The LTP operator detects the new resource and creates worker pods
3. Each worker pod receives its VU assignment and scenario configuration
4. Workers stream metrics via Redis Streams to the API server
5. The API server aggregates metrics from all workers into unified time-series data
6. When all workers complete, the operator updates the `LoadTest` status and cleans up pods

**Failure handling:** If a worker pod fails or is evicted, the operator marks it as failed, captures partial results, and marks the overall test as "degraded" (not failed) if the majority of workers completed successfully.

### Serverless Execution (AWS Lambda)

An alternative to Kubernetes for teams that prefer serverless infrastructure. LTP invokes Lambda functions to generate load, with each function handling a share of the virtual users.

```bash
lt run my-test.yaml --vus 2000 --duration 5m --lambda --parallelism 20
```

**Capacity:** Dependent on your Lambda concurrency limits and region.

**Requirements:** An AWS account with Lambda permissions and appropriate VPC configuration for reaching your test targets.

**When to use:** When you do not have a Kubernetes cluster, when you want zero infrastructure to manage, or when you need geographic distribution across AWS regions.

---

## Load Profiles

The load profile defines how virtual user activity changes over the duration of your test. Different profiles answer different questions about your application's performance.

### Constant Load

Maintains a fixed number of virtual users for the entire duration. Useful for steady-state performance measurement and soak testing.

```yaml
config:
  phases:
    - duration: 10m
      arrivalRate: 100
      name: "Constant load"
```

### Ramp-Up / Ramp-Down

Gradually increases virtual users to a target level, holds, then gradually decreases. This is the most common profile for standard load tests.

```yaml
config:
  phases:
    - duration: 1m
      arrivalRate: 0
      rampTo: 200
      name: "Ramp up"
    - duration: 5m
      arrivalRate: 200
      name: "Sustain"
    - duration: 1m
      arrivalRate: 200
      rampTo: 0
      name: "Ramp down"
```

### Step Load

Increases load in discrete steps, holding each level for a period before stepping up again. Ideal for finding the exact capacity limit of your application.

```yaml
config:
  phases:
    - duration: 2m
      arrivalRate: 50
      name: "Step 1: 50 VUs"
    - duration: 2m
      arrivalRate: 100
      name: "Step 2: 100 VUs"
    - duration: 2m
      arrivalRate: 200
      name: "Step 3: 200 VUs"
    - duration: 2m
      arrivalRate: 400
      name: "Step 4: 400 VUs"
    - duration: 2m
      arrivalRate: 800
      name: "Step 5: 800 VUs"
```

### Spike Test

Maintains a baseline load then suddenly spikes to a much higher level for a short period. Tests your application's ability to handle sudden traffic surges.

```yaml
config:
  phases:
    - duration: 2m
      arrivalRate: 50
      name: "Normal load"
    - duration: 10s
      arrivalRate: 50
      rampTo: 500
      name: "Spike ramp"
    - duration: 1m
      arrivalRate: 500
      name: "Spike sustain"
    - duration: 10s
      arrivalRate: 500
      rampTo: 50
      name: "Recovery"
    - duration: 2m
      arrivalRate: 50
      name: "Post-spike baseline"
```

### Soak Test

Low-to-moderate load sustained over a long period (hours). Designed to uncover problems that only manifest over time: memory leaks, connection pool exhaustion, log file growth, cache degradation.

```yaml
config:
  phases:
    - duration: 5m
      arrivalRate: 0
      rampTo: 100
      name: "Ramp up"
    - duration: 4h
      arrivalRate: 100
      name: "Soak"
    - duration: 5m
      arrivalRate: 100
      rampTo: 0
      name: "Ramp down"
```

---

## Thresholds

Thresholds are pass/fail criteria that determine whether a test run succeeded. They are the mechanism that makes load testing actionable in CI/CD pipelines: if a threshold is breached, the test fails and the pipeline can be blocked.

### Defining Thresholds in YAML

```yaml
thresholds:
  http_req_duration:
    - p95 < 500        # 95th percentile must be under 500ms
    - p99 < 1000       # 99th percentile must be under 1000ms
    - avg < 200        # Average must be under 200ms
  http_req_failed:
    - rate < 0.01      # Error rate must be under 1%
  http_reqs:
    - count > 10000    # Must complete at least 10,000 requests
    - rate > 100       # Must sustain at least 100 RPS
```

### Available Metrics for Thresholds

| Metric | Description |
| --- | --- |
| `http_req_duration` | Total request duration (ms) |
| `http_req_failed` | Failed request rate |
| `http_reqs` | Total request count / rate |
| `http_req_connecting` | TCP connection time (ms) |
| `http_req_tls_handshaking` | TLS handshake time (ms) |
| `http_req_waiting` | Time to first byte (ms) |
| `http_req_receiving` | Content download time (ms) |

### Available Aggregations

| Aggregation | Description |
| --- | --- |
| `p50`, `p90`, `p95`, `p99` | Percentile values |
| `avg` | Mean value |
| `min`, `max` | Minimum and maximum values |
| `rate` | Rate per second (for counts) or ratio (for errors) |
| `count` | Total count |

### Threshold Operators

| Operator | Meaning |
| --- | --- |
| `<` | Less than |
| `<=` | Less than or equal |
| `>` | Greater than |
| `>=` | Greater than or equal |
| `==` | Equal to |

### Abort on Failure

You can configure a threshold to abort the test early if breached, rather than waiting for the full duration to complete:

```yaml
thresholds:
  http_req_failed:
    - rate < 0.10
      abortOnFail: true    # Stop the test if error rate exceeds 10%
      gracePeriod: 30s      # Wait 30s before evaluating (ramp-up grace)
```

### Endpoint-Specific Thresholds

Apply thresholds to specific endpoints rather than globally:

```yaml
thresholds:
  "http_req_duration{url:/api/checkout}":
    - p95 < 300       # Checkout must be faster than 300ms at p95
  "http_req_duration{url:/api/products}":
    - p95 < 1000      # Product listing can be slower
```

---

## Metrics and Analysis

### What Metrics Are Collected

During every test run, the LTP engine collects detailed timing data for each HTTP request and aggregates it into 10-second buckets. For each bucket, the following metrics are recorded per endpoint:

- **Request count:** Total requests in this time window
- **Error count:** Requests that returned an error (4xx/5xx status or network failure)
- **Latency percentiles:** p50, p90, p95, p99, min, max, average (in milliseconds)
- **Protocol-specific metrics:** DNS resolution time, TCP connection time, TLS handshake time, time to first byte (TTFB), content download time
- **Active VUs:** Number of virtual users active at the time of this bucket

All percentiles are calculated using HDR Histogram data structures, which provide accuracy within 1% error across the full range of values.

### Regression Detection

When you compare two test runs (either manually via the comparison view or automatically during CI/CD), LTP uses statistical methods to determine whether performance has changed significantly.

**How it works:**

1. LTP collects the per-bucket metrics from both the current run and the baseline run
2. For each endpoint, it performs a Welch's t-test comparing the latency distributions
3. A regression is flagged only when the difference is statistically significant (p-value < 0.05) AND the magnitude of the change exceeds a minimum threshold (default: 10%)
4. This two-criteria approach (statistical significance + practical significance) keeps the false positive rate below 5%

**Baseline selection:** By default, LTP compares against the most recent passing run for the same scenario. You can override this by specifying a baseline run ID explicitly.

**Regression verdicts per endpoint:**
- **Regression:** Statistically significant performance degradation
- **Improvement:** Statistically significant performance improvement
- **Stable:** No statistically significant change

### Anomaly Detection

Beyond regression detection, LTP automatically scans for unusual patterns in your test metrics:

- **Bimodal distributions:** When response times cluster around two distinct values (suggesting two different code paths or a resource contention issue)
- **Sudden spikes:** Abrupt latency increases that occur within a few seconds
- **Step changes:** Latency that increases and stays elevated (different from a temporary spike)
- **Error bursts:** Clusters of errors within a short time window
- **Throughput drops:** Sudden decreases in requests per second

Each anomaly is reported with a type, severity (critical/warning/info), timestamp, and a description.

### AI Analysis

After a test completes, you can request an AI-powered analysis that examines all collected metrics and produces:

1. **Plain-language summary:** A 2-5 sentence overview of what happened during the test, written for a non-technical audience
2. **Severity rating:** An overall assessment (healthy, warning, critical)
3. **Typed findings:** A list of specific issues, each categorized as:
   - **Bottleneck:** An endpoint or resource that is limiting overall performance
   - **Regression:** A degradation compared to the baseline
   - **Anomaly:** An unusual pattern in the metrics
   - **Recommendation:** A specific, actionable suggestion for improvement
4. **Confidence scores:** Each finding includes a confidence score (0-1) indicating how certain the AI is about the finding
5. **Capacity estimate:** An estimate of the maximum safe virtual user count before performance degrades, with a confidence percentage and the limiting factor

Request analysis from the CLI:

```bash
lt analyze <run-id>
lt analyze <run-id> --type all --verbose
```

Or from the dashboard, click the "Analyze" button on any completed test run.

---

## Working with Projects

### Organization and Structure

LTP organizes work into a hierarchy:

- **Organization:** The top-level tenant. All data is scoped by organization. Users can create organizations and invite team members.
- **Project:** A logical grouping within an organization, typically corresponding to a service or application you are testing. Each project has its own scenarios, test runs, environments, and settings.
- **Environment:** A named target configuration (staging, production, etc.) with a base URL and configuration variables.
- **Scenario:** A versioned test script within a project.

### Creating a Project

From the dashboard, click "New Project" and provide a name, description, and default target URL. From the CLI:

```bash
lt init
```

This interactive wizard creates a new project and stores the configuration locally.

### Managing Team Access

LTP supports role-based access control (RBAC) with four roles:

| Role | Capabilities |
| --- | --- |
| **Owner** | Full access. Can delete the organization, manage billing, and transfer ownership. |
| **Admin** | Can manage projects, scenarios, team members (except owners), and settings. |
| **Member** | Can create and run scenarios, view results, and manage their own API tokens. |
| **Viewer** | Read-only access to projects, scenarios, and results. Cannot create or modify anything. |

Manage team members from the organization settings page in the dashboard or via the REST API.

### API Tokens

API tokens provide programmatic access for CI/CD pipelines and automation scripts. Each token is scoped to specific permissions and associated with an organization.

Create a token from the dashboard (Settings -> API Tokens -> Create Token) or via the API:

```bash
curl -X POST https://api.loadtest.example.com/api/v1/auth/tokens \
  -H "Authorization: Bearer <your-jwt>" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "CI Pipeline",
    "scopes": ["run:create", "run:read", "scenario:read"],
    "expiresIn": "90d"
  }'
```

The raw token is returned only once at creation time. Store it securely (for example, as a CI/CD secret). The platform stores only a SHA-256 hash of the token.

Tokens have the prefix `lt_` for easy identification. Available scopes include:

| Scope | Description |
| --- | --- |
| `run:create` | Create and start test runs |
| `run:read` | View test runs and their results |
| `scenario:read` | View scenarios |
| `scenario:write` | Create and modify scenarios |
| `project:read` | View projects |
| `project:write` | Create and modify projects |
| `analysis:create` | Request AI analysis |

---

## Scheduling

LTP supports cron-based scheduling for recurring test execution. Scheduled tests run automatically without manual intervention, making them ideal for nightly regression checks, weekly capacity tests, or continuous monitoring.

### Creating a Schedule

From the dashboard, navigate to a project, select a scenario, and click "Schedule." Configure:

- **Name:** A descriptive label (for example, "Nightly checkout load test")
- **Cron expression:** Standard cron syntax (for example, `0 2 * * *` for 2:00 AM daily)
- **Timezone:** The timezone for the cron schedule (default: UTC)
- **Run configuration:** VU count, duration, execution mode, and parallelism

Via the API:

```bash
curl -X POST https://api.loadtest.example.com/api/v1/projects/<project-id>/schedules \
  -H "Authorization: Bearer lt_..." \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Nightly Load Test",
    "scenarioId": "<scenario-id>",
    "cronExpression": "0 2 * * *",
    "timezone": "America/New_York",
    "runConfig": {
      "durationSeconds": 600,
      "targetVus": 500,
      "executionMode": "kubernetes",
      "parallelism": 4
    }
  }'
```

### Common Cron Patterns

| Pattern | Meaning |
| --- | --- |
| `0 2 * * *` | Every day at 2:00 AM |
| `0 2 * * 1-5` | Weekdays at 2:00 AM |
| `0 */6 * * *` | Every 6 hours |
| `0 2 * * 0` | Every Sunday at 2:00 AM |
| `0 2 1 * *` | First day of every month at 2:00 AM |

### Managing Schedules

- **Enable/disable:** Toggle a schedule on or off without deleting it
- **Manual trigger:** Trigger an immediate run from a schedule's configuration
- **View history:** See all runs triggered by a specific schedule

---

## Environment Variables and Secrets

Scenarios often need configuration values that differ between environments (staging vs. production) or that should not be hardcoded (API keys, passwords).

### Using Environment Variables in Scenarios

Reference environment variables in YAML scenarios using the `$env` syntax:

```yaml
config:
  target: "{{ $env.TARGET_URL }}"

scenarios:
  - name: "Authenticated flow"
    flow:
      - post:
          url: "/auth/login"
          json:
            email: "{{ $env.TEST_USER_EMAIL }}"
            password: "{{ $env.TEST_USER_PASSWORD }}"
```

### Setting Environment Variables

**CLI (inline):**

```bash
lt run my-test.yaml -e TARGET_URL=https://staging.example.com -e TEST_USER_EMAIL=test@example.com
```

**CLI (environment):**

```bash
export TARGET_URL=https://staging.example.com
export TEST_USER_EMAIL=test@example.com
lt run my-test.yaml
```

**Project environments:** Configure named environments in the dashboard with preset variables. When running a test, select the environment and its variables are automatically applied.

### Secrets Management

For sensitive values like API keys and passwords:

- Never hardcode secrets in scenario files
- Use environment variables or project environment configuration
- In CI/CD pipelines, use your CI platform's secret management (for example, GitHub Actions secrets)
- API tokens used by the CLI are stored only as SHA-256 hashes on the server

---

## Data-Driven Testing

For realistic load tests, you often need to vary the data sent in each request -- different user accounts, product IDs, search terms, and so on.

### CSV Data Files

Load external CSV files to drive your test with varied data:

```yaml
config:
  target: "https://api.example.com"
  payload:
    - path: "./users.csv"
      fields:
        - "email"
        - "password"
        - "name"
      order: "random"        # random, sequence
      skipHeader: true

scenarios:
  - name: "Multi-user login"
    flow:
      - post:
          url: "/auth/login"
          json:
            email: "{{ email }}"
            password: "{{ password }}"
```

The CSV file:

```csv
email,password,name
alice@example.com,pass123,Alice
bob@example.com,pass456,Bob
charlie@example.com,pass789,Charlie
```

**Order options:**
- `random`: Each VU picks a random row on each iteration
- `sequence`: Rows are assigned sequentially across VUs, cycling when exhausted

### Dynamic Data Generation

Use built-in template expressions for dynamic data that does not need to be pre-defined:

```yaml
scenarios:
  - name: "Registration flow"
    flow:
      - post:
          url: "/auth/register"
          json:
            email: "user-{{ $uuid() }}@loadtest.example.com"
            password: "{{ $randomString(16) }}"
            displayName: "Test User {{ $randomInt(1, 99999) }}"
```

### Combining CSV Data with Dynamic Values

You can mix CSV-driven data with dynamic expressions for maximum realism:

```yaml
config:
  payload:
    - path: "./products.csv"
      fields: ["productId", "productName"]
      order: "random"

scenarios:
  - name: "Purchase flow"
    flow:
      - post:
          url: "/api/orders"
          json:
            productId: "{{ productId }}"
            quantity: "{{ $randomInt(1, 5) }}"
            shippingAddress: "{{ $randomInt(100, 999) }} Main Street"
            orderId: "{{ $uuid() }}"
```

---

## CI/CD Integration

LTP provides a GitHub Action for integrating load tests into your CI/CD pipeline. Every pull request can automatically trigger a load test against your staging environment, and the results are posted as a PR comment.

### GitHub Actions Setup

Add the following to your workflow file (`.github/workflows/load-test.yml`):

```yaml
name: Load Test
on:
  pull_request:
    branches: [main]

jobs:
  load-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run Load Test
        uses: loadtest-platform/action@v1
        with:
          api-url: ${{ secrets.LOADTEST_API_URL }}
          api-token: ${{ secrets.LOADTEST_API_TOKEN }}
          scenario-id: ${{ secrets.LOADTEST_SCENARIO_ID }}
          environment-id: ${{ secrets.LOADTEST_STAGING_ENV_ID }}
          vus: 100
          duration: 5m
          fail-on-regression: true
          comment-on-pr: true
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### What Happens

1. The action triggers a test run via the LTP API
2. It polls for completion (with a configurable timeout, default 30 minutes)
3. When the test completes, it fetches the results and AI analysis
4. It posts a comment on the PR with:
   - AI-generated summary
   - Key metrics (p95, error rate, RPS)
   - Regression status compared to the baseline
   - Pass/fail verdict
5. The action exits with code 0 (pass) or 1 (fail based on thresholds or regression)

### Action Parameters

| Parameter | Required | Default | Description |
| --- | --- | --- | --- |
| `api-url` | Yes | -- | LTP API server URL |
| `api-token` | Yes | -- | API token with `run:create` and `run:read` scopes |
| `scenario-id` | Yes | -- | Scenario UUID to execute |
| `environment-id` | No | -- | Environment UUID (uses default if omitted) |
| `vus` | No | 50 | Virtual user count |
| `duration` | No | 5m | Test duration |
| `fail-on-regression` | No | true | Fail the build on performance regression |
| `comment-on-pr` | No | true | Post results as a PR comment |
| `timeout` | No | 30m | Maximum wait time for test completion |

---

## Observability and Exports

### Prometheus Metrics

The LTP API server exposes a `/metrics` endpoint in Prometheus exposition format. Key metrics include:

- `loadtest_api_request_duration_seconds` -- API request latency
- `loadtest_active_test_runs` -- Currently running tests
- `loadtest_metric_buckets_ingested_total` -- Total metric buckets processed
- `loadtest_ai_tokens_used_total` -- AI API token consumption

### Export Formats

Export test run data for use in external tools:

```bash
# JSON export
curl -H "Authorization: Bearer lt_..." \
  "https://api.loadtest.example.com/api/v1/runs/<run-id>/export?format=json" \
  -o results.json

# CSV export
curl -H "Authorization: Bearer lt_..." \
  "https://api.loadtest.example.com/api/v1/runs/<run-id>/export?format=csv" \
  -o results.csv
```

### Push Connectors

LTP can push metrics in real time to external observability platforms:

- **Grafana Cloud:** Stream metrics to your Grafana Cloud instance for visualization alongside your existing dashboards
- **Datadog:** Push metrics and events to Datadog for correlation with application monitoring
- **Prometheus Remote Write:** Send metrics to any Prometheus-compatible backend

Configure push connectors in the project settings in the dashboard or via the API.

### W3C Trace Context

LTP injects W3C Trace Context headers (`traceparent`, `tracestate`) into every load test request. This allows you to correlate load test traffic with your application's distributed tracing system (Jaeger, Zipkin, Datadog APT, etc.). When you see a slow request in your traces, you can identify whether it was generated by a load test.

Trace sampling is configurable via the `TRACE_SAMPLE_RATE` environment variable (default: 1% of requests). Sampled traces are stored in the database and viewable in the dashboard.

### Data Retention

LTP automatically manages data retention:

| Data | Retention Period | Mechanism |
| --- | --- | --- |
| Detailed metric buckets | 90 days | Monthly partition pruning |
| Trace samples | 90 days | Monthly partition pruning |
| Test run summaries | 1 year | Scheduled cleanup job |
| Scenarios, projects, users | Indefinite | No automatic purge |

When detailed metrics are purged after 90 days, the test run's summary metrics (total requests, error rate, latency percentiles) are preserved for the full 1-year retention period.
