# Getting Started with LoadTest Platform

Welcome to the LoadTest Platform (LTP) -- an AI-powered load testing tool that helps you understand how your applications perform under pressure. This guide is written for anyone, regardless of technical background, who wants to understand what load testing is, why it matters, and how to get started with LTP in about five minutes.

---

## What Is Load Testing?

Imagine you are an engineer responsible for a new bridge. Before you open it to the public, you need to know: how many cars can cross at the same time before the bridge starts to sag? Can it handle rush-hour traffic? What happens during a storm when everyone is trying to cross at once?

Load testing does the same thing for software. Instead of cars on a bridge, you are simulating users on a website or API. You send a controlled flood of simulated traffic to your application and measure how it responds. Does it stay fast? Do errors start appearing? At what point does it buckle under the weight?

The answers to these questions tell your team whether your system is ready for real users -- or whether it needs reinforcement before launch day.

### Why Does This Matter?

Performance problems are invisible until they are not. Your application might work perfectly for 10 users, but when 10,000 show up on launch day (or during a flash sale, or after a viral social media post), slow pages and error screens can cost real money and real trust. Load testing finds these problems before your users do.

---

## What Makes LTP Different?

Most load testing tools require you to write detailed test scripts by hand -- a process that can take hours of specialized work. LTP takes a fundamentally different approach:

**AI writes your tests.** Point LTP at your API documentation (an OpenAPI spec, a Swagger file, or even a recording of real browser traffic) and the platform uses AI to automatically generate realistic test scenarios. No scripting required.

**AI explains your results.** After your test runs, LTP does not just hand you a spreadsheet of numbers. It analyzes the results using AI and gives you a plain-language summary: "Your checkout endpoint slows down significantly when more than 200 users are active simultaneously. Consider increasing your database connection pool." Actionable advice, not raw data.

**Everything in one place.** From generating tests to running them at scale across dozens of machines to viewing real-time dashboards and tracking costs -- LTP is a single, integrated platform rather than a patchwork of separate tools.

---

## Five-Minute Quickstart

This section walks you through installing LTP, generating your first test, running it, and viewing the results. The entire process takes about five minutes.

### Step 1: Install the CLI

The LTP command-line tool is installed through npm (the Node.js package manager). If you have Node.js 22 or later installed, open a terminal and run:

```bash
npm install -g @loadtest/cli
```

You can also use pnpm if you prefer:

```bash
pnpm add -g @loadtest/cli
```

Or run it without installing globally using npx:

```bash
npx @loadtest/cli --version
```

After installation, verify it works:

```bash
lt --version
```

You should see something like `0.1.0`.

### Step 2: Initialize a Project

Navigate to your project directory and run:

```bash
lt init
```

This starts an interactive setup wizard that asks a few questions: your project name, the base URL of the API you want to test, and your preferred defaults. It creates a `.loadtest/` configuration directory with your settings.

### Step 3: Generate a Test Scenario with AI

If you have an OpenAPI specification for your API (most modern APIs have one), you can generate a complete test scenario automatically:

```bash
lt scenarios generate --source ./openapi.yaml --output my-first-test.yaml
```

The AI reads your API specification, identifies realistic user journeys (for example: log in, browse products, add to cart, check out), and produces a ready-to-run test file with appropriate think times, assertions, and load stages.

If you do not have an OpenAPI spec, you can also generate from a HAR file (a recording of real browser traffic) or even from a plain-English description:

```bash
lt scenarios generate --source ./traffic-recording.har --output my-first-test.yaml

lt scenarios generate --source "simulate 100 users browsing a product catalog and purchasing items" --output my-first-test.yaml
```

You need an `ANTHROPIC_API_KEY` environment variable set for AI generation. If you do not have one, you can write scenarios by hand in YAML format (see the [Complete Guide](complete-guide.md) for details).

### Step 4: Run Your Test

Execute the generated scenario:

```bash
lt run my-first-test.yaml --vus 50 --duration 2m
```

This tells LTP to simulate 50 virtual users (VUs) for 2 minutes. You will see real-time output in your terminal showing metrics as they are collected: requests per second, latency percentiles, error rates, and the number of active virtual users.

The terminal output looks something like this:

```
  scenarios: 1 (50 max VUs, 2m duration)

       execution: local
          script: my-first-test.yaml

  http_req_duration     avg=85ms  p(50)=72ms  p(90)=145ms  p(95)=210ms  p(99)=480ms
  http_req_failed       0.15%
  http_reqs             750/s
  vus                   50
  iterations            4500
```

When the test finishes, you get a summary with pass/fail verdicts based on any thresholds defined in your scenario.

### Step 5: View and Understand Your Results

If you are running the LTP web dashboard (see the [Dashboard Guide](dashboard-guide.md)), your results are automatically stored and visualized. Open your browser to the dashboard URL and navigate to your project to see:

- **Time-series charts** showing how latency and throughput changed over the duration of the test
- **An endpoint table** breaking down performance per API endpoint
- **AI-generated analysis** explaining what happened in plain language

From the CLI, you can also get an AI-powered analysis of your results:

```bash
lt analyze <run-id>
```

This returns a plain-language summary of the test results, including any anomalies, bottlenecks, or concerns the AI identified.

---

## Understanding Your First Results

When you look at your test results, you will see several metrics. Here is what they mean and why they matter.

### Throughput (Requests per Second / RPS)

This is how many requests your application handled each second. Think of it as "how many customers got served per minute." Higher is generally better, and you want this number to stay stable even as you add more virtual users. If throughput drops as load increases, your application is hitting a ceiling.

### Latency (Response Time)

This is how long it takes your application to respond to a single request. It is measured in milliseconds (ms). A response time of 100ms means the user waited one-tenth of a second. You will see several latency metrics:

- **Average (avg):** The mean response time. Useful as a general indicator, but it can be misleading -- a few extremely slow requests can pull the average up even if most requests are fast.
- **p50 (Median):** Half of all requests were faster than this, half were slower. This is a better "typical experience" metric than the average.
- **p90:** 90% of requests were faster than this. Only 10% of users experienced something slower.
- **p95:** 95% of requests were faster than this. This is the most commonly used threshold for service-level objectives (SLOs).
- **p99:** 99% of requests were faster than this. This captures the "worst case" experience for almost all users.

When you set a threshold like "p95 must be under 500ms," you are saying: "95% of our users must get a response in under half a second."

### Error Rate

The percentage of requests that returned an error (typically HTTP status codes 4xx or 5xx). An error rate of 0.1% means 1 in every 1,000 requests failed. Ideally this stays near zero, and you should investigate if it rises under load.

### Virtual Users (VUs)

The number of simulated users sending requests concurrently. This is the "load" in load testing. If you configured 100 VUs, that means 100 simulated users are each independently executing your test scenario (making requests, waiting, making more requests) at the same time.

---

## What Each Dashboard Screen Shows

If you have the LTP web dashboard running, here is a quick tour of what you will see on each screen.

### Dashboard Home

The first thing you see after logging in. It shows cards for each of your projects with their most recent test run status (passed, failed, or running). Quick stats across the top summarize total runs this week, average p95 latency, and any active tests.

### Project View

Click into a project to see a list of all its test scenarios on the left and a timeline of recent test runs on the right. Each run shows a status badge (green for passed, red for failed, blue for running), the date, and key summary metrics. You can filter by scenario, date range, or status.

### Run Detail View

Click on a specific test run to see the full results. The top of the page has summary cards showing total requests, error rate, p95 latency, and throughput. Below that, you will find:

- **Latency Chart:** A time-series line chart showing p50, p90, p95, and p99 latency over the duration of the test. You can see exactly when latency spiked and correlate it with changes in virtual user count.
- **Throughput Chart:** Requests per second over time, plotted alongside the virtual user ramp-up curve.
- **Endpoint Table:** A breakdown of every API endpoint that was hit during the test, with individual latency, error rate, and request count for each.
- **Threshold Results:** A table showing each threshold rule, its target value, the actual measured value, and a pass/fail badge.

### AI Analysis Panel

Below the charts on the run detail page, you will find the AI Analysis panel. This is where LTP really shines. The AI examines all of the collected metrics and produces:

- A **plain-language summary** of the test (for example: "The API handled 50 concurrent users well, with stable latency under 200ms, except for the /api/checkout endpoint which showed degradation starting at minute 3.")
- **Findings** with severity badges (critical, warning, or informational) identifying specific issues like bottleneck endpoints, error spikes, or unusual latency patterns
- **Recommendations** with concrete suggestions for fixing identified problems

### Comparison View

Select two test runs to compare side by side. This is especially useful for verifying that a code change improved (or did not degrade) performance. The comparison view shows metrics for both runs in parallel, with color-coded indicators showing regressions (red), improvements (green), and stable metrics (gray).

---

## Common First Questions

**Do I need to know how to code to use LTP?**
Not for basic usage. The AI scenario generation can create tests from your API documentation or from a plain-English description. However, for advanced customization (custom assertions, dynamic data, complex user flows), you will want to edit the generated YAML or JavaScript files. The [Complete Guide](complete-guide.md) covers scenario authoring in detail.

**How much does it cost to run?**
Running tests locally on your own machine is free (the CLI is open source). AI features (scenario generation and result analysis) use the Anthropic Claude API, which has usage-based pricing. Distributed execution on Kubernetes or AWS Lambda incurs the standard infrastructure costs for those platforms. LTP tracks and displays all costs transparently per test run.

**Can I run LTP in my CI/CD pipeline?**
Yes. LTP provides a GitHub Action that triggers a load test on every pull request, waits for results, and posts a comment with the AI analysis and a pass/fail verdict. See the [Complete Guide](complete-guide.md) for setup instructions.

**How many virtual users can LTP handle?**
A single machine can typically support 1,000-2,000 virtual users depending on the test scenario and protocol. For higher loads, LTP supports distributed execution across a Kubernetes cluster, scaling up to 10,000+ concurrent virtual users by distributing the load across multiple worker pods.

**What protocols does LTP support?**
HTTP/1.1 and HTTP/2 are fully supported. WebSocket and gRPC support are planned additions.

**Is my data secure?**
LTP enforces multi-tenant data isolation at the organization level. All API access requires authentication (JWT or API tokens). API tokens are stored as SHA-256 hashes and are never exposed after creation. RBAC controls (owner, admin, member, viewer) let you manage who can do what within your organization.

**What if the AI features are unavailable?**
All AI features (scenario generation, result analysis) degrade gracefully. If the Anthropic API is unreachable, you will receive a clear error message. The core load testing engine, CLI, and dashboard all function normally without AI -- you just miss the automated generation and analysis capabilities.

---

## Glossary of Terms

**Virtual User (VU):** A simulated user that executes your test scenario. Each VU independently follows the script: making requests, waiting, making more requests. 100 VUs means 100 simulated users are active at the same time.

**Ramp-Up:** The period at the beginning of a test where virtual users are gradually added. Instead of hitting your application with 500 users all at once, you might ramp from 0 to 500 over 60 seconds. This reveals how performance changes as load increases.

**Ramp-Down:** The opposite of ramp-up -- gradually reducing virtual users at the end of a test to observe how the application recovers.

**Soak Test:** A long-duration test (hours) at a steady load level, designed to uncover problems that only appear over time, such as memory leaks or database connection exhaustion.

**Spike Test:** A test that suddenly jumps to a very high load for a short period, simulating a traffic surge (like a flash sale or viral event). Tests whether your application can handle sudden bursts without failing.

**Step Test:** A test that increases load in discrete steps (for example: 100 VUs for 5 minutes, then 200 VUs for 5 minutes, then 300, and so on). Useful for finding the exact point where performance degrades.

**Percentile (p50, p90, p95, p99):** A way of describing response time distributions. "p95 = 200ms" means 95% of all requests completed in 200ms or less. Percentiles are more meaningful than averages because they show you the experience of the slowest users, not just the typical user.

**Throughput:** The rate at which your application processes requests, usually measured in requests per second (RPS). Also sometimes called "transactions per second."

**Error Rate:** The percentage of requests that resulted in an error response. Usually expressed as a decimal (0.01 = 1%) or percentage.

**Threshold:** A pass/fail rule you define for your test. For example: "p95 latency must be under 500ms" or "error rate must be below 1%." If a threshold is breached, the test is marked as failed.

**Scenario:** The test definition that describes what your virtual users will do: which endpoints they will call, in what order, with what data, and how long they will wait between actions.

**Test Run:** A single execution of a scenario with specific parameters (number of VUs, duration, etc.). Each run produces its own set of metrics and results.

**Baseline:** A reference test run (usually the most recent passing run) that new results are compared against to detect regressions.

**Regression:** A measurable degradation in performance compared to the baseline. If your checkout endpoint used to respond in 100ms at the p95 level and now takes 200ms, that is a regression.

**Think Time:** The pause between actions in a test scenario, simulating a real user who reads a page, fills in a form, or otherwise pauses between clicks. Without think times, your test would be unrealistically aggressive.

**Latency:** The time between sending a request and receiving a response. Also called "response time." Measured in milliseconds.

**Load Profile:** The pattern of virtual user activity over time: how many users, when they start, how they ramp up or down. Common profiles include constant, ramp-up, step, spike, and soak.

**Distributed Execution:** Running a load test across multiple machines (Kubernetes pods or Lambda functions) to generate more traffic than a single machine can produce.

**Metric Bucket:** A time-windowed aggregation of metrics (for example, all requests during a 10-second window). Buckets are what get plotted on the time-series charts in the dashboard.

**HAR File (HTTP Archive):** A standard file format that records all HTTP requests and responses made by a web browser. You can export HAR files from your browser's developer tools and use them as input for AI scenario generation.

**OpenAPI Specification:** A standard format for describing REST APIs. If your API has an OpenAPI spec (often a YAML or JSON file), LTP can read it and automatically generate test scenarios that cover your endpoints.

---

## Next Steps

- Read the [Complete Guide](complete-guide.md) for detailed information on scenario authoring, execution modes, thresholds, and more
- Explore the [Dashboard Guide](dashboard-guide.md) for a full walkthrough of the web interface
- Check the [CLI Reference](cli-reference.md) for every command and option
- Browse the [FAQ](faq.md) for answers to common questions
