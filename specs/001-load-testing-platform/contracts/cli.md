# CLI Contract: load-test

**Binary**: `load-test`
**Package**: `@loadtest/cli`
**Install**: `npm install -g @loadtest/cli`

## Commands

### load-test run

Execute a load test script.

```text
load-test run <script> [options]

Arguments:
  script                  Path to test script (.js or .ts)

Options:
  -d, --duration <time>   Test duration (e.g., "10m", "300s")
  -u, --vus <count>       Number of virtual users (default: 1)
  --stage <spec>          Ramp stage, repeatable (e.g., "30s:100")
  --threshold <spec>      Threshold, repeatable (e.g., "http_req_duration{p(95)}<500")
  -e, --env <key=value>   Environment variable, repeatable
  -o, --out <format>      Output format: terminal (default), json, csv
  --no-thresholds         Disable threshold evaluation
  -q, --quiet             Suppress real-time output; print only summary
  --kubernetes <cluster>  Run distributed on Kubernetes cluster
  --lambda                Run distributed on AWS Lambda
  --parallelism <count>   Worker count for distributed execution (default: 1)
  --api-url <url>         Platform API URL for result storage
  --api-token <token>     API token for authentication
```

**Exit codes**:
- 0: Test passed (all thresholds met)
- 99: Test failed (threshold breach)
- 1: Execution error

### load-test scenario-gen

Generate a test scenario from various sources.

```text
load-test scenario-gen [options]

Options:
  --openapi <file>        Generate from OpenAPI 3.x spec (.yaml/.json)
  --har <file>            Generate from HAR file
  --prompt <text>         Generate from natural language description
  -o, --output <file>     Output file path (default: stdout)
  -l, --language <lang>   Script language: javascript (default), typescript, yaml
  --vus <count>           Target VU count for generated stages
  --duration <time>       Target duration for generated stages
  --think-time <seconds>  Think time between requests (default: 1)
  --focus <endpoints>     Comma-separated endpoint paths to focus on
  --no-thresholds         Do not generate threshold definitions
  --dry-run               Show parsed endpoints without generating script
```

**Exit codes**:
- 0: Generation succeeded
- 1: Error (invalid source, AI API unavailable)

### load-test analyze

Run AI analysis on test results.

```text
load-test analyze [options]

Options:
  --run <id>              Test run ID (requires --api-url and --api-token)
  --results <file>        Path to results JSON file (local analysis)
  -t, --type <type>       Analysis type: summary (default), regression, all
  --baseline <id>         Baseline run ID for regression comparison
  --architecture <file>   Path to architecture description YAML
  -o, --output <format>   Output format: terminal (default), json, markdown
  -v, --verbose           Include full finding details
```

**Exit codes**:
- 0: Analysis completed
- 1: Error

### load-test version

```text
load-test --version
```

Prints version and exits.

### load-test help

```text
load-test --help
load-test <command> --help
```

## Terminal Output Format

During `load-test run`, the terminal displays a live-updating summary:

```text
  scenarios: 1 (100 max VUs, 5000 iterations)

       execution: local
          script: checkout-test.js

  ✓ status is 200       98.5%  ✓ 4925  ✗ 75

  █ http_req_duration     avg=85ms  p(50)=72ms  p(90)=145ms  p(95)=210ms  p(99)=480ms
  █ http_req_failed       0.15%
  █ http_reqs             750/s
  █ vus                   100
  █ iterations            5000
```

## JSON Output Format

When `--out json` is specified, stdout receives:

```json
{
  "status": "passed",
  "summary": {
    "totalRequests": 45000,
    "totalErrors": 123,
    "errorRate": 0.00273,
    "rps": 750.0,
    "latency": {
      "avgMs": 85.2,
      "p50Ms": 72.0,
      "p90Ms": 145.0,
      "p95Ms": 210.0,
      "p99Ms": 480.0,
      "maxMs": 2340.0
    },
    "durationActualSeconds": 60,
    "peakVus": 100
  },
  "thresholds": [
    {
      "metric": "http_req_duration",
      "aggregation": "p95",
      "operator": "<",
      "value": 500,
      "actual": 210,
      "passed": true
    }
  ],
  "metricBuckets": [...]
}
```
