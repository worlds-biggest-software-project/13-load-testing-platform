# LoadTest Platform -- 5-Minute Quickstart

Get from zero to your first load test result in under five minutes. This guide
covers CLI installation, project initialization, AI-powered scenario generation,
test execution, and viewing results.

---

## Prerequisites

| Requirement | Minimum Version | Check Command |
|-------------|-----------------|---------------|
| Node.js     | 22.0.0          | `node --version` |
| npm _or_ pnpm | npm 10+ / pnpm 10+ | `npm --version` / `pnpm --version` |

No database, Redis, or Docker is needed for local-only execution. The CLI runs
load tests entirely on your machine.

---

## Step 1: Install the CLI

Install globally with npm:

```bash
npm install -g @loadtest/cli
```

Or run without installing using npx:

```bash
npx @loadtest/cli --version
```

Verify the installation:

```bash
lt --version
```

Expected output:

```
@loadtest/cli 0.1.0
```

> **Tip:** If you use pnpm, you can install with `pnpm add -g @loadtest/cli`.
> The binary name is `lt` (short for "load test"). The longer alias
> `load-test` also works.

---

## Step 2: Initialize a Project

Create a new directory and run the interactive setup:

```bash
mkdir my-load-tests
cd my-load-tests
lt init
```

The wizard asks a few questions:

```
? Project name: my-load-tests
? Default target URL: https://api.example.com
? Default virtual users: 10
? Default duration: 30s
? Configure AI scenario generation? (Y/n): Y
? Anthropic API key (for AI features): sk-ant-...

Created loadtest.config.yaml
Created scenarios/
Created thresholds/
```

This creates a `loadtest.config.yaml` configuration file and directory
scaffolding. The Anthropic API key is only needed if you plan to use AI-powered
scenario generation or result analysis. You can skip it and add it later.

Your project structure now looks like:

```
my-load-tests/
  loadtest.config.yaml
  scenarios/
  thresholds/
```

---

## Step 3: Generate Your First Scenario

Point the CLI at an OpenAPI specification to generate a complete load test
scenario automatically:

```bash
lt scenarios generate \
  --source https://petstore.swagger.io/v2/swagger.json \
  --output scenarios/petstore.yaml
```

Expected output:

```
Parsing OpenAPI specification...
  Found 20 endpoints across 4 tags
  Detected 3 logical user journeys

Generating scenario with AI...
  Journey 1: Browse pets (GET /pet/findByStatus -> GET /pet/{petId})
  Journey 2: Place order (POST /store/order -> GET /store/order/{orderId})
  Journey 3: User management (POST /user -> GET /user/{username})

Wrote scenarios/petstore.yaml

Run it with:
  lt run scenarios/petstore.yaml --vus 10 --duration 30s
```

The generated YAML file contains realistic user journeys with appropriate think
times, request sequencing, data extraction (e.g., using a pet ID from one
response in the next request), and default threshold definitions.

> **Alternative sources:** You can also generate from a HAR file
> (`--source recording.har`) or a natural language description
> (`--prompt "simulate users browsing and purchasing products"`).

### Preview Without AI

If you want to see what the generator would produce without making AI API calls:

```bash
lt scenarios generate \
  --source https://petstore.swagger.io/v2/swagger.json \
  --dry-run
```

This parses the spec and displays the detected endpoints and potential journeys
without generating the full scenario.

---

## Step 4: Run Your First Load Test

Execute the generated scenario with 10 virtual users for 30 seconds:

```bash
lt run scenarios/petstore.yaml --vus 10 --duration 30s
```

Live metrics stream to the terminal during execution:

```
Running: scenarios/petstore.yaml
Target:  https://petstore.swagger.io/v2
VUs:     10 | Duration: 30s | Status: running

  Time     RPS    p50    p95    p99   Errors  Active VUs
  10s    45.2   120ms  340ms  520ms    0.0%        10
  20s    48.1   115ms  330ms  490ms    0.2%        10
  30s    47.5   118ms  335ms  505ms    0.1%        10

Completed in 30.2s

Summary:
  Total Requests:  1,423
  Requests/sec:    47.1
  p50 Latency:     118ms
  p95 Latency:     335ms
  p99 Latency:     505ms
  Error Rate:      0.1%

Thresholds:
  p95 < 500ms ........... PASSED (335ms)
  error_rate < 1% ....... PASSED (0.1%)

Result: PASSED
Run ID: run_abc123def456
```

### Key Options

| Flag | Description | Example |
|------|-------------|---------|
| `--vus` | Number of virtual users | `--vus 50` |
| `--duration` | Test duration | `--duration 2m` |
| `--ramp-up` | Ramp-up period | `--ramp-up 10s` |
| `--env` | Environment variables | `--env API_KEY=xxx` |
| `--tags` | Tag the run for filtering | `--tags release=v2.1` |
| `--json` | Output results as JSON | `--json` |

---

## Step 5: View Results

### Terminal Report

Generate a detailed report for a completed run:

```bash
lt report run_abc123def456
```

This prints a full breakdown including per-endpoint metrics, latency
distribution histograms, and threshold evaluation details.

### Web Dashboard

If you have the full platform running (API server + web dashboard), open
the result in your browser:

```bash
lt report run_abc123def456 --open
```

This opens `http://localhost:3000/runs/run_abc123def456` in your default
browser, where you can view interactive time-series charts, per-endpoint
breakdowns, and AI-generated analysis.

> **Note:** The web dashboard requires the API server and database.
> See the [Local Development Guide](local-development.md) for setup
> instructions.

### JSON Export

Export results for programmatic consumption:

```bash
lt report run_abc123def456 --format json > results.json
```

---

## Step 6: Write a Custom Scenario

You can also write scenarios by hand. Create `scenarios/custom.yaml`:

```yaml
name: My Custom Test
description: Basic API health check test

config:
  target: https://api.example.com
  stages:
    - duration: 10s
      target_vus: 5
    - duration: 20s
      target_vus: 20
    - duration: 10s
      target_vus: 0

thresholds:
  - metric: http_req_duration
    aggregation: p95
    condition: "< 500"
  - metric: http_req_failed
    aggregation: rate
    condition: "< 0.01"

scenarios:
  - name: browse
    weight: 70
    steps:
      - request:
          method: GET
          url: /api/products
      - think: 2s
      - request:
          method: GET
          url: /api/products/1

  - name: search
    weight: 30
    steps:
      - request:
          method: GET
          url: /api/search?q=widget
```

Run it:

```bash
lt run scenarios/custom.yaml
```

---

## What's Next

| Guide | When to Read |
|-------|-------------|
| [Local Development](local-development.md) | Set up the full platform (API, dashboard, database) for development |
| [Docker Deployment](docker-deployment.md) | Deploy with Docker Compose for team use |
| [Kubernetes Deployment](kubernetes-deployment.md) | Production deployment with Helm, auto-scaling, and the K8s operator |
| [CI/CD Integration](ci-cd-integration.md) | Run load tests automatically in GitHub Actions, GitLab CI, or Jenkins |
| [Cloud Providers](cloud-providers.md) | Deploy on AWS, Google Cloud, or Azure with managed databases and serverless workers |

---

## Quick Reference

```bash
# Install
npm install -g @loadtest/cli

# Initialize project
lt init

# Generate scenario from OpenAPI
lt scenarios generate --source spec.yaml --output scenario.yaml

# Generate scenario from HAR file
lt scenarios generate --source recording.har --output scenario.yaml

# Generate scenario from natural language
lt scenarios generate --prompt "simulate checkout flow" --output scenario.yaml

# Run a test
lt run scenario.yaml --vus 50 --duration 2m

# View results
lt report <run-id>

# Compare two runs
lt compare <run-id-1> <run-id-2>

# Analyze results with AI
lt analyze <run-id>

# List recent runs
lt runs list

# Get help
lt --help
lt run --help
```
