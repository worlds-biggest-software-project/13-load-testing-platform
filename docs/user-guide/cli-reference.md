# CLI Reference

Complete reference for the `lt` command-line interface, the primary tool for running load tests, generating scenarios, and analyzing results from your terminal.

---

## Table of Contents

1. [Installation](#installation)
2. [Commands](#commands)
   - [lt init](#lt-init)
   - [lt run](#lt-run)
   - [lt scenarios generate](#lt-scenarios-generate)
   - [lt scenarios list](#lt-scenarios-list)
   - [lt scenarios validate](#lt-scenarios-validate)
   - [lt analyze](#lt-analyze)
   - [lt compare](#lt-compare)
   - [lt report](#lt-report)
   - [lt login](#lt-login)
   - [lt config](#lt-config)
3. [Environment Variables](#environment-variables)
4. [Exit Codes](#exit-codes)
5. [Error Messages](#error-messages)
6. [Shell Completion](#shell-completion)

---

## Installation

### npm (Global Install)

```bash
npm install -g @loadtest/cli
```

### pnpm (Global Install)

```bash
pnpm add -g @loadtest/cli
```

### npx (No Install)

Run any command without installing globally:

```bash
npx @loadtest/cli run my-test.yaml
npx @loadtest/cli scenarios generate --source ./openapi.yaml
```

### Verify Installation

```bash
lt --version
# Output: 0.1.0
```

### Updating

```bash
npm update -g @loadtest/cli
```

---

## Commands

### lt init

Initialize a new LoadTest Platform project in the current directory. Creates a `.loadtest/` configuration directory with project settings.

```
lt init [options]
```

**Interactive Setup:**

When run without options, `lt init` launches an interactive wizard that prompts you for:

1. **Project name:** Display name for the project
2. **Target URL:** Base URL of the API or service you want to test
3. **Default VUs:** Default number of virtual users for test runs
4. **Default duration:** Default test duration
5. **API URL:** (Optional) URL of the LTP API server for result storage
6. **API token:** (Optional) Token for authenticating with the API server

**Options:**

| Option | Description |
| --- | --- |
| `--name <name>` | Project name (skips prompt) |
| `--target <url>` | Target base URL (skips prompt) |
| `--api-url <url>` | LTP API server URL |
| `--api-token <token>` | API authentication token |
| `--yes`, `-y` | Accept all defaults without prompting |

**Generated Files:**

```
.loadtest/
  config.yaml       # Project configuration
  .gitignore         # Ignores tokens and local settings
```

**Example:**

```bash
lt init --name "Checkout API" --target https://api.example.com -y
```

---

### lt run

Execute a load test from a scenario file.

```
lt run <scenario> [options]
```

**Arguments:**

| Argument | Description |
| --- | --- |
| `scenario` | Path to the test scenario file (.yaml, .js, or .ts) |

**Options:**

| Option | Description | Default |
| --- | --- | --- |
| `-u, --vus <count>` | Number of virtual users | 1 |
| `-d, --duration <time>` | Test duration (e.g., "10m", "300s", "1h") | Scenario default |
| `--stage <spec>` | Ramp stage, repeatable (e.g., "30s:100") | -- |
| `--threshold <spec>` | Threshold, repeatable (e.g., "http_req_duration{p(95)}<500") | -- |
| `-e, --env <key=value>` | Environment variable, repeatable | -- |
| `-o, --out <format>` | Output format: terminal, json, csv | terminal |
| `--no-thresholds` | Disable threshold evaluation | false |
| `-q, --quiet` | Suppress real-time output; print only summary | false |
| `--distributed` | Run in distributed mode (Kubernetes) | false |
| `--kubernetes <cluster>` | Kubernetes cluster context for distributed execution | -- |
| `--lambda` | Run distributed on AWS Lambda | false |
| `--parallelism <count>` | Worker count for distributed execution | 1 |
| `--api-url <url>` | Platform API URL for result storage | Config file |
| `--api-token <token>` | API token for authentication | Config file |
| `--tag <key=value>` | Metadata tag, repeatable | -- |

**Stage Format:**

The `--stage` option defines ramp stages using the format `<duration>:<target-vus>`:

```bash
lt run test.yaml --stage 30s:100 --stage 5m:100 --stage 30s:0
```

This ramps to 100 VUs over 30 seconds, holds at 100 for 5 minutes, then ramps down to 0 over 30 seconds.

**Terminal Output:**

During execution, the terminal displays a live-updating summary:

```
  scenarios: 1 (100 max VUs, 5000 iterations)

       execution: local
          script: checkout-test.yaml

  ✓ status is 200       98.5%  ✓ 4925  ✗ 75

  █ http_req_duration     avg=85ms  p(50)=72ms  p(90)=145ms  p(95)=210ms  p(99)=480ms
  █ http_req_failed       0.15%
  █ http_reqs             750/s
  █ vus                   100
  █ iterations            5000
```

**JSON Output:**

When `--out json` is specified, the full result set is written to stdout as JSON:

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

**Examples:**

```bash
# Simple run with 50 VUs for 2 minutes
lt run checkout.yaml --vus 50 --duration 2m

# Run with custom ramp stages
lt run api-test.yaml --stage 1m:200 --stage 5m:200 --stage 1m:0

# Run with environment variables and JSON output
lt run test.yaml --vus 100 --duration 5m -e API_KEY=abc123 --out json > results.json

# Distributed run on Kubernetes
lt run load-test.yaml --vus 5000 --distributed --parallelism 10

# Quiet mode for CI/CD (only shows summary)
lt run test.yaml --vus 50 --duration 5m --quiet --out json
```

**Graceful Shutdown:**

Pressing Ctrl+C during a test triggers a graceful shutdown. The engine stops creating new iterations, waits for active iterations to complete (up to 10 seconds), and then prints the partial results summary.

---

### lt scenarios generate

Generate a test scenario from various sources using AI.

```
lt scenarios generate [options]
```

**Options:**

| Option | Description | Default |
| --- | --- | --- |
| `--source <path-or-text>` | Input source: path to OpenAPI spec (.yaml/.json), HAR file (.har), cURL command, or natural language description | Required |
| `--openapi <file>` | Explicit OpenAPI spec path (alternative to --source) | -- |
| `--har <file>` | Explicit HAR file path (alternative to --source) | -- |
| `--prompt <text>` | Explicit natural language prompt (alternative to --source) | -- |
| `-o, --output <file>` | Output file path | stdout |
| `-l, --language <lang>` | Output language: yaml, javascript, typescript | javascript |
| `--model <name>` | AI model to use | Default model |
| `--vus <count>` | Target VU count for generated load profile | -- |
| `--duration <time>` | Target duration for generated load profile | -- |
| `--think-time <seconds>` | Think time between requests | 1 |
| `--focus <endpoints>` | Comma-separated endpoint paths to focus on | All endpoints |
| `--include-auth` | Include authentication steps | Auto-detected |
| `--no-thresholds` | Omit threshold definitions | false |
| `--dry-run` | Show parsed endpoints without calling AI | false |

**Requires:** `ANTHROPIC_API_KEY` environment variable (unless using `--dry-run`).

**Source Auto-Detection:**

When using `--source`, the CLI automatically detects the input type:

- Files ending in `.yaml`, `.yml`, or `.json` are treated as OpenAPI specifications
- Files ending in `.har` are treated as HAR files
- Strings starting with `curl` are treated as cURL commands
- Everything else is treated as a natural language prompt

**Token Usage:**

After generation, token usage is printed to stderr:

```
Tokens used: 1,250 prompt + 850 completion = 2,100 total
```

**Examples:**

```bash
# Generate from OpenAPI spec
lt scenarios generate --source ./openapi.yaml -o api-test.yaml

# Generate from HAR file with custom think time
lt scenarios generate --source ./recording.har --think-time 3 -o replay-test.yaml

# Generate from natural language
lt scenarios generate --source "100 users browsing products and checking out" -o ecommerce.yaml

# Dry run to preview detected endpoints
lt scenarios generate --source ./openapi.yaml --dry-run

# Focus on specific endpoints
lt scenarios generate --source ./openapi.yaml --focus "/api/checkout,/api/cart" -o checkout-test.yaml

# Generate TypeScript instead of YAML
lt scenarios generate --source ./openapi.yaml --language typescript -o test.ts
```

---

### lt scenarios list

List all scenarios in the current project or on the API server.

```
lt scenarios list [options]
```

**Options:**

| Option | Description | Default |
| --- | --- | --- |
| `--project <id>` | Project ID to list scenarios for | Current project |
| `--api-url <url>` | LTP API server URL | Config file |
| `--api-token <token>` | API authentication token | Config file |
| `--format <format>` | Output format: table, json | table |

**Output (table format):**

```
  ID                                    Name                  Language    Version  Last Run
  ──────────────────────────────────────────────────────────────────────────────────────────
  a1b2c3d4-...                          Checkout Flow         yaml        3        2 hours ago
  e5f6a7b8-...                          Product Browse        javascript  1        1 day ago
  c9d0e1f2-...                          Full User Journey     typescript  7        3 days ago
```

---

### lt scenarios validate

Validate a scenario file without executing it.

```
lt scenarios validate <file> [options]
```

**Arguments:**

| Argument | Description |
| --- | --- |
| `file` | Path to the scenario file to validate |

**Options:**

| Option | Description | Default |
| --- | --- | --- |
| `--strict` | Enable strict validation (warns become errors) | false |

**Validation Checks:**

1. **Syntax:** Is the YAML/JS/TS file syntactically valid?
2. **Schema:** Does the scenario structure match the expected format?
3. **Thresholds:** Are threshold expressions valid and referencing known metrics?
4. **Stages:** Are ramp stages logically consistent (no negative durations, etc.)?
5. **Template expressions:** Are all `{{ }}` expressions valid?
6. **Data files:** Do referenced CSV files exist and have the expected columns?

**Output:**

```
✓ Syntax valid
✓ Schema valid
✓ Thresholds valid (3 rules)
✓ Stages valid (3 stages, total duration: 6m30s)
⚠ Template expression '{{ $env.API_KEY }}' references environment variable API_KEY (ensure it is set at runtime)
✓ Data file users.csv found (250 rows, 3 columns)

Result: VALID (1 warning)
```

---

### lt analyze

Run AI analysis on test results.

```
lt analyze <run-id> [options]
lt analyze --results <file> [options]
```

**Arguments:**

| Argument | Description |
| --- | --- |
| `run-id` | Test run ID (when using API server) |

**Options:**

| Option | Description | Default |
| --- | --- | --- |
| `--run <id>` | Test run ID (alternative to positional argument) | -- |
| `--results <file>` | Path to local results JSON file | -- |
| `-t, --type <type>` | Analysis type: summary, regression, all | summary |
| `--baseline <id>` | Baseline run ID for regression comparison | Auto-selected |
| `--architecture <file>` | Architecture description YAML for context-aware analysis | -- |
| `-o, --output <format>` | Output format: terminal, json, markdown | terminal |
| `-v, --verbose` | Include full finding details | false |
| `--api-url <url>` | LTP API server URL | Config file |
| `--api-token <token>` | API authentication token | Config file |

**Requires:** `ANTHROPIC_API_KEY` environment variable.

**Terminal Output:**

```
[!] Checkout endpoint bottleneck at 200+ VUs
[?] Elevated error rate on /api/inventory (0.8%)
[-] Product listing latency within normal range

Capacity: ~350 VUs (87% confidence)
Tokens: 2,100
```

Severity indicators: `[!]` critical, `[?]` warning, `[-]` informational.

**JSON Output:**

When `--output json` is specified, outputs the full analysis object including all findings, confidence scores, recommendations, capacity estimates, and token usage.

**Markdown Output:**

When `--output markdown` is specified, outputs a formatted markdown report suitable for inclusion in pull request comments or documentation.

**Examples:**

```bash
# Analyze a remote test run
lt analyze abc123-def456

# Analyze local results file
lt analyze --results ./results.json --verbose

# Get regression-focused analysis
lt analyze abc123 --type regression --baseline def456

# Output as JSON for programmatic use
lt analyze abc123 --output json > analysis.json

# Output as markdown for PR comments
lt analyze abc123 --output markdown --type all
```

---

### lt compare

Compare two test runs and highlight regressions.

```
lt compare <run1> <run2> [options]
```

**Arguments:**

| Argument | Description |
| --- | --- |
| `run1` | Current test run ID |
| `run2` | Baseline test run ID |

**Options:**

| Option | Description | Default |
| --- | --- | --- |
| `-o, --output <format>` | Output format: terminal, json | terminal |
| `--threshold <pct>` | Minimum percentage change to flag as regression | 10 |
| `--api-url <url>` | LTP API server URL | Config file |
| `--api-token <token>` | API authentication token | Config file |

**Terminal Output:**

```
  Comparison: abc123 vs def456 (baseline)

  Overall:
    Avg latency:    85ms → 102ms   (+20.0%)  REGRESSION
    p95 latency:    180ms → 240ms  (+33.3%)  REGRESSION
    Error rate:     0.1% → 0.3%    (+200%)   REGRESSION
    Throughput:     750 → 720 RPS  (-4.0%)   STABLE

  Endpoints:
    GET /api/products     p95: 120ms → 125ms  (+4.2%)   STABLE
    POST /api/cart        p95: 95ms → 94ms    (-1.1%)   STABLE
    POST /api/checkout    p95: 180ms → 310ms  (+72.2%)  REGRESSION
    GET /api/orders       p95: 85ms → 60ms    (-29.4%)  IMPROVEMENT

  Verdict: REGRESSION (1 endpoint regressed)
```

**Examples:**

```bash
# Compare two runs
lt compare abc123 def456

# Compare with a lower regression threshold
lt compare abc123 def456 --threshold 5

# Output as JSON
lt compare abc123 def456 --output json
```

---

### lt report

Generate a formatted report for a test run.

```
lt report <run-id> [options]
```

**Arguments:**

| Argument | Description |
| --- | --- |
| `run-id` | Test run ID |

**Options:**

| Option | Description | Default |
| --- | --- | --- |
| `-o, --output <file>` | Output file path | stdout |
| `--format <format>` | Report format: html, json, markdown | html |
| `--include-analysis` | Include AI analysis in the report | false |
| `--include-comparison` | Include baseline comparison in the report | false |
| `--api-url <url>` | LTP API server URL | Config file |
| `--api-token <token>` | API authentication token | Config file |

**Examples:**

```bash
# Generate HTML report
lt report abc123 -o report.html

# Generate JSON report with analysis
lt report abc123 --format json --include-analysis -o report.json

# Generate markdown report with everything
lt report abc123 --format markdown --include-analysis --include-comparison -o report.md
```

---

### lt login

Authenticate with the LTP API server and store credentials locally.

```
lt login [options]
```

**Options:**

| Option | Description | Default |
| --- | --- | --- |
| `--api-url <url>` | LTP API server URL | -- |
| `--token <token>` | API token (non-interactive) | -- |
| `--email <email>` | Email for interactive login | Prompted |
| `--password <pass>` | Password for interactive login | Prompted |

**Interactive Flow:**

```bash
lt login --api-url https://api.loadtest.example.com
# Email: user@example.com
# Password: ********
# ✓ Logged in as user@example.com (Acme Corp)
# Credentials saved to ~/.loadtest/credentials
```

**Token-Based (CI/CD):**

```bash
lt login --api-url https://api.loadtest.example.com --token lt_abc123def456
```

---

### lt config

View or modify CLI configuration.

```
lt config [key] [value]
```

**Usage:**

```bash
# View all configuration
lt config

# View a specific key
lt config api-url

# Set a value
lt config api-url https://api.loadtest.example.com

# Unset a value
lt config api-url --unset
```

**Configuration Keys:**

| Key | Description |
| --- | --- |
| `api-url` | Default LTP API server URL |
| `api-token` | Default API authentication token |
| `default-vus` | Default virtual user count |
| `default-duration` | Default test duration |
| `output-format` | Default output format (terminal, json, csv) |
| `log-level` | Log verbosity (debug, info, warn, error) |

Configuration is stored in `~/.loadtest/config.yaml` (global) and `.loadtest/config.yaml` (project-level). Project-level settings override global settings.

---

## Environment Variables

These environment variables configure CLI behavior. They override config file values.

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `ANTHROPIC_API_KEY` | Yes (for AI features) | -- | Anthropic API key for AI scenario generation and analysis |
| `LT_API_URL` | No | -- | LTP API server URL |
| `LT_API_TOKEN` | No | -- | API authentication token |
| `LT_DEFAULT_VUS` | No | 1 | Default virtual user count |
| `LT_DEFAULT_DURATION` | No | 30s | Default test duration |
| `LT_LOG_LEVEL` | No | info | Log level: debug, info, warn, error |
| `LT_NO_COLOR` | No | -- | Set to any value to disable colored output |
| `LT_OUTPUT_FORMAT` | No | terminal | Default output format |
| `DATABASE_URL` | Yes (API server) | -- | PostgreSQL connection string |
| `REDIS_URL` | Yes (API server) | -- | Redis connection string |
| `JWT_SECRET` | Yes (API server) | -- | JWT signing secret |
| `PORT` | No | 3001 | API server port |
| `WEB_PORT` | No | 3000 | Dashboard port |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | No | -- | OpenTelemetry collector endpoint |
| `TRACE_SAMPLE_RATE` | No | 0.01 | Trace sampling rate (0.0 to 1.0) |

---

## Exit Codes

| Code | Meaning |
| --- | --- |
| `0` | Success. Test passed (all thresholds met), command completed successfully. |
| `1` | Execution error. Invalid arguments, file not found, network failure, AI API unavailable. |
| `99` | Test failed. One or more thresholds were breached. |

In CI/CD pipelines, check for exit code 99 specifically to distinguish between "the test ran but performance was bad" (exit 99) and "the test could not run at all" (exit 1).

---

## Error Messages

Common error messages and their solutions:

| Error | Cause | Solution |
| --- | --- | --- |
| `Error: ANTHROPIC_API_KEY environment variable is required` | AI feature called without API key | Set `ANTHROPIC_API_KEY` in your environment |
| `Error: At least one of --openapi, --har, or --prompt is required` | `scenarios generate` called without a source | Provide a `--source`, `--openapi`, `--har`, or `--prompt` option |
| `Error: File not found: ./openapi.yaml` | Source file does not exist | Check the file path |
| `Error: Invalid YAML syntax at line 15` | Scenario file has a YAML parsing error | Fix the syntax error at the indicated line |
| `Error: Threshold expression invalid: p95 > abc` | Threshold value is not a number | Use numeric values in threshold expressions |
| `Error: Remote run analysis requires --api-url and --api-token` | Analyzing a remote run without API configuration | Set API URL and token via `lt login` or command options |
| `Error: Connection refused: https://api.example.com` | Target service is not reachable | Verify the target URL and that the service is running |
| `Error: API rate limit exceeded` | Too many API requests | Wait for the `Retry-After` period and try again |
| `Error: Invalid API token` | Token is expired, revoked, or malformed | Generate a new token from the dashboard |

---

## Shell Completion

Enable tab completion for the `lt` command in your shell.

### Bash

```bash
# Add to ~/.bashrc
eval "$(lt completion bash)"
```

### Zsh

```bash
# Add to ~/.zshrc
eval "$(lt completion zsh)"
```

### Fish

```bash
# Add to ~/.config/fish/config.fish
lt completion fish | source
```

After adding the completion line, restart your shell or source the configuration file. Tab completion will work for commands, subcommands, and options:

```bash
lt sc<TAB>        # Completes to "lt scenarios"
lt scenarios g<TAB>  # Completes to "lt scenarios generate"
lt run --<TAB>    # Shows available options
```
