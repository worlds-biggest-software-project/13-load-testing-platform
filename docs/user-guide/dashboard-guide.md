# Dashboard Guide

The LoadTest Platform web dashboard is your central interface for managing projects, reviewing test results, running AI analysis, and collaborating with your team. This guide walks through every major screen and feature.

---

## Table of Contents

1. [Logging In and Registration](#logging-in-and-registration)
2. [Dashboard Overview](#dashboard-overview)
3. [Project View](#project-view)
4. [Scenario Editor](#scenario-editor)
5. [Run Detail View](#run-detail-view)
6. [AI Analysis Panel](#ai-analysis-panel)
7. [Comparison View](#comparison-view)
8. [Cost Tracking](#cost-tracking)
9. [Settings](#settings)

---

## Logging In and Registration

### First-Time Registration

LTP uses self-service registration. Navigate to the dashboard URL (typically `http://localhost:3000` in development or your production domain) and click "Create an Account." You will need to provide:

- **Email address:** Your login identifier (must be unique across the platform)
- **Password:** Minimum 8 characters
- **Display name:** Your name as shown to teammates
- **Organization name:** The name of your company or team

After registering, you are automatically signed in and your organization is created with you as the owner. You can immediately start creating projects and inviting team members.

### Signing In

Return users enter their email and password on the login screen. A JWT token is issued and stored in your browser session. The token is included in all subsequent API requests made by the dashboard.

### Joining an Existing Organization

If a colleague invites you to their organization, you will receive an invitation link. Click it to create your account (or sign in if you already have one) and you will be added to the organization with the role your colleague assigned.

---

## Dashboard Overview

The dashboard home page is the first screen you see after signing in. It provides a high-level view of your organization's testing activity.

### Project Cards

The main area displays a card for each project in your organization. Each card shows:

- **Project name** and description
- **Last run status:** A colored badge -- green for passed, red for failed, blue for currently running, gray for no runs yet
- **Last run date:** When the most recent test was executed
- **Key metrics from the last run:** p95 latency and error rate at a glance
- **Scenario count:** How many test scenarios are defined in this project

Click any project card to navigate to the project detail view.

### Quick Stats Bar

A horizontal bar across the top of the dashboard shows aggregated statistics:

- **Total runs this week:** How many test runs were executed across all projects
- **Active tests:** Number of tests currently running
- **Average p95 latency:** Averaged across all completed runs this week
- **Overall pass rate:** Percentage of runs that met all thresholds

### Recent Runs Feed

Below the project cards, a chronological feed shows the most recent test runs across all projects. Each entry shows the project name, scenario name, status, duration, and timestamp. This is useful for monitoring activity across your entire organization at a glance.

### Navigation

The left sidebar provides navigation to:

- **Dashboard** (home)
- **Projects** (list view of all projects)
- **Schedules** (all scheduled tests across projects)
- **Cost Overview** (organization-wide cost tracking)
- **Settings** (organization and account settings)

---

## Project View

Clicking into a project reveals its full detail, organized into several tabs.

### Scenarios Tab

The default view when entering a project. Displays a list of all test scenarios with:

- **Scenario name** and description
- **Language badge:** YAML, JavaScript, or TypeScript
- **Protocol badge:** HTTP, gRPC, WebSocket
- **Version number:** Incremented each time the script content changes
- **Last run date and status**
- **Actions:** Run, edit, duplicate, delete

Click the "New Scenario" button to create a scenario from scratch, or "Generate with AI" to open the AI generation panel.

### Runs Tab

A filterable, sortable table of all test runs for this project. Columns include:

| Column | Description |
| --- | --- |
| Status | Badge: passed / failed / running / cancelled |
| Scenario | Which scenario was executed |
| Started | Timestamp when the run began |
| Duration | How long the test ran |
| VUs | Peak virtual user count |
| p95 | 95th percentile latency |
| Error Rate | Percentage of failed requests |
| Trigger | How the run was started: manual, scheduled, CI/CD |
| Mode | Execution mode: local, kubernetes, lambda |

**Filters:** Status, scenario, date range, trigger type, execution mode.

**Sorting:** Click any column header to sort. Default sort is by start time, newest first.

Click any row to navigate to the run detail view.

### Environments Tab

Manage named environments for this project. Each environment defines:

- **Name:** A human-readable label (for example, "Staging" or "Production")
- **Base URL:** The target service URL for this environment
- **Configuration variables:** Key-value pairs that are injected into scenarios when this environment is selected

Create environments to switch between targets without modifying your scenario files. When starting a test run, select which environment to target.

### Settings Tab

Project-level settings including:

- **Project name and description:** Edit metadata
- **Default configuration:** Default VU count, duration, and execution mode for new runs
- **Notifications:** Configure email or webhook notifications for run completion, threshold breaches, or regressions
- **AI configuration:** Default AI model and analysis preferences
- **Danger zone:** Delete the project (requires owner or admin role)

---

## Scenario Editor

The scenario editor is a full-featured editing environment for creating and modifying test scenarios.

### YAML Editor

The left panel is a syntax-highlighted code editor with:

- **YAML syntax highlighting** with error indicators for invalid syntax
- **Auto-completion** for known scenario keywords (`config`, `phases`, `thresholds`, `scenarios`, `flow`, etc.)
- **Line numbers** and bracket matching
- **Search and replace** (Ctrl/Cmd+F)

### Validation Panel

As you edit, the right panel shows real-time validation results:

- **Syntax check:** Is the YAML valid?
- **Schema check:** Does the scenario structure match the expected format?
- **Endpoint check:** Are all referenced URLs reachable? (optional, triggered manually)
- **Threshold check:** Are threshold expressions valid?

Errors and warnings are displayed inline in the editor with red/yellow underlines and in the validation panel with detailed messages.

### AI Generation Panel

Click "Generate with AI" to open the generation side panel. This provides a graphical interface for the same AI generation available via the CLI:

1. **Source selection:** Upload an OpenAPI spec, HAR file, or enter a natural-language description
2. **Options:** Configure target VU count, duration, think times, language, and endpoint focus
3. **Preview:** Click "Preview" to run a dry-run analysis showing detected endpoints
4. **Generate:** Click "Generate" to create the scenario. The generated YAML appears in the editor where you can review and customize it before saving

The panel displays token usage after generation so you can track AI costs.

### Version History

Each scenario maintains a version history. Click "History" to see:

- Version number and date
- Content hash (SHA-256)
- Who made the change
- Diff view comparing any two versions

You can restore any previous version with a single click.

---

## Run Detail View

The run detail view is the most information-dense screen in the dashboard. It shows everything about a single test execution.

### Summary Cards

A row of cards across the top provides key metrics at a glance:

| Card | Content |
| --- | --- |
| **Total Requests** | Total number of HTTP requests made during the test |
| **Error Rate** | Percentage of requests that returned errors, with color coding (green < 1%, yellow < 5%, red >= 5%) |
| **Avg Latency** | Mean response time across all requests |
| **p95 Latency** | 95th percentile response time |
| **Throughput** | Requests per second (averaged over the test duration) |
| **Status** | Pass/fail badge with threshold results count |

### Latency Chart

A time-series line chart showing latency over the duration of the test. Multiple lines represent different percentiles:

- **p50 (median):** Solid blue line -- the typical user experience
- **p90:** Dashed blue line
- **p95:** Solid orange line -- the primary SLO metric
- **p99:** Dashed red line -- the worst-case user experience

The x-axis shows elapsed time, the y-axis shows latency in milliseconds. Hover over any point to see the exact values at that moment.

If the test used a ramp-up profile, you can visually see how latency changes as more virtual users are added. A well-performing application will show flat latency lines even as load increases; a struggling application will show latency climbing as VUs increase.

### Throughput Chart

A combined chart showing:

- **Requests per second (RPS):** Blue area chart showing the rate of completed requests
- **Virtual users:** Orange line overlay showing the number of active VUs at each moment
- **Error rate:** Red area along the bottom showing the error rate over time

This chart helps you correlate throughput changes with load changes. If RPS plateaus even as VUs increase, your application has hit a throughput ceiling.

### Endpoint Table

A sortable table breaking down performance per API endpoint:

| Column | Description |
| --- | --- |
| Method | HTTP method (GET, POST, etc.) |
| Endpoint | URL pattern |
| Requests | Total request count |
| Errors | Error count and rate |
| Avg | Average latency |
| p50 | Median latency |
| p95 | 95th percentile latency |
| p99 | 99th percentile latency |
| Max | Maximum latency |

Click any column to sort. Click any row to expand it and see:

- Time-series mini-chart for that specific endpoint
- Status code distribution (200, 201, 400, 500, etc.)
- Protocol timing breakdown (DNS, TCP, TLS, TTFB, download)

### Threshold Results

A table showing each threshold defined in the scenario:

| Column | Description |
| --- | --- |
| Metric | What was measured (for example, `http_req_duration`) |
| Condition | The threshold rule (for example, `p95 < 500`) |
| Actual | The measured value |
| Result | Pass (green check) or fail (red X) |

Failed thresholds are highlighted in red and appear first in the list.

### Live Updates

If you navigate to the run detail view while a test is still running, all charts and tables update in real time via WebSocket. New metric buckets appear on the charts as they are collected (within 5 seconds of collection). The status badge, summary cards, and endpoint table all update continuously.

A progress bar at the top shows elapsed time versus total duration, and a live counter shows the current VU count.

---

## AI Analysis Panel

The AI Analysis panel appears below the charts on the run detail view. If no analysis has been requested yet, you will see an "Analyze Results" button. Click it to trigger AI analysis.

### Analysis Results

Once analysis completes, the panel displays:

#### Summary

A plain-language summary (2-5 sentences) explaining what happened during the test. Written to be understandable by non-technical stakeholders. Example:

> "The API handled 200 concurrent users with stable performance across most endpoints. The /api/checkout endpoint exhibited latency degradation starting at minute 4, with p95 response times increasing from 180ms to 520ms. This coincided with error rate spikes on the /api/inventory endpoint, suggesting a database contention issue during high-volume checkout processing."

#### Severity Rating

An overall health assessment displayed as a large colored badge:

- **Healthy** (green): All metrics within expected ranges, no significant issues
- **Warning** (yellow): Some metrics showing concerning patterns but within thresholds
- **Critical** (red): Significant performance issues, threshold breaches, or anomalies detected

#### Findings List

Each finding is displayed as a card with:

- **Type icon:** Bottleneck (target icon), regression (down arrow), anomaly (warning triangle), or recommendation (lightbulb)
- **Severity badge:** Critical (red), warning (yellow), or informational (blue)
- **Title:** A short description (for example, "Checkout endpoint bottleneck at 200+ VUs")
- **Description:** Detailed explanation of the finding
- **Confidence score:** A percentage indicating the AI's certainty (for example, "92% confidence")
- **Recommendation:** Specific actionable advice (for example, "Increase database connection pool from 10 to 25 connections")

#### Capacity Estimate

A card showing the AI's estimate of your application's capacity:

- **Max safe VUs:** The estimated maximum virtual users before performance degrades
- **Confidence:** How confident the AI is in this estimate
- **Limiting factor:** What resource or endpoint is the bottleneck (for example, "Database connection pool on /api/checkout")

### Requesting Different Analysis Types

A dropdown lets you request specific analysis types:

- **Summary:** General overview and findings (default)
- **Regression:** Focused comparison against the baseline run
- **All:** Comprehensive analysis including summary, regression, and capacity planning

---

## Comparison View

The comparison view lets you examine two test runs side by side to understand how performance changed between them.

### Accessing the Comparison View

There are several ways to reach the comparison view:

- From the run detail page, click "Compare" and select a run to compare against
- From the project runs list, select two runs using checkboxes and click "Compare Selected"
- Directly via URL: `/projects/<id>/compare?current=<run1>&baseline=<run2>`

If no baseline is specified, LTP automatically selects the most recent passing run for the same scenario.

### Side-by-Side Metrics

The top section shows summary metrics for both runs in a two-column layout:

| Metric | Baseline Run | Current Run | Change |
| --- | --- | --- | --- |
| Total Requests | 45,000 | 43,200 | -4.0% |
| Error Rate | 0.1% | 0.3% | +200% |
| Avg Latency | 85ms | 102ms | +20.0% |
| p95 Latency | 180ms | 240ms | +33.3% |
| Throughput | 750 RPS | 720 RPS | -4.0% |

Each row is color-coded:
- **Green:** Improvement (lower latency, lower error rate, higher throughput)
- **Red:** Regression (higher latency, higher error rate, lower throughput)
- **Gray:** Stable (change within noise threshold)

### Per-Endpoint Regression Table

A detailed table showing every endpoint with a regression verdict:

| Endpoint | Baseline p95 | Current p95 | Change | Verdict |
| --- | --- | --- | --- | --- |
| GET /api/products | 120ms | 125ms | +4.2% | Stable |
| POST /api/cart | 95ms | 94ms | -1.1% | Stable |
| POST /api/checkout | 180ms | 310ms | +72.2% | **Regression** |
| GET /api/orders | 85ms | 60ms | -29.4% | **Improvement** |

The verdict is determined by Welch's t-test for statistical significance combined with a minimum magnitude threshold. Only statistically significant changes exceeding 10% magnitude are flagged as regressions or improvements.

### Overlay Charts

Below the tables, overlay charts show both runs' metrics plotted on the same axes:

- **Latency overlay:** p95 latency for both runs over time, with the baseline as a dashed line and the current run as a solid line
- **Throughput overlay:** RPS for both runs over time
- **Error rate overlay:** Error rates for both runs over time

These charts make it visually obvious where performance diverged between the two runs.

### AI Regression Explanation

If AI analysis has been run on both runs, the comparison view includes an AI-generated regression explanation that identifies the likely cause of any regressions and suggests remediation steps.

---

## Cost Tracking

LTP tracks the infrastructure cost of every test run and provides cost visibility at the run, project, and organization levels.

### Per-Run Cost Breakdown

On the run detail page, a cost card shows the breakdown for that specific test:

| Category | Amount |
| --- | --- |
| **Compute** | Cost of Kubernetes pods or Lambda invocations used during execution |
| **Data Transfer** | Network egress costs for distributed execution |
| **AI Analysis** | Token costs for AI scenario generation and result analysis |
| **Total** | Sum of all categories |

Cost calculations are accurate to within 5% of actual cloud provider billing.

### Project Cost View

Navigate to a project's "Cost" tab to see:

- **Monthly cost trend chart:** A bar chart showing total cost per month, broken down by category (compute, data transfer, AI)
- **Cost by scenario:** Which scenarios are the most expensive to run
- **Cost by execution mode:** How costs compare between local, Kubernetes, and Lambda execution

### Organization Cost Overview

Available from the left sidebar under "Cost Overview." Shows:

- **Organization total:** Aggregate cost across all projects
- **Cost by project:** A table showing each project's total cost with month-over-month change
- **Budget tracking:** If budgets are configured, progress bars show spending against limits
- **Trend chart:** Organization-wide cost trend over the past 12 months

---

## Settings

### Organization Settings

Accessible from the left sidebar. Organization-level configuration includes:

#### General

- Organization name and slug
- Default plan and limits

#### Team Management

- View all members with their roles
- Invite new members by email
- Change member roles (owner, admin, member, viewer)
- Remove members
- Transfer ownership

#### API Tokens

- List all tokens in the organization (showing prefix, name, scopes, expiry, last used)
- Create new tokens with scoped permissions
- Revoke existing tokens

Note: Raw token values are displayed only once at creation time and cannot be retrieved later. If you lose a token, revoke it and create a new one.

#### Integrations

Configure external integrations:

- **Prometheus remote write:** Endpoint URL and authentication for pushing metrics
- **Grafana Cloud:** API key and stack URL for metric export
- **Datadog:** API key and site for metric and event push
- **Slack:** Webhook URL for run completion and failure notifications
- **Webhooks:** Custom webhook URLs triggered on run events

#### Billing

View current plan, usage, and billing history. Manage payment methods and view invoices.

### Account Settings

Accessible from the user avatar menu in the top-right corner:

- **Profile:** Update display name and email
- **Password:** Change your password
- **Preferences:** Set timezone, theme (light/dark), default dashboard view, notification preferences
- **Sessions:** View and revoke active sessions

---

## Keyboard Shortcuts

The dashboard supports keyboard shortcuts for common actions:

| Shortcut | Action |
| --- | --- |
| `?` | Show keyboard shortcuts help |
| `/` | Focus the search bar |
| `g` then `d` | Go to dashboard |
| `g` then `p` | Go to projects |
| `g` then `s` | Go to settings |
| `n` then `r` | New run (from project view) |
| `n` then `s` | New scenario (from project view) |
| `Esc` | Close modal or panel |
