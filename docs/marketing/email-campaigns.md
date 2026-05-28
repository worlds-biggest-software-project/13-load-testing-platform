# LoadTest Platform (LTP) -- Email Campaigns

---

## 1. Launch Announcement Sequence

### Email 1 of 3: The Launch

**Subject Line A**: LoadTest Platform is live -- AI-powered load testing, open source
**Subject Line B**: We just open-sourced an AI-powered load testing platform

**Preview Text**: Generate test scenarios from your OpenAPI spec in 60 seconds. No manual scripting.

**Body**:

Hi {first_name},

Today we're releasing LoadTest Platform (LTP) -- an open-source load testing platform that uses AI to solve the three hardest problems in performance testing.

**Problem 1: Writing test scenarios takes hours.**
LTP generates complete, runnable test scripts from your OpenAPI spec, HAR files, or a plain-English description. Point it at your API spec and get a test with realistic user journeys, think times, and threshold definitions in under 60 seconds.

```
load-test scenario-gen --openapi checkout-api.yaml -o test.js
```

**Problem 2: Results require an expert to interpret.**
After every test run, LTP's AI analysis produces a plain-language summary: which endpoints degraded, by how much, what the likely cause is, and what to fix. No more staring at percentile tables.

**Problem 3: Distributed execution requires infrastructure work.**
Scale to 10,000+ virtual users with a Kubernetes operator that manages everything -- pod creation, VU distribution, metric aggregation, cleanup. Or use AWS Lambda for serverless scale-out.

LTP is open source, self-hosted, and free. No per-VU-hour pricing. No vendor lock-in.

[Get Started -- Install in 2 Minutes] {CTA button}

The documentation, GitHub repository, and a quick-start guide are all available now.

Best,
The LoadTest Platform Team

---

### Email 2 of 3: The Technical Story (Day 3)

**Subject Line A**: How AI scenario generation actually works in LTP
**Subject Line B**: The technical details behind LTP's AI-powered load testing

**Preview Text**: From OpenAPI spec to runnable test in 60 seconds -- here's what happens under the hood.

**Body**:

Hi {first_name},

A few people asked after our launch announcement: "How does the AI scenario generation actually work? Is it just hitting endpoints randomly?"

Fair question. Here's the technical answer.

**Step 1: Parse the spec.**
LTP reads your OpenAPI 3.x specification and extracts endpoint definitions, request/response schemas, authentication requirements, and example values.

**Step 2: Identify user journeys.**
The AI (Claude API via structured tool_use output) analyzes endpoint relationships and generates semantically valid user journeys. For an e-commerce API, that means: authenticate -> browse products -> add to cart -> checkout. Not just random endpoint calls.

**Step 3: Generate the script.**
The output is a complete test script with:
- Multiple weighted user journeys (e.g., 60% browsing, 30% purchasing, 10% account management)
- Realistic think times between requests
- Proper authentication flows
- Threshold definitions (p95 latency, error rate)
- Data parameterization where applicable

**Step 4: Validate.**
The generated script is syntax-checked before output. In our testing, 90%+ of generated scripts execute without modification.

The same approach works for HAR files (browser recordings converted to test scripts with original timing preserved) and natural language descriptions ("simulate 500 users browsing and checking out").

Want to try it? If you have an OpenAPI spec handy, you can go from install to generated test in about 4 minutes:

[Quick Start Guide] {CTA button}

Best,
The LoadTest Platform Team

---

### Email 3 of 3: The CI/CD Integration Story (Day 7)

**Subject Line A**: Catch performance regressions on every PR -- here's how
**Subject Line B**: Add a performance gate to your CI pipeline in 15 minutes

**Preview Text**: LTP's GitHub Action runs load tests on every PR and posts AI analysis as a comment.

**Body**:

Hi {first_name},

Most teams run load tests before major releases. A few run them weekly. Almost none run them on every pull request.

The reason is usually: "It's too much work to set up and the results are hard to act on."

LTP's GitHub Action changes both:

**Setup (15 minutes)**:
1. Generate a test scenario for your API (or use one you already have)
2. Add the LTP GitHub Action to your workflow
3. Configure the API token and scenario ID

**What happens on every PR**:
1. The action triggers a load test against your staging environment
2. LTP runs the test and compares results against the most recent passing baseline
3. AI analysis posts a PR comment with:
   - Plain-language summary of what happened
   - Key metrics: p95 latency, error rate, requests per second
   - Regression verdict: did performance degrade compared to baseline?
   - Specific recommendations if issues are found

**What happens if there's a regression**:
If `fail-on-regression` is set to `true`, the CI build fails with a non-zero exit code. The developer sees exactly what degraded and by how much -- not just "performance check failed."

Overhead beyond actual test execution: under 2 minutes for setup, teardown, and result reporting.

The result: performance regressions caught at the PR stage instead of in production.

[Set Up CI/CD Integration] {CTA button}

Best,
The LoadTest Platform Team

---

## 2. Onboarding Drip Sequence

### Email 1 of 5: Welcome (Immediate)

**Subject Line A**: Welcome to LoadTest Platform -- your first test in 10 minutes
**Subject Line B**: You're in -- here's how to run your first load test

**Preview Text**: Install the CLI, generate a scenario, and run your first test. Under 10 minutes.

**Body**:

Hi {first_name},

Welcome to LoadTest Platform. Here's how to run your first load test in under 10 minutes.

**Step 1: Install (2 minutes)**
```
npm install -g @loadtest/cli
```

**Step 2: Generate a test scenario (2 minutes)**

If you have an OpenAPI spec:
```
load-test scenario-gen --openapi your-api.yaml -o test.js
```

If you don't, use a simple built-in example:
```
load-test init --template http-basic -o test.js
```

**Step 3: Run the test (1 minute)**
```
load-test run test.js --vus 10 --duration 30s
```

You'll see real-time metrics streaming in your terminal: requests per second, latency percentiles (p50, p90, p95, p99), error rate, and active virtual users.

**Step 4: Read the summary**
When the test completes, you'll get a pass/fail verdict based on thresholds and a summary of key metrics.

That's it. No server setup, no database, no Docker required for local execution.

When you're ready for more, reply to this email or check out the docs:

[Read the Quick Start Guide] {CTA button}

Best,
The LoadTest Platform Team

P.S. If you run into any issues during setup, reply to this email. We read every response.

---

### Email 2 of 5: First Real Test (Day 2)

**Subject Line A**: Turn your API spec into a load test (60 seconds, no scripting)
**Subject Line B**: Your API spec is your load test -- here's how

**Preview Text**: Point LTP at your OpenAPI spec and get a complete test with realistic user journeys.

**Body**:

Hi {first_name},

If you ran the quick start yesterday, you've seen LTP execute a basic test. Now let's do something more useful: test your actual API.

**If you have an OpenAPI/Swagger spec:**
```
load-test scenario-gen --openapi your-api-spec.yaml -o my-test.js
```

The AI will:
- Read all your endpoints
- Generate 2-3 realistic user journeys (not random endpoint calls)
- Add proper authentication flows
- Set think times between requests
- Define threshold pass/fail criteria

Open `my-test.js` and review what was generated. The script is fully editable -- adjust VU counts, think times, or thresholds as needed.

**If you have a HAR file from browser traffic:**
```
load-test scenario-gen --har recorded-traffic.har -o my-test.js
```

LTP preserves the original request sequence and timing, converting your real user behavior into a repeatable load test.

**If you just want to describe what to test:**
```
load-test scenario-gen --prompt "simulate 100 users hitting the /api/products endpoint with 2-second think times" -o my-test.js
```

Then run it:
```
load-test run my-test.js --vus 50 --duration 2m
```

The generated scripts work in 90%+ of cases without modification. If something doesn't look right, the script is plain JavaScript -- edit it like any other code.

[AI Scenario Generation Docs] {CTA button}

Best,
The LoadTest Platform Team

---

### Email 3 of 5: AI Features Deep Dive (Day 5)

**Subject Line A**: Let AI tell you what's wrong with your API performance
**Subject Line B**: "Your checkout endpoint degrades 45% at 200 users" -- AI analysis in action

**Preview Text**: After every test, AI identifies bottlenecks, detects regressions, and recommends fixes.

**Body**:

Hi {first_name},

You've generated and run a test. Now let's look at what makes LTP different from running raw load tests: AI-powered result analysis.

**After any test run, use the analyze command:**
```
load-test analyze --run latest
```

The AI produces:
1. **Plain-language summary** (2-5 sentences): "The /api/checkout endpoint showed a 45% latency increase when virtual users exceeded 200. The /api/products endpoint remained stable throughout. Overall error rate: 0.3%."

2. **Typed findings** with confidence scores:
   - Bottleneck: `/api/checkout` -- p95 latency increased from 180ms to 520ms above 200 VUs (confidence: 92%)
   - Anomaly: Bimodal latency distribution on `/api/payment` -- suggests intermittent upstream timeout (confidence: 78%)
   - Recommendation: "Consider increasing database connection pool size or adding a read replica for the checkout query path"

3. **Regression detection** (if a baseline exists):
   - Compares against the most recent passing run for the same scenario
   - Uses statistical significance testing (not just raw number comparison)
   - Less than 5% false positive rate

**To compare two specific runs:**
```
load-test analyze --run run-456 --baseline run-123
```

**To get analysis in the web dashboard:**
Deploy the full platform (API + web) and every run automatically shows analysis in the dashboard with charts, comparison views, and exportable reports.

The goal: you shouldn't need a senior SRE to understand what happened in your load test.

[Result Analysis Docs] {CTA button}

Best,
The LoadTest Platform Team

---

### Email 4 of 5: CI/CD Integration (Day 8)

**Subject Line A**: Add performance testing to your CI pipeline (15-minute setup)
**Subject Line B**: Every PR gets a performance regression check -- here's the setup

**Preview Text**: LTP's GitHub Action runs tests on PRs and posts AI analysis as comments.

**Body**:

Hi {first_name},

The biggest impact of LTP isn't any single test run -- it's running tests on every pull request so regressions never reach production.

**Here's the 15-minute setup:**

**1. Create an API token** (if using the full platform):
Navigate to Settings > API Tokens in the dashboard, or via CLI:
```
load-test token create --name "github-actions" --scope ci
```

**2. Store the token as a GitHub secret:**
Repository Settings > Secrets > `LTP_API_TOKEN`

**3. Add the action to your workflow:**
```yaml
# .github/workflows/load-test.yml
name: Performance Test
on: [pull_request]

jobs:
  load-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: loadtest-platform/action@v1
        with:
          api-token: ${{ secrets.LTP_API_TOKEN }}
          scenario-id: "your-scenario-id"
          target-url: "https://staging.yourapp.com"
          fail-on-regression: true
```

**What happens on every PR:**
- Test runs against your staging environment
- Results compared against the most recent passing baseline
- AI-generated analysis posted as a PR comment
- Build passes or fails based on regression detection

**Overhead**: Under 2 minutes beyond actual test execution time.

**What the PR comment looks like:**
> **Performance Test Results** -- PASSED
> p95 latency: 234ms (baseline: 228ms, +2.6%)
> Error rate: 0.1% (baseline: 0.1%)
> Throughput: 1,847 req/s (baseline: 1,823 req/s)
>
> No statistically significant regressions detected.

Or, if there's a problem:
> **Performance Test Results** -- REGRESSION DETECTED
> p95 latency: 847ms (baseline: 228ms, +271%)
> Bottleneck: /api/checkout -- latency increased 3.7x above 150 VUs
> Recommendation: Recent changes to the order query may have introduced a full table scan.

[CI/CD Integration Guide] {CTA button}

Best,
The LoadTest Platform Team

---

### Email 5 of 5: Advanced Features (Day 12)

**Subject Line A**: Kubernetes, cost tracking, and multi-protocol -- LTP's advanced features
**Subject Line B**: Ready for 10,000 virtual users? Here's how to scale LTP.

**Preview Text**: Distributed execution, cost tracking, WebSocket/gRPC testing, and the full platform deployment.

**Body**:

Hi {first_name},

You've been using LTP for almost two weeks. Here are the features that teams typically adopt next.

**Distributed Execution on Kubernetes**

When you need more load than a single machine can generate (typically 1,000-2,000 VUs), LTP scales horizontally:

```
load-test run test.js --kubernetes=my-cluster --vus 10000 --parallelism 20
```

The Kubernetes operator automatically:
- Creates 20 worker pods (500 VUs each)
- Distributes the test script and configuration
- Streams metrics back via Redis Streams
- Aggregates results into a unified summary
- Cleans up pods after the TTL expires

Deploy the operator via Helm:
```
helm install ltp-operator loadtest-platform/operator
```

**AWS Lambda Alternative**
```
load-test run test.js --lambda --vus 5000
```
Serverless scale-out without managing a Kubernetes cluster.

**Multi-Protocol Testing**

LTP supports HTTP/1.1, HTTP/2, WebSocket, and gRPC with the same metric instrumentation. Write scenarios that mix protocols -- authenticate via HTTP, open a WebSocket, make gRPC calls -- and get unified analysis across all of them.

**Cost Tracking**

Every distributed test run shows a cost breakdown:
- Compute: pod-hours or Lambda invocations
- Data transfer: ingress/egress
- AI analysis: token usage

View monthly trends by project and organization in the dashboard.

**Full Platform Deployment**

Deploy the complete platform (API, dashboard, database, Redis) with the Helm chart:
```
helm install loadtest-platform loadtest-platform/platform
```

This gives you: web dashboard with real-time charts, team collaboration, historical comparison, scheduled tests (cron), RBAC with four role levels, and the full multi-tenant experience.

[Full Platform Deployment Guide] {CTA button}

Best,
The LoadTest Platform Team

---

## 3. Re-Engagement Sequence

### Email 1 of 3: We Noticed You Stopped (Day 14 after last activity)

**Subject Line A**: Your load tests miss you
**Subject Line B**: 3 things that changed in LTP since you last logged in

**Preview Text**: New features, faster scenario generation, and a question we'd like to ask.

**Body**:

Hi {first_name},

We noticed you haven't run a load test in a couple of weeks. That's fine -- but before you forget about us entirely, here's what's new:

**1. Faster scenario generation**: OpenAPI spec parsing is now 40% faster, and the AI generates more accurate user journeys for complex APIs with nested resource relationships.

**2. Improved regression detection**: We reduced the false positive rate to under 3% (down from 5%). Fewer noisy CI failures.

**3. New protocol support**: gRPC load testing is now generally available, with the same metric instrumentation and AI analysis as HTTP.

If you hit a roadblock during setup, we'd genuinely like to know. Reply to this email and tell us what happened -- every response is read by a real person.

[Run a Test Now] {CTA button}

Best,
The LoadTest Platform Team

---

### Email 2 of 3: The Value Reminder (Day 21 after last activity)

**Subject Line A**: 73% of production incidents have a performance component
**Subject Line B**: The load test you didn't run might have caught last week's outage

**Preview Text**: A 5-minute test today saves a 3 AM page next month.

**Body**:

Hi {first_name},

Quick stat: studies consistently show that 70-75% of production incidents have a performance component -- an endpoint that couldn't handle the load, a connection pool that exhausted, a query that worked fine at 10 req/s but not at 1,000.

Most of these are detectable with a 5-minute load test against staging.

If writing test scenarios was the blocker, remember: you can generate one from your OpenAPI spec in about 60 seconds:

```
load-test scenario-gen --openapi your-api.yaml -o test.js
load-test run test.js --vus 100 --duration 5m
```

If interpreting results was the blocker, LTP's AI analysis tells you what happened in plain language:

```
load-test analyze --run latest
```

If distributed execution complexity was the blocker, start with local testing. A single machine running 100-500 VUs catches most regression issues. Scale up when you need to.

[Re-Run Your Last Scenario] {CTA button}

Best,
The LoadTest Platform Team

---

### Email 3 of 3: Final Check-In (Day 30 after last activity)

**Subject Line A**: One question before we stop emailing
**Subject Line B**: Should we keep in touch?

**Preview Text**: We'll only email if you want us to. Quick reply is all we need.

**Body**:

Hi {first_name},

We've sent a few emails and haven't heard back, so we want to respect your inbox.

We'll stop sending emails unless you tell us otherwise. But if any of these apply, hit reply:

- **"I hit a bug"** -- we'll investigate immediately
- **"Setup was confusing"** -- we'll help you through it and fix the docs
- **"My use case isn't supported"** -- we want to hear about it
- **"I switched to [other tool]"** -- genuinely useful feedback for us
- **"Keep me updated"** -- we'll add you to the monthly release digest (1 email/month, max)

No hard feelings either way. Performance testing tools are a competitive space and we know LTP isn't right for every team.

If you do come back later, your account and any saved scenarios will still be there.

Best,
The LoadTest Platform Team

---

## 4. Feature Announcement Template

**Subject Line A**: New in LTP: {Feature Name} -- {one-line benefit}
**Subject Line B**: {Feature Name} just shipped -- here's what it means for your tests

**Preview Text**: {25-word description of the feature and its practical impact}

**Body**:

Hi {first_name},

We just shipped **{Feature Name}** in LoadTest Platform {version}.

**What it does:**
{2-3 sentences describing the feature in concrete, technical terms. Include a CLI command or configuration example.}

```
{code example showing the feature in use}
```

**Why it matters:**
{2-3 sentences explaining the problem this solves. Use a specific scenario a user would recognize.}

**How to use it:**
{Step-by-step instructions, 3-5 steps max. Include links to docs for details.}

1. {Step 1}
2. {Step 2}
3. {Step 3}

**What's next:**
{Brief mention of what's coming in the next release, related to this feature.}

[Read the Full Release Notes] {CTA button}

Best,
The LoadTest Platform Team

---

**Subject line testing guidelines:**
- A/B test every campaign with a minimum 20% holdout
- Version A: direct and specific (feature name + benefit)
- Version B: curiosity-driven or problem-focused
- Measure open rate at 24 hours and click-through rate at 72 hours
- Winning variant criteria: statistically significant improvement in click-through rate (not just open rate)
