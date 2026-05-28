# Frequently Asked Questions

Answers to the most common questions about the LoadTest Platform. Questions are organized by category for easy navigation.

---

## Table of Contents

1. [General](#general)
2. [Getting Started](#getting-started)
3. [AI Features](#ai-features)
4. [Execution and Performance](#execution-and-performance)
5. [Results and Analysis](#results-and-analysis)
6. [CI/CD Integration](#cicd-integration)
7. [Pricing and Costs](#pricing-and-costs)
8. [Troubleshooting](#troubleshooting)

---

## General

### What is LoadTest Platform?

LoadTest Platform (LTP) is an AI-powered load testing tool that helps you understand how your applications perform under heavy traffic. It combines a CLI for running tests, a web dashboard for viewing results, and AI capabilities that can both generate test scenarios from your API documentation and analyze results in plain language. See the [Getting Started guide](getting-started.md) for a full introduction.

### How is LTP different from k6, Artillery, or Locust?

LTP's primary differentiators are:

- **AI scenario generation:** Point at your OpenAPI spec, HAR file, or describe your test in English, and LTP generates a complete, runnable test scenario. Other tools require you to write every test script by hand.
- **AI result analysis:** Instead of raw metrics, LTP provides plain-language explanations of what happened, identifies bottlenecks, and recommends specific fixes.
- **Integrated cost tracking:** See the infrastructure cost of every test run, broken down by compute, data transfer, and AI usage.
- **Statistical regression detection:** Uses Welch's t-test to determine whether performance changes are statistically significant, reducing false alarms.
- **All-in-one platform:** CLI, dashboard, distributed execution, scheduling, and CI/CD integration in a single product.

### What protocols does LTP support?

HTTP/1.1 and HTTP/2 are fully supported with detailed timing instrumentation (DNS, TCP, TLS, TTFB, download). WebSocket and gRPC support are planned for a future release.

### What languages can I write test scenarios in?

Scenarios can be written in YAML (recommended for most users), JavaScript, or TypeScript. AI generation defaults to JavaScript but supports all three via the `--language` option. See the [Scenario Authoring section](complete-guide.md#scenario-authoring) in the Complete Guide for format details.

### Is LTP open source?

The CLI and engine packages are open source. The web dashboard and API server are available under a commercial license with a free tier.

---

## Getting Started

### What are the system requirements?

- **Node.js 22+** (LTS) for the CLI and all TypeScript packages
- **pnpm 9+** (recommended) or npm for package management
- **Docker and Docker Compose** for running PostgreSQL, Redis, and Jaeger in development
- **Go 1.22+** only if you need to develop or build the Kubernetes operator
- **Kubernetes 1.28+** only for distributed test execution

For local test execution only, you just need Node.js and the CLI package -- no database or server infrastructure required.

### How do I install the CLI?

```bash
npm install -g @loadtest/cli
```

Or use pnpm, or run via npx without installing. See the [CLI Reference](cli-reference.md#installation) for all options.

### Can I run LTP without a server or database?

Yes. The CLI can execute tests locally and output results to the terminal or a JSON file without any server infrastructure. You only need the API server, database, and dashboard when you want persistent storage, the web UI, team collaboration, scheduling, or distributed execution.

### How do I set up the API server and dashboard for my team?

See the [Complete Guide](complete-guide.md) for full setup instructions. In brief: start PostgreSQL and Redis (via Docker Compose), run database migrations, set environment variables, and start the API and web servers:

```bash
docker compose -f docker/docker-compose.yml up -d
pnpm --filter @loadtest/db db:migrate
pnpm --filter @loadtest/api dev     # API on port 3001
pnpm --filter @loadtest/web dev     # Dashboard on port 3000
```

### How long does my first test take to set up?

If you already have an OpenAPI spec for your API, you can go from zero to your first test result in under 5 minutes: install the CLI, generate a scenario from your spec, and run it. See the [5-minute quickstart](getting-started.md#five-minute-quickstart).

---

## AI Features

### What AI model does LTP use?

LTP uses Anthropic's Claude API for scenario generation and result analysis. The specific model is configurable. Token usage is tracked and displayed after every AI operation for cost transparency.

### Do I need an Anthropic API key?

Yes, for AI features (scenario generation and result analysis). Set the `ANTHROPIC_API_KEY` environment variable. You can get a key from the [Anthropic Console](https://console.anthropic.com/).

AI features are optional -- all core load testing functionality (writing and running scenarios, viewing results, thresholds, distributed execution) works without an API key.

### What happens if the AI API is unavailable?

All AI features degrade gracefully. If the Anthropic API is unreachable, you will receive a clear error message explaining that AI features require an API connection. The core load testing engine, CLI, dashboard, and all non-AI features continue to function normally.

### How accurate are AI-generated scenarios?

AI-generated scenarios from OpenAPI specs produce runnable scripts that execute without errors at least 90% of the time. The quality depends on the completeness of your API documentation -- specs with detailed schemas, examples, and descriptions produce the best results. You should always review and customize generated scenarios before using them for production testing. See [Customizing Generated Scenarios](complete-guide.md#customizing-generated-scenarios).

### Can the AI generate tests from a live API (without documentation)?

Not directly, but you can record your browser's interaction with the API as a HAR file and use that as input. See [HAR Files](complete-guide.md#har-files-http-archive) in the Complete Guide for instructions on exporting HAR files from your browser.

### How much does AI generation cost in tokens?

Token usage varies by source complexity. A typical OpenAPI spec with 20-30 endpoints uses approximately 1,500-3,000 tokens per generation. Result analysis typically uses 1,000-2,500 tokens. Exact usage is displayed after every AI operation. Use `--dry-run` with scenario generation to preview what will be generated without spending tokens.

### Can I use the AI analysis for compliance or SLA reporting?

The AI analysis is designed to provide actionable insights for engineering teams. While findings include confidence scores, the analysis should be reviewed by a human before being used for formal compliance or SLA reporting. The raw metrics data (exact percentile values, error rates, throughput numbers) is precise and suitable for formal reporting.

---

## Execution and Performance

### How many virtual users can a single machine handle?

A single machine can typically support 1,000-2,000 concurrent virtual users, depending on the scenario complexity, the protocol, request/response sizes, and the machine's resources (CPU, memory, network). Simple HTTP GET scenarios can handle more VUs; complex scenarios with large payloads handle fewer.

### How do I run tests with more than 2,000 VUs?

Use distributed execution. LTP supports distributing load across multiple Kubernetes worker pods or AWS Lambda functions. For example, 10 Kubernetes workers can collectively support 10,000+ virtual users:

```bash
lt run test.yaml --vus 10000 --distributed --parallelism 10
```

See [Execution Modes](complete-guide.md#execution-modes) in the Complete Guide.

### What happens if my target service goes down during a test?

The engine detects connection failures, records them as errors, and continues the test. If the error rate exceeds a configurable abort threshold, the test stops early. In all cases, the partial results collected before the failure are preserved and reportable.

### Can I test internal services that are not publicly accessible?

Yes. For local execution, the CLI runs on your machine and can reach anything your machine can reach, including localhost and internal network services. For distributed execution, ensure your Kubernetes workers or Lambda functions have network access to the target service (same VPC, service mesh, etc.).

### What is the difference between "ramp-up" and "constant" load?

A **constant** load maintains a fixed number of VUs for the entire test. A **ramp-up** gradually increases VUs from a starting level to a target level over a specified duration. Ramp-up is useful for observing how performance changes as load increases. See [Load Profiles](complete-guide.md#load-profiles) for all available patterns.

### How do I test WebSocket or gRPC endpoints?

WebSocket and gRPC protocol support is planned for a future release. Currently, LTP fully supports HTTP/1.1 and HTTP/2. If you need to test WebSocket or gRPC endpoints now, you can use the JavaScript scenario format to write custom protocol handling logic using standard Node.js libraries.

---

## Results and Analysis

### What metrics does LTP collect?

For each HTTP request, LTP collects: total duration, DNS resolution time, TCP connection time, TLS handshake time, time to first byte (TTFB), content download time, HTTP status code, and response size. These are aggregated into 10-second time buckets with percentiles (p50, p90, p95, p99), averages, min/max, request counts, and error counts per endpoint. See [Metrics and Analysis](complete-guide.md#metrics-and-analysis).

### What does "p95" mean?

p95 (95th percentile) means that 95% of all requests completed faster than this value. It is the standard metric for service-level objectives because it captures the experience of the vast majority of users while ignoring extreme outliers. If your p95 is 200ms, then 95 out of every 100 users got a response in 200ms or less. See the [Glossary](getting-started.md#glossary-of-terms).

### How does regression detection work?

LTP compares the current test run against a baseline (by default, the most recent passing run for the same scenario) using Welch's t-test for statistical significance. A regression is flagged only when the difference is both statistically significant (p-value < 0.05) AND exceeds a minimum magnitude threshold (default 10%). This dual-criteria approach keeps the false positive rate below 5%. See [Regression Detection](complete-guide.md#regression-detection).

### How long are test results retained?

Detailed metric buckets and trace samples are retained for 90 days. Test run summaries (total requests, error rate, latency percentiles) are retained for 1 year. Scenarios, projects, and user accounts are retained indefinitely. See [Data Retention](complete-guide.md#data-retention).

### Can I export results to other tools?

Yes. LTP supports:

- **JSON and CSV export** via the API (`GET /runs/:runId/export?format=json`)
- **Prometheus remote write** for pushing metrics to any Prometheus-compatible backend
- **Grafana Cloud connector** for streaming to Grafana
- **Datadog connector** for pushing to Datadog

See [Observability and Exports](complete-guide.md#observability-and-exports).

---

## CI/CD Integration

### How do I add load testing to my GitHub Actions pipeline?

Add the LTP GitHub Action to your workflow file. It triggers a test run, waits for completion, and posts results as a PR comment. See [CI/CD Integration](complete-guide.md#cicd-integration) for the full configuration example.

### Can I fail a build based on performance regression?

Yes. Set `fail-on-regression: true` in the GitHub Action configuration. The action will exit with code 1 if a statistically significant regression is detected, failing the build. You can also fail on threshold breaches -- the test exits with code 99 if any threshold is breached.

### How much overhead does the CI integration add?

The CI/CD integration adds no more than 2 minutes of overhead beyond the actual test execution time. This includes time for the action to trigger the test, wait for results, fetch analysis, and post the PR comment.

### Can I use LTP with GitLab CI, Jenkins, or other CI systems?

Yes. While the purpose-built GitHub Action provides the most seamless experience, you can integrate with any CI system by calling the LTP CLI directly:

```bash
lt login --api-url $LOADTEST_API_URL --token $LOADTEST_API_TOKEN
lt run test.yaml --vus 100 --duration 5m --quiet --out json > results.json
```

Check the exit code (0 for pass, 99 for threshold breach, 1 for error) to determine the build outcome.

### How do I prevent two CI jobs from interfering with each other?

Each test run is completely independent with its own unique ID, metrics, and status. Even if two CI pipelines trigger the same scenario simultaneously, there is no shared state or metric cross-contamination.

---

## Pricing and Costs

### Is LTP free to use?

Local test execution via the CLI is free and open source. AI features consume Anthropic API tokens at standard Anthropic pricing. Distributed execution incurs your standard Kubernetes or AWS Lambda infrastructure costs. The web dashboard and API server are available under a commercial license with a free tier.

### How does LTP track costs?

After each test run, LTP calculates the infrastructure cost by category: compute (pod or Lambda execution time), data transfer (network egress), and AI (token usage for generation and analysis). Cost calculations are accurate to within 5% of actual cloud provider billing. See [Cost Tracking](dashboard-guide.md#cost-tracking).

### Can I set budget limits?

Yes. Configure budget alerts at the project or organization level in the dashboard settings. You can set monthly spending limits and receive notifications when approaching or exceeding them.

---

## Troubleshooting

### My test keeps showing 0 requests. What is wrong?

This typically means the target service is unreachable. Common causes:

- The target URL is incorrect or the service is not running
- DNS resolution is failing (check if you can `curl` the URL from the same machine)
- A firewall or network policy is blocking the connection
- For distributed execution, the worker pods may not have network access to the target

LTP will report the run as "completed" with zero-request metrics and surface the underlying connection error in the summary. Check the error details for the specific failure reason.

### Why is my error rate high even though the target service seems healthy?

Common causes of elevated error rates during load tests:

- **Rate limiting:** Your target service or its CDN/WAF may be rate-limiting load test traffic. Check for 429 status codes.
- **Connection limits:** The target may have a maximum connection limit that your test is exceeding.
- **Timeout configuration:** Your scenario's request timeout may be too short for the load level. Try increasing the timeout.
- **Authentication expiry:** If your test runs longer than your auth token's lifetime, later requests may fail with 401 errors. Refresh tokens during the test.

### The CLI hangs after starting a distributed test. What do I do?

If using Kubernetes distributed execution and the CLI appears to hang:

1. Check pod status: `kubectl get pods -l loadtest.io/run-id=<run-id>`
2. Check pod logs: `kubectl logs <pod-name>`
3. Verify the operator is running: `kubectl get pods -n loadtest-system`
4. Ensure your Kubernetes cluster has sufficient resources to schedule the requested number of worker pods

### AI analysis says "insufficient data" for my test run. Why?

The AI needs a minimum amount of metric data to produce meaningful analysis. This typically means your test was too short (under 30 seconds) or produced too few requests (under 100). Run a longer test with more virtual users for better analysis.

### How do I reset my password?

From the login screen, click "Forgot Password" and enter your email address. You will receive a password reset link via email. If you are already logged in, go to Account Settings to change your password.

### I cannot access the dashboard. It shows "Unable to connect."

Verify that:

- The API server is running and accessible (check `http://localhost:3001/healthz`)
- The web server is running (check `http://localhost:3000`)
- PostgreSQL and Redis are running (the API server's `/readyz` endpoint returns 503 if they are not)
- Your browser is pointing to the correct URL and port

### My scenario validation passes but the test fails immediately.

Validation checks the scenario structure but does not test connectivity to the target service. Ensure:

- The target URL in your scenario configuration is correct and reachable
- Required environment variables (`{{ $env.VAR }}`) are set
- Referenced data files (CSV) exist at the expected paths relative to the scenario file

### How do I report a bug or request a feature?

File an issue on the project's GitHub repository with:

- The LTP version (`lt --version`)
- The command you ran
- The error message or unexpected behavior
- Your operating system and Node.js version

For security vulnerabilities, email the security contact address listed in the repository rather than filing a public issue.
