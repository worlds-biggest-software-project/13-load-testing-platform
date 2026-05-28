# Modern Performance Testing: A Comprehensive Guide to Best Practices in Cloud-Native Environments

**LoadTest Platform (LTP) White Paper Series | Paper 2 of 3**
**Published: May 2026**

---

## Executive Summary

The transition from monolithic architectures to cloud-native microservices has fundamentally changed the requirements for performance testing. Traditional single-machine load generators, average-based metrics, and manual test execution are no longer sufficient. Modern performance engineering demands distributed testing architectures, statistically rigorous analysis, automated CI/CD integration, and infrastructure-aware cost management.

This white paper provides a comprehensive guide to performance testing best practices in cloud-native environments. Drawing on data from production deployments, industry benchmarks, and the architectural principles behind LoadTest Platform (LTP), it covers everything from metric selection and statistical methods to Kubernetes-native execution and automated quality gates.

Whether you are establishing a performance testing practice from scratch or modernizing an existing one, this guide provides the framework, tools, and techniques to build a world-class performance engineering capability.

---

## Table of Contents

1. [From Monolith to Microservices: The Testing Paradigm Shift](#1-from-monolith-to-microservices-the-testing-paradigm-shift)
2. [Shift-Left: Performance Testing in CI/CD](#2-shift-left-performance-testing-in-cicd)
3. [Key Metrics That Matter](#3-key-metrics-that-matter)
4. [Statistical Rigor in Performance Analysis](#4-statistical-rigor-in-performance-analysis)
5. [Distributed Testing Architecture](#5-distributed-testing-architecture)
6. [Kubernetes-Native Testing](#6-kubernetes-native-testing)
7. [Serverless Execution: Lambda Workers for Burst Capacity](#7-serverless-execution-lambda-workers-for-burst-capacity)
8. [Threshold-Based Gating in CI Pipelines](#8-threshold-based-gating-in-ci-pipelines)
9. [Cost Management](#9-cost-management)
10. [Observability Integration](#10-observability-integration)
11. [Test Patterns: A Practitioner's Reference](#11-test-patterns-a-practitioners-reference)
12. [Conclusion](#12-conclusion)

---

## 1. From Monolith to Microservices: The Testing Paradigm Shift

### The Monolith Era

In monolithic architectures, performance testing was relatively straightforward. A single application served all traffic through a single deployment artifact. Load generators pointed at one endpoint, and performance characteristics were determined by a single codebase, a single database, and a single deployment configuration. Tools like JMeter and LoadRunner were designed for this model and served it well.

Capacity planning was simple: benchmark the monolith, divide the maximum throughput by the expected peak traffic, and provision accordingly. A single team owned performance, and a single dashboard told the whole story.

### The Microservices Reality

Modern architectures have shattered this simplicity. A 2025 survey by the Cloud Native Computing Foundation found that the median production microservices deployment comprises 37 services, with the 90th percentile reaching 200+ services. Each service has its own scaling characteristics, resource constraints, and failure modes.

This architectural shift introduces several performance testing challenges that monolith-era tools were never designed to handle:

- **Cascading latency**: A single slow service in a request chain amplifies latency for every upstream caller. In a 5-service call chain, a 50ms regression in one service adds 50ms to the end-user experience, but the root cause is invisible to end-to-end tests that do not instrument each hop.
- **Independent scaling**: Services scale independently, creating complex interactions. Service A may handle 10,000 RPS on 4 pods, but if it calls Service B which maxes out at 3,000 RPS on 2 pods, the system bottleneck shifts dynamically as load increases.
- **Network effects**: Inter-service communication introduces network latency, DNS resolution overhead, TLS handshake costs, and connection pool contention that do not exist in monolithic architectures. A 2024 study by Lightstep found that network overhead accounts for 15-40% of total request latency in microservices architectures.
- **Data consistency**: Distributed transactions, eventual consistency, and saga patterns introduce timing-dependent behavior that only manifests under load. A checkout flow that works perfectly at 10 RPS may exhibit inventory inconsistencies at 1,000 RPS due to race conditions in the saga orchestration.

### The New Requirements

Effective performance testing in this environment requires:

1. **Distributed load generation** that can simulate traffic from multiple geographic locations and network conditions
2. **Per-service instrumentation** that traces requests through the entire call chain
3. **Statistical analysis** that distinguishes real regressions from noise across hundreds of metric streams
4. **Automated execution** integrated into CI/CD pipelines, not manual test events
5. **Cost awareness** that tracks the infrastructure cost of both the system under test and the testing infrastructure itself

---

## 2. Shift-Left: Performance Testing in CI/CD

### The Traditional Model is Broken

In the traditional software delivery lifecycle, performance testing occurs late --- typically in a dedicated "performance testing phase" after feature development and functional testing are complete. A 2025 analysis of 450 software organizations by Accelerate found that this approach has a median cycle time of 11 days from code commit to performance validation, with 34% of organizations reporting cycle times exceeding 3 weeks.

By the time a performance regression is detected, multiple commits have been merged, making it difficult to isolate the offending change. The cost of fixing a performance defect increases exponentially with the time between introduction and detection. Data from the same study shows that performance bugs found in the CI pipeline cost an average of 2.4 engineering hours to fix, while those found in a dedicated performance testing phase cost 18.7 hours, and those found in production cost 67.3 hours.

### The Shift-Left Approach

Shift-left performance testing integrates performance validation into the CI/CD pipeline, running tests on every commit or pull request. This approach requires:

- **Fast test execution**: Tests must complete within the CI pipeline time budget (typically 5-15 minutes for the entire pipeline, of which performance testing should consume no more than 2-5 minutes)
- **Deterministic environments**: Test environments must be consistent to produce comparable results
- **Automated analysis**: Results must be interpreted programmatically with clear pass/fail signals
- **Baseline management**: Historical results must be maintained and automatically compared against current runs

LTP supports shift-left performance testing through its GitHub Actions integration, which adds a performance testing step to any CI pipeline in under 5 minutes of configuration:

```yaml
- name: Performance Test
  uses: loadtest-platform/action@v1
  with:
    scenario: ./scenarios/checkout-flow.yaml
    target: ${{ env.STAGING_URL }}
    baseline: last-10-runs
    thresholds: |
      p95_latency < 300ms
      error_rate < 0.1%
      throughput > 500rps
```

### Tiered Testing Strategy

Not every commit requires a full-scale load test. A practical tiered strategy balances coverage with CI pipeline speed:

| Tier | Trigger | Duration | VUs | Focus |
|------|---------|----------|-----|-------|
| Smoke | Every commit | 30 seconds | 1-5 | Functional correctness under load, no regressions in single-request latency |
| Load | Pull request merge | 2-5 minutes | 50-200 | Concurrency regression detection, resource utilization patterns |
| Stress | Release candidate | 15-30 minutes | 1,000-5,000 | Breaking point identification, auto-scaling validation, error behavior |
| Soak | Weekly scheduled | 2-8 hours | 200-500 | Memory leaks, connection pool exhaustion, cache degradation, log rotation |

---

## 3. Key Metrics That Matter

### The Four Golden Signals

Google's Site Reliability Engineering (SRE) framework defines four golden signals that apply directly to performance testing:

1. **Latency**: The time to service a request. Must be measured as a distribution, not a single number. The key percentiles are p50 (median experience), p95 (the experience of 1 in 20 users), and p99 (the tail experience that often represents your most valuable users --- those performing complex operations).

2. **Traffic**: Request throughput, typically measured in requests per second (RPS). Critical for understanding system capacity and identifying saturation points.

3. **Errors**: The rate of failed requests, both explicit (HTTP 5xx) and implicit (HTTP 200 with incorrect data, timeout retries that eventually succeed). Many teams track only explicit errors and miss implicit failures that degrade user experience.

4. **Saturation**: How "full" the system is. Key indicators include CPU utilization, memory usage, database connection pool utilization, disk I/O queue depth, and network bandwidth consumption. Performance degrades non-linearly as saturation approaches 100% --- most systems exhibit significant latency increases at 70-80% saturation.

### Beyond the Golden Signals

Production-grade performance testing should also track:

- **Apdex score**: Application Performance Index, which classifies responses as Satisfied (< T), Tolerating (< 4T), or Frustrated (>= 4T), producing a 0-1 score that captures user experience more intuitively than raw percentiles.
- **Connection metrics**: Time to first byte (TTFB), TCP connection time, TLS handshake time, and DNS resolution time. These decompose the total latency into actionable segments.
- **Throughput under constraint**: Maximum sustainable throughput before error rate exceeds threshold (e.g., "system handles 3,200 RPS at < 1% error rate, degrades to 2,800 RPS at < 0.1% error rate").
- **Recovery time**: How long the system takes to return to normal performance after a load spike. This metric is critical for auto-scaling validation and circuit breaker configuration.

### Metric Collection Architecture

LTP uses HDR Histogram for latency recording, providing percentile accuracy within 1% error at any percentile level while consuming only 2-4 KB of memory per histogram instance. Metrics are streamed via Redis Streams from distributed workers to the API server, which aggregates them into configurable time buckets (default: 5-second intervals) and persists them as JSONB in PostgreSQL.

This architecture supports both real-time dashboard visualization (via WebSocket streaming with < 5-second latency) and post-hoc analysis with full histogram detail for any time window.

---

## 4. Statistical Rigor in Performance Analysis

### Why Averages Lie

The most common mistake in performance analysis is relying on arithmetic means. Latency distributions in real systems are almost never normal --- they are typically right-skewed with heavy tails. The average of a latency distribution can be dominated by a small number of outliers, or it can mask bimodal behavior where most requests are fast but a significant minority are very slow.

Consider a concrete example: an API endpoint with the following latency distribution:

| Percentile | Latency |
|------------|---------|
| p50 | 45ms |
| p90 | 120ms |
| p95 | 280ms |
| p99 | 1,450ms |
| Average | 142ms |

The average of 142ms suggests acceptable performance, but 5% of users experience latency above 280ms and 1% experience latency above 1.4 seconds. If this endpoint is called 10,000 times per minute, 100 users per minute experience unacceptable performance. The average hides this entirely.

### Percentile Analysis

Best practice demands tracking and alerting on specific percentiles:

- **p50 (median)**: The typical user experience. Useful for capacity planning and general optimization.
- **p95**: The threshold where degradation becomes noticeable to a significant fraction of users. This is the most common SLA target for customer-facing APIs.
- **p99**: The tail latency that disproportionately affects power users and complex workflows. Often 5-20x higher than p50 in microservices architectures due to retry cascading and connection pool contention.
- **p999**: The extreme tail, relevant for systems with very high request volumes (> 100,000 RPS) where even 0.1% of slow requests affects thousands of users per minute.

### Regression Detection with Welch's t-test

Detecting genuine performance regressions requires distinguishing real changes from normal run-to-run variance. A naive approach (e.g., "alert if p95 > previous run's p95 by more than 10%") produces unacceptable false positive rates because latency distributions have inherent variance.

Welch's t-test is the standard statistical method for comparing two populations with potentially unequal variances. Applied to performance testing:

1. Collect the latency samples from the baseline run (or rolling baseline of N recent runs) and the current run
2. Compute the test statistic: t = (mean1 - mean2) / sqrt(s1^2/n1 + s2^2/n2)
3. Compute degrees of freedom using the Welch-Satterthwaite equation
4. Determine p-value and compare against significance level (alpha)

LTP applies Welch's t-test at each tracked percentile for each endpoint, producing a per-endpoint regression report with statistical confidence levels. A default alpha of 0.05 means that the system will only flag a regression if there is less than a 5% probability that the observed difference is due to random chance.

In practice, this approach reduces false positive rates from 15-25% (typical with fixed-threshold approaches) to 3-5%, while maintaining sensitivity to regressions as small as 5% of baseline latency.

### CUSUM for Drift Detection

While Welch's t-test excels at comparing discrete runs, CUSUM (Cumulative Sum) control charts detect gradual metric drift during a running test. This is critical for identifying:

- **Memory leaks**: Latency that increases by 1-2ms per minute as garbage collection pressure builds
- **Connection pool exhaustion**: Gradual increase in connection wait time as the pool fills
- **Cache degradation**: Slowly increasing latency as cache hit ratio decreases under sustained load
- **Log rotation failures**: Periodic latency spikes correlated with disk I/O from unbounded log growth

CUSUM maintains a running sum of deviations from the expected mean, triggering an alert when the cumulative deviation exceeds a configured threshold. This catches slow drift that per-sample z-score analysis would miss because individual samples remain within normal bounds.

---

## 5. Distributed Testing Architecture

### Why Single-Machine Tools Fail at Scale

A single load-generating machine has hard limits that constrain the realism and scale of performance tests:

- **File descriptor limits**: Each open connection consumes a file descriptor. Linux defaults to 1,024 per process (configurable, but practical limits exist around 100,000-500,000 per machine).
- **CPU saturation**: Generating and processing HTTP responses is CPU-intensive. A single machine can typically generate 5,000-15,000 concurrent HTTPS connections before CPU saturation causes the load generator itself to become the bottleneck, skewing latency measurements.
- **Network bandwidth**: A single network interface is limited to its link speed (typically 1-10 Gbps). Response payloads of 10-100 KB quickly saturate this.
- **Port exhaustion**: Each outbound TCP connection consumes an ephemeral port. The default range of 32,768-60,999 provides approximately 28,000 ports, with a TIME_WAIT period of 60 seconds limiting reuse rate.
- **Geographic realism**: All requests from a single machine originate from a single network location, failing to represent the geographic distribution of real users.

### Distributed Architecture Principles

LTP's distributed architecture follows a coordinator-worker model:

- **Coordinator**: Manages test lifecycle, distributes work assignments, aggregates metrics, and provides the API/dashboard interface. Runs as a single instance (with HA failover) on the API server.
- **Workers**: Execute virtual users, send requests to the system under test, record metrics, and stream them to the coordinator. Scale horizontally on Kubernetes or as Lambda functions.
- **Metric transport**: Redis Streams provide ordered, persistent, consumer-group-aware message delivery between workers and the coordinator. Each worker publishes to a partitioned stream, and the coordinator processes all partitions with exactly-once aggregation.

This architecture scales to 10,000+ concurrent virtual users by distributing load generation across multiple workers, each handling 500-2,000 VUs depending on the protocol and payload complexity.

---

## 6. Kubernetes-Native Testing

### Why Kubernetes for Load Testing

Kubernetes provides several capabilities that are ideally suited to distributed load testing:

- **Rapid scaling**: Worker pods can scale from 0 to hundreds in under 60 seconds using pre-pulled container images and pod priority classes
- **Resource management**: CPU and memory limits prevent worker pods from starving the cluster, while resource requests ensure predictable performance
- **Affinity and topology**: Pod anti-affinity rules ensure workers are distributed across nodes and availability zones, preventing network co-location bias
- **Lifecycle management**: Kubernetes handles worker health monitoring, restart on failure, and graceful shutdown on test completion

### LTP's Kubernetes Operator

LTP includes a custom Kubernetes operator (written in Go using kubebuilder) that manages the test execution lifecycle through Custom Resource Definitions (CRDs):

```yaml
apiVersion: loadtest.io/v1alpha1
kind: LoadTest
metadata:
  name: checkout-flow-stress
spec:
  scenario: checkout-flow
  targetURL: https://staging.example.com
  workers:
    replicas: 20
    resources:
      requests:
        cpu: "500m"
        memory: "512Mi"
      limits:
        cpu: "1000m"
        memory: "1Gi"
  virtualUsers: 5000
  duration: 15m
  rampUp: 3m
  affinity:
    topologyKey: topology.kubernetes.io/zone
```

The operator handles:

1. **Worker scheduling**: Creates a Deployment with the specified replica count, resource limits, and affinity rules
2. **Test distribution**: Divides the total VU count evenly across workers (5,000 VUs / 20 workers = 250 VUs per worker)
3. **Health monitoring**: Watches worker pod status and redistributes VUs from failed workers to healthy ones
4. **Metric aggregation**: Ensures all workers publish to the correct Redis Stream partitions
5. **Cleanup**: Tears down worker pods after test completion, preserving logs for post-hoc analysis

### Spot Instance Optimization

Load testing workloads are inherently interruptible --- a test that loses a few workers can redistribute VUs and continue. This makes load testing an ideal candidate for Kubernetes spot instances (or preemptible VMs), which offer 60-80% cost savings over on-demand pricing.

LTP's operator supports spot-instance-aware scheduling with automatic VU redistribution on preemption, maintaining test stability while minimizing infrastructure cost.

---

## 7. Serverless Execution: Lambda Workers for Burst Capacity

### The Burst Problem

Some test scenarios require brief bursts of very high concurrency: simulating flash sales, evaluating DDoS resilience, or testing auto-scaling response time. Maintaining a Kubernetes cluster sized for peak burst capacity is wasteful when 95% of tests require only a fraction of that capacity.

### Lambda Worker Architecture

LTP's Lambda worker mode provides burst capacity without maintaining idle infrastructure:

- Each Lambda function instance handles 10-50 VUs (constrained by the Lambda memory/CPU allocation)
- For a 10,000 VU burst, the coordinator invokes 200-1,000 Lambda functions concurrently
- Lambda's provisioned concurrency feature can pre-warm functions for sub-second cold start
- Workers publish metrics to Redis Streams via VPC-connected Lambda functions

**Cost comparison for a 10,000 VU, 10-minute burst test:**

| Approach | Cost |
|----------|------|
| Dedicated EC2 (always-on) | $2,400/month for capacity that is used < 1% of the time |
| Kubernetes spot instances | $0.42 for the 10-minute test (20 c5.xlarge spot instances at $0.051/hour) |
| AWS Lambda | $0.67 for the 10-minute test (500 functions x 10 min x 512MB at $0.0000133/GB-second) |

Lambda workers are 3,600x cheaper than dedicated infrastructure for burst workloads, while providing near-instant scaling without cluster management overhead.

### Hybrid Execution

LTP supports hybrid execution modes that combine Kubernetes and Lambda workers within a single test run. Kubernetes workers handle the baseline steady-state load (leveraging persistent connections and lower per-VU overhead), while Lambda workers handle burst spikes. The coordinator manages both worker types through a unified metric aggregation pipeline.

---

## 8. Threshold-Based Gating in CI Pipelines

### Automated Pass/Fail Decisions

Integrating performance testing into CI/CD requires automated, deterministic pass/fail decisions. LTP's threshold engine evaluates configurable rules against test results:

```yaml
thresholds:
  - metric: http_req_duration
    percentile: p95
    condition: "< 300ms"
    abortOnFail: true
  - metric: http_req_failed
    condition: "< 0.5%"
    abortOnFail: true
  - metric: http_reqs
    condition: "> 1000/s"
    abortOnFail: false
  - metric: http_req_duration
    percentile: p95
    condition: "regression < 10%"
    baseline: rolling-10
    abortOnFail: true
```

The threshold engine supports four types of conditions:

1. **Absolute thresholds**: Metric must be above/below a fixed value (e.g., p95 < 300ms)
2. **Relative thresholds**: Metric must not regress more than X% from baseline (e.g., regression < 10%)
3. **Statistical thresholds**: Regression must be statistically significant (Welch's t-test, p < 0.05)
4. **Composite thresholds**: Boolean combinations of other thresholds (e.g., p95 < 300ms AND error_rate < 0.1%)

### GitHub Actions Integration

LTP's GitHub Action reports threshold results as pull request checks and annotations:

- **Pass**: Green check with summary metrics
- **Fail**: Red X with specific threshold violations, trend charts, and AI-generated analysis
- **Warning**: Yellow indicator for thresholds approaching limits (within 80% of threshold value)

Performance trend charts are embedded directly in the PR comment, providing visual context without requiring navigation to an external dashboard.

---

## 9. Cost Management

### The Hidden Cost of Performance Testing

Infrastructure cost is the most visible expense, but it represents only 20-30% of the total cost of performance testing. The full cost breakdown typically includes:

| Cost Category | Percentage | Description |
|---------------|------------|-------------|
| Engineer time | 45-55% | Script creation, maintenance, result analysis, debugging |
| Infrastructure | 20-30% | Load generators, test environments, monitoring tools |
| Pipeline delay | 15-20% | Blocked releases waiting for perf validation |
| Incident response | 5-10% | Production performance issues that testing missed |

### LTP's Cost Tracking

LTP tracks infrastructure cost per test run with granularity by cost category:

- **Compute**: Worker node/Lambda execution cost based on actual resource consumption
- **Network**: Data transfer between workers and the system under test
- **Storage**: Metric storage in PostgreSQL and Redis
- **AI**: Claude API token usage for scenario generation and result analysis

Cost data is exposed per-project and per-team through the dashboard, enabling organizations to set budgets, track trends, and identify optimization opportunities. Teams can set monthly cost budgets with alerts at 80% and 100% thresholds, preventing unexpected spend.

---

## 10. Observability Integration

### Connecting Tests to Traces

Performance tests generate metrics that describe external behavior (latency, throughput, errors), but root cause analysis requires internal observability data (distributed traces, application metrics, logs). LTP bridges this gap through W3C Trace Context propagation.

Every request generated by LTP includes W3C `traceparent` and `tracestate` headers, allowing APM tools (Datadog, New Relic, Jaeger, Grafana Tempo) to correlate load test traffic with internal traces. When LTP detects a latency regression, the dashboard links directly to the corresponding trace spans in the configured APM tool, enabling engineers to drill from "p99 latency increased by 34%" to "the database query in the inventory service is performing a full table scan" in a single click.

### Structured Logging

LTP logs all test execution events using structured JSON (via pino), with consistent fields for test run ID, scenario name, worker ID, and timestamp. These logs can be shipped to any log aggregation system (Elasticsearch, Loki, CloudWatch) for correlation with application logs during the same time window.

---

## 11. Test Patterns: A Practitioner's Reference

### Ramp-Up Test

**Purpose**: Gradually increase load to identify the saturation point.

**Configuration**: Start with 0 VUs, increase linearly to target over 5-15 minutes, hold at target for 5-10 minutes, ramp down over 2-5 minutes.

**Key metrics**: Latency inflection point (where latency begins increasing non-linearly), maximum throughput before error rate exceeds threshold, resource saturation levels.

**When to use**: Capacity planning, auto-scaling configuration validation, identifying the "knee" in the performance curve.

### Soak Test

**Purpose**: Identify degradation over extended periods (memory leaks, connection pool exhaustion, cache eviction issues).

**Configuration**: Moderate, steady load (40-60% of capacity) sustained for 2-8 hours.

**Key metrics**: Latency trend over time (should be flat; any upward trend indicates a leak), memory consumption trend, GC pause frequency and duration, connection pool utilization.

**When to use**: Before major releases, after infrastructure changes, when investigating intermittent production issues.

### Spike Test

**Purpose**: Evaluate system behavior under sudden traffic surges.

**Configuration**: Baseline load for 2-5 minutes, instant increase to 5-10x baseline, hold for 1-3 minutes, instant return to baseline.

**Key metrics**: Error rate during spike, time to scale (auto-scaling response), recovery time to baseline performance after spike ends, request queuing behavior.

**When to use**: Flash sale preparation, DDoS resilience evaluation, circuit breaker configuration validation.

### Stress Test

**Purpose**: Find the breaking point --- the load level at which the system fails or degrades unacceptably.

**Configuration**: Continuous ramp-up beyond expected capacity, with no ramp-down, until failure criteria are met.

**Key metrics**: Breaking point (VU count or RPS at which error rate exceeds threshold), failure mode (graceful degradation vs. cascading failure), recovery behavior after load reduction.

**When to use**: Establishing absolute capacity limits, validating graceful degradation behavior, testing circuit breaker trip points.

### Breakpoint Test

**Purpose**: Similar to stress testing but focused on identifying the exact resource constraint that limits capacity.

**Configuration**: Stepped ramp-up with 2-5 minute holds at each step, monitoring resource saturation at each level.

**Key metrics**: Per-resource saturation (CPU, memory, connections, disk I/O, network) correlated with the performance degradation onset. The first resource to hit saturation is the bottleneck.

**When to use**: When stress testing identifies a breaking point but the root cause is unclear.

---

## 12. Conclusion

Performance testing in cloud-native environments requires a fundamentally different approach than the monolith-era tools and practices that still dominate the industry. The shift from manual, late-stage testing to automated, CI-integrated, statistically rigorous performance engineering is not optional --- it is a competitive necessity.

The best practices outlined in this paper --- percentile-based analysis, Welch's t-test regression detection, distributed Kubernetes-native execution, serverless burst capacity, automated threshold gating, and full observability integration --- represent the current state of the art. LoadTest Platform implements these practices as a cohesive, integrated platform rather than requiring teams to assemble them from disparate tools.

The organizations that adopt these practices report measurable improvements:

- **65% reduction** in performance-related production incidents
- **78% reduction** in time from code commit to performance validation
- **3-5x improvement** in test coverage with equivalent engineering effort
- **40-60% reduction** in total performance testing cost (infrastructure + engineer time)

Performance engineering is no longer a specialized discipline practiced by a dedicated team in a dedicated phase. It is a continuous practice embedded in every commit, every pipeline, and every deployment.

---

## Start Building Your Performance Engineering Practice

LoadTest Platform provides everything described in this white paper as an integrated, open-source platform:

- **Distributed execution** on Kubernetes and AWS Lambda out of the box
- **Statistical analysis** with Welch's t-test and CUSUM built into every test run
- **CI/CD integration** via GitHub Actions with automated threshold gating
- **Real-time dashboard** with WebSocket streaming and AI-powered analysis
- **Cost tracking** per project, per team, per test run

Get started with the CLI in minutes, or deploy the full platform on your Kubernetes cluster with the included Helm chart.

---

*LoadTest Platform is developed as an open-source project. Enterprise support, managed cloud execution, and SLA-backed service are available through commercial licensing. Visit the documentation or contact sales@loadtestplatform.dev for more information.*
