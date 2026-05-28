# LoadTest Platform (LTP) -- Sales Battlecard

---

## Quick Pitch

### 30-Second Pitch

"LoadTest Platform is an open-source load testing tool that uses AI to generate test scenarios from your API specs -- no manual scripting. It scales to 10,000+ virtual users on Kubernetes or AWS Lambda, and after every run, AI analysis tells you exactly which endpoints degraded and what to fix. It's the only open-source platform that combines AI scenario generation, intelligent result analysis, and Kubernetes-native distributed execution."

### 2-Minute Pitch

"Let me describe the three problems we solve.

First, writing load test scenarios takes too long. Most teams tell us it takes 1-3 days to write a comprehensive test for a single API. With LTP, you point at your OpenAPI specification and AI generates a complete, runnable test with realistic user journeys, think times, and pass/fail thresholds in under 60 seconds. It works from HAR files and natural language descriptions too.

Second, interpreting results requires specialized expertise. After every test run, LTP produces a plain-language analysis: 'The /api/checkout endpoint degraded 45% at 200 concurrent users -- likely cause is database connection pool exhaustion.' It identifies bottleneck endpoints, detects statistical regressions against your baseline, and flags anomalies like bimodal latency distributions -- all automatically.

Third, scaling tests to production-level traffic is operationally complex. LTP includes a Kubernetes operator that creates worker pods, distributes virtual users, aggregates metrics, and cleans up automatically. One command scales you from 100 to 10,000+ VUs. Or use AWS Lambda for serverless execution if you don't run Kubernetes.

The result: teams go from running load tests quarterly to running them on every pull request. Performance regressions get caught at the PR stage, not in production.

It's open source, self-hosted on your infrastructure, with no per-VU-hour pricing. Multi-tenant with RBAC, Helm chart deployment, and CI/CD integration via GitHub Actions."

### 5-Minute Pitch

*Use the 2-minute pitch above, then add:*

"Let me show you what this looks like in practice.

**Scenario generation.** Here's an OpenAPI spec for an e-commerce checkout service -- 15 endpoints. I run:

```
load-test scenario-gen --openapi checkout-api.yaml -o test.js
```

In 47 seconds, we have a complete test script. The AI identified three user journeys: browse products (weighted 60%), add-to-cart and checkout (30%), and account management (10%). Each journey has proper authentication, realistic think times, and threshold definitions for p95 latency and error rate.

**Execution.** I can run this locally for development:

```
load-test run test.js --vus 50 --duration 2m
```

Or scale it on Kubernetes:

```
load-test run test.js --kubernetes=my-cluster --vus 5000 --parallelism 10
```

The operator creates 10 worker pods with 500 VUs each. Real-time metrics stream to the dashboard or terminal.

**Analysis.** When the test completes:

```
load-test analyze --run latest
```

The AI produces: 'The /api/checkout endpoint showed a 45% p95 latency increase when virtual users exceeded 200. The /api/products endpoint remained stable. Anomaly detected: bimodal latency distribution on /api/payment suggests intermittent upstream timeout. Recommendation: increase database connection pool size from 10 to 25 and investigate payment gateway timeout configuration.'

**CI/CD integration.** Add our GitHub Action to your workflow. On every PR: trigger a test, compare against the baseline, and post the AI analysis as a PR comment. If there's a regression, the build fails. Setup takes 15 minutes, overhead is under 2 minutes per PR.

**Cost tracking.** Every distributed test run shows a cost breakdown: $2.14 compute, $0.38 data transfer, $0.12 AI analysis -- total $2.64. Monthly dashboards aggregate by project and organization.

**Deployment.** The whole platform deploys via Helm chart:

```
helm install loadtest-platform loadtest-platform/platform
```

Includes: API server, web dashboard, database migrations, Redis, and the Kubernetes operator. Multi-tenant with RBAC (owner, admin, member, viewer roles). Self-hosted -- no data leaves your infrastructure."

---

## Competitive Matrix

| Capability | LTP | k6 (OSS) | k6 Cloud | Artillery | JMeter | Gatling (OSS) | BlazeMeter | Flood.io |
|---|---|---|---|---|---|---|---|---|
| **AI scenario generation** | Yes (OpenAPI, HAR, NL) | No | No | No | No | No | No | No |
| **AI result analysis** | Yes (bottleneck, regression, recommendations) | No | Basic flagging | No | No | No | Basic | No |
| **Distributed: Kubernetes** | Yes (custom operator) | No (Cloud only) | Yes (managed) | No | Manual setup | Enterprise only | Yes (managed) | Yes (managed) |
| **Distributed: AWS Lambda** | Yes | No | No | Yes (native) | No | No | No | No |
| **CI/CD GitHub Action** | Yes (with AI PR comments) | Via CLI | Via CLI | Via CLI | Via CLI | Via build plugin | Plugin | Via CLI |
| **Regression detection** | Statistical (<5% FP rate) | Manual | Basic threshold | Manual | Manual | Manual | Basic threshold | Manual |
| **Cost tracking per run** | Yes | No | Shows VUh cost | No | No | No | Shows usage | Shows usage |
| **Real-time dashboard** | Yes (built-in) | Terminal only | Yes | Terminal/HTML | Listeners | HTML report | Yes | Yes |
| **Multi-protocol** | HTTP/1.1, HTTP/2, WS, gRPC | HTTP/1.1, HTTP/2, WS, gRPC | Same as OSS | HTTP, WS, gRPC, Playwright | HTTP, FTP, JDBC, LDAP, JMS | HTTP/1.1, HTTP/2, WS | Multi-format runner | Multi-format runner |
| **Multi-tenant RBAC** | Yes (4 roles) | No | Yes | No | No | Enterprise only | Yes | Yes |
| **Self-hosted** | Yes | Yes | No | Yes | Yes | Yes | No | No |
| **Open source** | Yes | AGPL-3.0 | No | MPL-2.0 | Apache-2.0 | Apache-2.0 | No (Taurus is OSS) | No |
| **License restrictions** | None | AGPL embedding restrictions | N/A | MPL file-level copyleft | None | None | Proprietary | Proprietary |
| **Pricing** | Free (self-hosted) | Free | $0.15/VUh | Free (OSS) | Free | Free (OSS) | $149-$999+/mo | $99-$649+/mo |
| **Trace correlation (OTel)** | Yes (W3C Trace Context) | Via Grafana plugin | Via Grafana | No | No | No | APM integrations | No |
| **Anomaly detection** | Yes (statistical) | No | No | No | No | No | No | No |

### Head-to-Head Quick Reference

**vs. k6 (most common comparison)**
- LTP wins: AI scenario generation, AI result analysis, free Kubernetes distributed execution, no AGPL restrictions, built-in dashboard, cost tracking
- k6 wins: larger community, more mature scripting API, xk6 extension ecosystem, deeper Grafana integration
- Key talking point: "k6 is an excellent scripting tool. LTP adds the AI layer and infrastructure layer that k6 doesn't have, without requiring k6 Cloud."

**vs. Artillery**
- LTP wins: AI scenario generation, AI analysis, Kubernetes support, multi-tenant RBAC, built-in dashboard, statistical regression detection
- Artillery wins: YAML-first simplicity, Playwright browser integration, more mature Lambda execution
- Key talking point: "Artillery pioneered serverless execution on Lambda. LTP adds AI and Kubernetes while also supporting Lambda."

**vs. JMeter**
- LTP wins: AI scenario generation (vs. manual XML), AI analysis, modern developer experience, Kubernetes operator, CI/CD integration quality
- JMeter wins: widest protocol coverage (LDAP, FTP, JMS, JDBC), largest existing test library ecosystem, 20+ years of community knowledge
- Key talking point: "JMeter has unmatched protocol breadth. LTP is for teams that want a modern, AI-powered experience for HTTP/gRPC/WebSocket workloads."

**vs. Gatling**
- LTP wins: AI scenario generation, AI analysis, free distributed execution, built-in dashboard, multi-tenant
- Gatling wins: type-safe simulation DSL, best-in-class HTML reports, multi-language SDK (Java, Scala, Kotlin, JS, TS)
- Key talking point: "Gatling has the best report quality of any OSS tool. LTP trades that for AI generation and analysis plus free distributed execution."

**vs. BlazeMeter**
- LTP wins: AI scenario generation, self-hosted, no subscription cost, no vendor lock-in, per-run cost tracking
- BlazeMeter wins: runs existing JMeter/k6/Gatling/Locust tests without rewriting, API mocking, enterprise support contracts
- Key talking point: "BlazeMeter is a managed wrapper. LTP is a purpose-built platform with native AI. Self-hosted means your data stays on your infrastructure."

**vs. Flood.io**
- LTP wins: AI scenario generation, AI analysis, self-hosted, Kubernetes operator, statistical regression detection, cost tracking
- Flood.io wins: managed infrastructure, multi-region execution out of the box, enterprise support
- Key talking point: "Flood.io manages the infrastructure for you. LTP gives you more intelligence with AI features and runs on infrastructure you already have."

---

## Objection Handling

### Objection 1: "We already use k6 and it works fine."

**Response**: "k6 is a great scripting tool -- we're not asking you to throw it away. The question is: are you getting the most out of your load testing practice? How long does it take to write a new test scenario? How do you interpret results -- manually? Are you running tests on every PR, or only before releases? LTP adds three capabilities k6 doesn't have: AI generates the scenarios, AI interprets the results, and a Kubernetes operator handles distributed execution without k6 Cloud. Teams that switch typically go from testing quarterly to testing on every PR."

### Objection 2: "We don't trust AI-generated test scenarios."

**Response**: "Healthy skepticism. LTP generates the scenario as a plain JavaScript file -- you review it like any other code. The AI provides a starting point that's runnable 90%+ of the time. You can edit every line. Think of it like GitHub Copilot for load tests: it writes the first draft, you review and adjust. The alternative is writing from scratch, which is why most teams only cover 30-40% of their API surface with load tests."

### Objection 3: "AI analysis can't be as good as our senior performance engineer."

**Response**: "You're right -- for the hardest 10% of cases. But your senior performance engineer shouldn't be spending 2-4 hours on routine analysis for every test run. AI analysis handles the straightforward cases: identifying which endpoint degraded, by how much, and comparing against the baseline. For the complex investigations -- bimodal distributions, cascading failures, capacity planning -- the AI provides a starting point and your expert provides the judgment. The real win is that routine runs get analyzed automatically, so your expert focuses on the cases that actually need human insight."

### Objection 4: "We're not on Kubernetes, so the distributed execution doesn't help us."

**Response**: "LTP supports AWS Lambda execution as well -- no Kubernetes required. Run distributed tests with `--lambda` and scale to thousands of VUs on serverless infrastructure. Zero idle cost, zero infrastructure management. If you're on AWS (ECS, Fargate, Lambda), this is actually the more natural fit. The Kubernetes operator is for teams that already run K8s. Both execution modes include the same AI features, cost tracking, and CI/CD integration."

### Objection 5: "Open-source tools don't have the support we need for enterprise use."

**Response**: "Valid concern. A few specifics: LTP includes multi-tenant RBAC with four role levels, JWT + API token authentication, organization-scoped data isolation, structured logging with correlation IDs, and Prometheus metrics endpoints on all services. These aren't community plugins -- they're core features. For support, we offer commercial support tiers with SLAs, dedicated Slack channels, and priority issue resolution. But many teams start with the open-source version and only add support when they're running it in production at scale."

### Objection 6: "The setup seems complex -- we need something simpler."

**Response**: "For local testing, setup is: `npm install -g @loadtest/cli`, then `load-test run test.js --vus 50 --duration 30s`. No server, no database, no Docker. That's the starting point. The full platform with dashboard, API, and distributed execution is a Helm chart install. You adopt complexity as you need it: CLI-only for developers, add the API when you want persistence, add the dashboard when you want collaboration, add the operator when you need scale."

### Objection 7: "How do we know the AI analysis is accurate?"

**Response**: "Two specific metrics: bottleneck identification accuracy is 85%+ in test runs where a clear bottleneck exists, and regression detection has a less-than-5% false positive rate. Every finding includes a confidence score -- the AI tells you how certain it is. And every finding includes the underlying data: the specific metric values, the comparison against baseline, and the statistical test used. You can verify any AI conclusion against the raw data in the dashboard."

### Objection 8: "We need to test legacy protocols (SOAP, JDBC, FTP) that you don't support."

**Response**: "If legacy protocol coverage is your primary requirement, JMeter is still the right tool -- it has the widest protocol support in the market. LTP focuses on modern web protocols: HTTP/1.1, HTTP/2, WebSocket, and gRPC. If your testing is primarily HTTP/gRPC APIs with some legacy protocols on the side, you could use LTP for the modern workloads (with AI generation and analysis) and keep JMeter for the legacy protocols. Most teams find that 80%+ of their testing volume is HTTP-based."

### Objection 9: "We're concerned about sending our API specs to an AI service."

**Response**: "The AI features use the Claude API for scenario generation and result analysis. The data sent includes: endpoint definitions (not request/response payloads), metric aggregations (not raw traffic), and scenario structure. No actual production data or traffic content is sent. For teams with strict data policies, the AI features are optional -- LTP works fully without them. You can run tests, view results in the dashboard, and use the CI/CD integration without ever enabling AI. You just lose the auto-generation and auto-analysis features."

### Objection 10: "What's the catch? Why is it free?"

**Response**: "The open-source platform is genuinely free -- MIT licensed, self-hosted, no usage limits. The business model is commercial support, managed hosting, and enterprise features (SSO/SAML, audit logging, dedicated support SLAs). This is the same model as GitLab, Grafana, and Redis. The core platform is open source because we believe performance testing should be accessible to every team, and open source drives adoption and community contribution. Teams that need enterprise support or don't want to self-host have commercial options."

---

## Discovery Questions for Sales Calls

### Understanding Current State

1. "What load testing tool are you using today, and how often do you run tests?"
2. "How many of your API endpoints or services have load test coverage right now?"
3. "How long does it take your team to write a new load test scenario from scratch?"
4. "Who on your team is responsible for interpreting load test results, and how long does that typically take?"
5. "Are you running load tests in your CI/CD pipeline today? If not, what's preventing it?"

### Understanding Pain Points

6. "When was the last time a performance issue made it to production? What happened?"
7. "How do you currently compare load test results against previous runs? Is that automated or manual?"
8. "What's your current cost for load testing infrastructure, and do you have visibility into per-test costs?"
9. "How much engineering time per month goes into writing, maintaining, and analyzing load tests?"
10. "Have you tried adding performance gates to CI and had to remove them? What went wrong?"

### Understanding Requirements

11. "What's your target scale for load testing? How many concurrent virtual users do you need?"
12. "What protocols do your services use? Primarily HTTP, or also WebSocket, gRPC, or others?"
13. "Are you running on Kubernetes, AWS-native services, or something else?"
14. "How important is self-hosting vs. managed service for your team?"
15. "Do you have compliance requirements that affect how you document performance testing?"

### Qualifying and Advancing

16. "If you could run load tests on every PR with automated regression detection, how would that change your release process?"
17. "What would it be worth if you could generate test scenarios in 60 seconds instead of 2-3 days?"
18. "Who else on your team would need to be involved in evaluating a new load testing tool?"
19. "What's your timeline for making a change? Is there a specific event driving the urgency?"
20. "Would a 30-minute hands-on demo with your own API spec be useful for your evaluation?"

---

## ROI Talking Points

### Time Savings

- **Scenario creation**: AI generation reduces scenario creation from 2-3 days to under 60 seconds per API. For a team with 30 APIs, that's 60-90 engineer-days saved.
- **Result interpretation**: AI analysis reduces per-run interpretation from 2-4 hours (manual) to seconds (automated). At 20 test runs/month, that's 40-80 hours/month freed up.
- **Infrastructure setup**: Kubernetes operator or Lambda execution eliminates 30-45 minutes of setup per distributed test run.

### Cost Savings

- **Replacing commercial tools**: k6 Cloud at $0.15/VUh costs approximately $300 per 10,000 VU, 15-minute test. LTP on your Kubernetes cluster or Lambda costs your compute only (typically $2-5 for equivalent runs). At 20 runs/month: ~$6,000/month savings.
- **Replacing BlazeMeter**: Enterprise plans start at $600+/month. LTP is free for self-hosted.
- **Reducing idle infrastructure**: Serverless execution (Lambda) or operator-managed pods (Kubernetes) eliminate idle test infrastructure costs.

### Risk Reduction

- **Earlier regression detection**: CI/CD integration catches regressions at PR time vs. production. Industry data suggests a production performance incident costs 10-50x more to resolve than a pre-production detection.
- **Increased coverage**: AI scenario generation typically increases API coverage from 30-40% to 85-95%, reducing the surface area for undetected regressions.
- **Compliance documentation**: Automated test results with timestamps, baselines, and AI analysis provide audit-ready evidence for SOC 2, PCI DSS, and ISO 27001.

### Quick ROI Calculation

| Scenario | Annual Cost Without LTP | Annual Cost With LTP | Annual Savings |
|----------|------------------------|---------------------|----------------|
| **Small team (5 devs, 10 APIs)** replacing k6 Cloud | $18,000 (k6 Cloud) + 200 hrs manual work ($20K) | $2,400 (compute) + 20 hrs ($2K) | $33,600 |
| **Mid-size team (30 devs, 50 APIs)** replacing BlazeMeter | $36,000 (BlazeMeter) + 800 hrs manual work ($80K) | $6,000 (compute) + 80 hrs ($8K) | $102,000 |
| **Enterprise (100+ devs, 200 APIs)** replacing NeoLoad/LoadRunner | $150,000+ (license) + 2,000 hrs manual work ($200K) | $18,000 (compute + support) + 200 hrs ($20K) | $312,000 |

---

## Technical Proof Points

### Performance

- 10,000+ concurrent virtual users in distributed mode (Kubernetes) without metric loss
- Sub-millisecond timing instrumentation: DNS, TCP connect, TLS handshake, TTFB, content download
- HDR histogram percentile accuracy with less than 1% error at p99
- Dashboard chart load under 3 seconds for 1,000 metric buckets
- Real-time metric streaming with under 5 seconds latency

### AI Accuracy

- AI-generated scenarios from OpenAPI specs: 90%+ runnable without modification
- Bottleneck identification accuracy: 85%+ in runs with clear bottlenecks
- Regression detection false positive rate: less than 5%
- Anomaly detection covers: bimodal distributions, step changes, error bursts, sudden spikes

### Architecture

- TypeScript monorepo with 8 packages (pnpm workspace)
- Fastify 5 API server with JWT + API token authentication
- Next.js 15 web dashboard with real-time WebSocket updates
- PostgreSQL 16 with hybrid relational + JSONB storage
- Redis 7 Streams for metric transport, pub/sub for worker coordination
- Kubernetes operator in Go (kubebuilder) -- CNCF-standard approach
- Drizzle ORM for type-safe database access
- Vitest for testing (ESM-native, workspace-aware)

### Security & Compliance

- Multi-tenant architecture with organization-scoped data isolation
- RBAC with 4 role levels: owner, admin, member, viewer
- JWT + API token authentication (tokens stored as SHA-256 hashes)
- Script sandboxing prevents filesystem and unauthorized network access
- Structured logging with request correlation IDs
- 90-day detailed metric retention, 1-year summary retention, then automatic purge
- Prometheus metrics and health/readiness endpoints on all services

### Integration

- GitHub Action for CI/CD with automated PR comments
- Grafana Cloud, Datadog, Prometheus remote-write push connectors
- JSON and CSV export endpoints
- W3C Trace Context header injection for OpenTelemetry correlation
- Helm chart for full platform deployment
- Cron-based scheduled test execution
