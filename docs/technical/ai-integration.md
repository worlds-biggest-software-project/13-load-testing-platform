# AI Integration Documentation

**LoadTest Platform (LTP)** -- AI System Reference

Version: 0.1.0 | Last updated: 2026-05-12

---

## 1. AI Architecture Overview

The `@loadtest/ai` package provides two AI capabilities: **scenario generation** (creating load test scripts from source material) and **result analysis** (interpreting test outcomes with statistical and AI-powered methods).

```
                        @loadtest/ai
                             |
          +------------------+------------------+
          |                                     |
    generators/                           analyzers/
          |                                     |
    +-----+-------+                    +--------+--------+
    |     |       |                    |        |        |
 OpenAPI  HAR  Scenario           Summary  Regression  Anomaly
 Parser  Parser Generator         Analyzer  Detector   Detector
    |     |       |                    |        |        |
    v     v       v                    v        v        |
          |                            |        |        |
     prompts/                     prompts/      |        |
  scenario-gen-                  analysis-      |   (statistical,
  prompts.ts                     prompts.ts     |    no AI call)
          |                            |        |
          v                            v        v
    +-------------+              +-------------+
    | Claude API  |              | Claude API  |
    | (tool_use)  |              | (tool_use)  |
    +-------------+              +-------------+
          |                            |
          v                            v
    Zod-validated                Zod-validated
    scenario output              analysis output
```

All AI interactions use Claude's `tool_use` feature to produce structured output. The AI model is instructed to call a specific tool, and the tool's input schema defines the exact output structure. This approach provides:

- **Deterministic output structure** -- the response always matches the defined schema
- **No parsing required** -- tool input is already a JSON object
- **Schema validation** -- Zod schemas validate the tool output at runtime
- **Graceful error handling** -- if the model does not produce a tool_use block, a clear error is raised

**Default model:** `claude-sonnet-4-20250514`

---

## 2. Scenario Generation Pipeline

The scenario generation pipeline transforms source material (OpenAPI specs, HAR files, natural language) into runnable load test scripts.

### Pipeline Stages

```
[1] Source Input
     |
     +---> OpenAPI spec (.yaml/.json) --> OpenAPI Parser
     +---> HAR file (.har)            --> HAR Parser
     +---> Natural language text      --> (direct to prompt)
     |
     v
[2] Source Analysis
     |
     +---> Extract endpoints, methods, parameters, schemas
     +---> Detect security schemes (Bearer, API key, OAuth2)
     +---> Compute endpoint statistics (HAR: request counts, avg response times)
     +---> Calculate think times (HAR: inter-request gaps)
     |
     v
[3] Prompt Construction
     |
     +---> Select prompt builder (buildOpenAPIPrompt / buildHARPrompt / buildNLPrompt)
     +---> Format endpoint list with method, path, summary, body schema
     +---> Include security scheme information
     +---> Append user options (target VUs, duration, focus endpoints)
     +---> Instruct model to use the generate_load_test_script tool
     |
     v
[4] Claude API Call
     |
     +---> model: claude-sonnet-4-20250514
     +---> max_tokens: 4096
     +---> tools: [TOOL_DEFINITION]
     +---> messages: [{ role: "user", content: prompt }]
     |
     v
[5] Response Extraction
     |
     +---> Find tool_use content block in response
     +---> Extract tool input: { script_content, script_language, scenario_name,
     |                            thresholds, description }
     +---> Record token usage (prompt_tokens, completion_tokens)
     |
     v
[6] Output
     |
     +---> GenerationResult object with validated fields
     +---> Script ready for execution via CLI or API
```

### Source Parsers

#### OpenAPI Parser (`parseOpenAPISpec`)

Parses OpenAPI 3.x specifications in JSON or YAML format.

**Input:** Raw file content and format identifier

**Output:** `ParsedOpenAPI` object containing:

```typescript
type ParsedOpenAPI = {
  title: string;           // API title from info.title
  version: string;         // API version from info.version
  endpoints: ParsedEndpoint[];  // All detected endpoints
  schemas?: Record<string, Record<string, unknown>>;  // Component schemas
  securitySchemes?: Record<string, SecurityScheme>;    // Auth schemes
  globalSecurity?: Record<string, string[]>[];         // Global security
};

type ParsedEndpoint = {
  method: string;          // HTTP method (uppercase)
  path: string;            // URL path pattern
  operationId?: string;    // Operation identifier
  summary?: string;        // Human-readable summary
  parameters?: ParsedParameter[];  // Path, query, header params
  requestBody?: ParsedRequestBody; // Request body schema
  security?: Record<string, string[]>[]; // Endpoint-level security
};
```

**Circular `$ref` handling:** The parser tracks visited `$ref` paths in a `Set`. When a circular reference is detected, the parser returns the unresolved `$ref` object instead of recursing infinitely. This is bounded to a single cycle -- the first encounter resolves, the second returns the raw reference.

#### HAR Parser (`parseHAR`)

Parses HTTP Archive (HAR) 1.2 format files recorded from browser sessions.

**Input:** Raw HAR JSON content

**Output:** `ParsedHAR` object containing:

```typescript
type ParsedHAR = {
  baseUrl: string;              // Extracted from first request URL
  endpoints: ParsedHAREndpoint[];  // All request endpoints
  journey: ParsedHAREndpoint[];    // Ordered request sequence
  thinkTimes: number[];            // Inter-request gaps in seconds
  endpointStats: EndpointStats[];  // Per-endpoint aggregated statistics
};
```

**URL normalization:** The parser normalizes URLs by replacing UUIDs and numeric IDs with `{id}` placeholders to group requests by pattern:

```
/api/products/550e8400-e29b-41d4-a716-446655440000  -->  /api/products/{id}
/api/orders/12345                                    -->  /api/orders/{id}
```

**Think time extraction:** The parser calculates the time gap between consecutive requests in the HAR recording. These gaps are passed to the AI model so the generated script simulates realistic user pacing.

---

## 3. Tool Definitions for Structured Output

### Scenario Generation Tool

The `generate_load_test_script` tool definition instructs Claude to produce a complete test script:

```typescript
const TOOL_DEFINITION = {
  name: 'generate_load_test_script',
  description: 'Generate a complete, runnable load test script for the @loadtest/cli tool.',
  input_schema: {
    type: 'object',
    properties: {
      script_content: {
        type: 'string',
        description: 'The complete load test script source code.',
      },
      script_language: {
        type: 'string',
        enum: ['javascript', 'typescript', 'yaml'],
      },
      scenario_name: {
        type: 'string',
        description: 'A descriptive name for the test scenario.',
      },
      thresholds: {
        type: 'array',
        items: { type: 'string' },
        description: 'Threshold definitions (e.g. "http_req_duration{p(95)}<500").',
      },
      description: {
        type: 'string',
        description: 'Brief description of what this test does.',
      },
    },
    required: ['script_content', 'script_language', 'scenario_name',
               'thresholds', 'description'],
  },
};
```

### Analysis Tools

**Summary Analysis Tool (`analyze_load_test_summary`):**

```typescript
// Input schema produces structured findings
{
  findings: [{
    category: 'bottleneck' | 'error_pattern' | 'capacity' | 'optimization',
    severity: 'critical' | 'warning' | 'info',
    title: string,
    description: string,
    metric?: string,
    value?: number,
    recommendation?: string,
  }],
  capacity_estimate?: {
    max_safe_vus: number,
    confidence: number,       // 0.0 - 1.0
    limiting_factor: string,
  },
}
```

**Regression Analysis Tool (`analyze_regression`):**

```typescript
// Input schema produces regression verdict
{
  verdict: 'regression' | 'improvement' | 'stable',
  findings: [{
    endpoint: string,
    metric: string,
    currentValue: number,
    baselineValue: number,
    pctChange: number,
    significance: 'significant' | 'marginal' | 'not_significant',
    explanation: string,
  }],
  summary: string,
}
```

---

## 4. Prompt Engineering

### System Prompt Strategy

All prompts are user-role messages (no system prompt) that instruct the model to use a specific tool. This approach leverages Claude's strong instruction following for tool_use responses.

### OpenAPI Prompt Structure

```
Generate a load test script for the "{title}" API (v{version}).

The script must use the @loadtest/core runtime API:
- import { http, check, sleep } from '@loadtest/core';
- export const options = { stages: [...], thresholds: {...} };
- export default function() { ... }

Available endpoints:
- GET /api/products -- List all products
- POST /api/cart [body: application/json]
- POST /api/checkout [body: application/json]
...

Security schemes: bearerAuth (http/bearer)

For POST/PUT endpoints, generate realistic sample request bodies.
Include check() assertions for response status codes.
Add sleep() between requests to simulate realistic user behavior.

[Optional: Additional requirements from user options]

Use the generate_load_test_script tool to return the result.
```

### HAR Prompt Structure

```
Generate a load test script that replays the following recorded user journey.

Base URL: https://api.example.com

[Runtime API instructions]

Recorded journey (in order):
1. GET /api/products (2.1s pause after)
2. GET /api/products/{id} (0.5s pause after)
3. POST /api/cart (1.2s pause after)
...

Endpoint statistics:
- GET /api/products: 5 requests, avg 120ms
- POST /api/cart: 2 requests, avg 340ms
...

Preserve the request order and think times from the recording.
[Tool use instruction]
```

### Natural Language Prompt Structure

```
Generate a load test script based on the following description:

"simulate 500 users browsing products and checking out"

[Runtime API instructions]

Generate realistic request patterns based on the description.
Include check() assertions and sleep() for think time.
Add sensible default thresholds (p95 latency, error rate).

[Tool use instruction]
```

---

## 5. Result Analysis Pipeline

### Summary Analysis (`SummaryAnalyzer`)

The summary analyzer takes overall run metrics and per-endpoint breakdowns, sending them to Claude for interpretation:

```
Input: SummaryMetricsInput
  |
  +---> totalRequests, totalErrors, errorRate, rps
  +---> Latency: avg, p50, p90, p95, p99, max
  +---> durationSeconds, peakVus
  +---> Per-endpoint breakdown (method, urlPattern, requests, errors, avg, p95)
  |
  v
Prompt: buildSummaryPrompt(metrics)
  |
  v
Claude API (tool_use: analyze_load_test_summary)
  |
  v
Output: SummaryAnalysis
  +---> findings[]: category, severity, title, description, recommendation
  +---> capacityEstimate?: maxSafeVus, confidence, limitingFactor
  +---> tokenUsage: promptTokens, completionTokens
```

**Finding categories:**
- `bottleneck` -- endpoint or resource limiting overall performance
- `error_pattern` -- systematic error patterns (status codes, timeouts)
- `capacity` -- estimated capacity ceiling and limiting factors
- `optimization` -- specific actionable improvement suggestions

### Regression Detection (`RegressionDetector`)

Regression detection combines statistical analysis with AI interpretation:

```
Input: EndpointComparison[]
  |
  +---> For each endpoint: current vs baseline metrics
  |     (avgMs, p95Ms, errorRate, rps)
  |
  v
[Statistical Pre-processing]
  |
  +---> Welch's t-test for each endpoint
  +---> Percentage change calculation
  +---> Significance classification
  |
  v
Prompt: buildRegressionPrompt(comparisons, statisticalFindings)
  |
  v
Claude API (tool_use: analyze_regression)
  |
  v
Output: RegressionAnalysis
  +---> verdict: 'regression' | 'improvement' | 'stable'
  +---> findings[]: endpoint, metric, pctChange, significance, explanation
  +---> summary: plain-language regression summary
  +---> tokenUsage
```

---

## 6. Statistical Methods

### Welch's t-test for Regression Detection

Welch's t-test is used to determine whether the difference between current and baseline metrics is statistically significant, without assuming equal variances.

```typescript
function welchTTest(
  mean1: number, std1: number, n1: number,
  mean2: number, std2: number, n2: number,
): { tStatistic: number; significant: boolean } {
  const se1 = (std1 * std1) / n1;
  const se2 = (std2 * std2) / n2;
  const se = Math.sqrt(se1 + se2);
  if (se === 0) return { tStatistic: 0, significant: false };
  const t = (mean1 - mean2) / se;
  // Two-tailed test at alpha = 0.05 (critical value ~ 1.96 for large n)
  return { tStatistic: t, significant: Math.abs(t) > 1.96 };
}
```

**Parameters:**
- `mean1`, `std1`, `n1` -- current run statistics
- `mean2`, `std2`, `n2` -- baseline run statistics

**Interpretation:**
- `|t| > 1.96` at alpha=0.05 indicates a statistically significant difference
- The test accounts for different sample sizes and variances between runs
- False positive rate target: < 5% (matching the significance level)

### Anomaly Detection Algorithms

The `AnomalyDetector` class operates on pure statistical methods without AI API calls. It analyzes time-series metric data to detect five anomaly types:

#### Z-Score Spike Detection

Identifies individual data points that deviate significantly from the series mean.

```typescript
function detectSpikes(values: number[], threshold = 3): number[] {
  const scores = zScores(values);  // (value - mean) / stddev
  return scores.reduce((acc, z, i) => {
    if (Math.abs(z) > threshold) acc.push(i);
    return acc;
  }, []);
}
```

A z-score threshold of 3 corresponds to approximately 0.3% probability under a normal distribution. Points exceeding this threshold are flagged as spikes.

**Anomaly type:** `latency_spike` | **Severity:** `warning`

#### CUSUM Step-Change Detection

Detects sustained shifts in the metric level using a sliding window comparison.

```typescript
function detectStepChange(values: number[], windowSize = 5): number | null {
  // Compare mean of [windowSize] points before and after each candidate point
  // Flag if the difference exceeds 1.5 standard deviations of the full series
  for (let i = windowSize; i <= values.length - windowSize; i++) {
    const before = mean(values.slice(i - windowSize, i));
    const after = mean(values.slice(i, i + windowSize));
    const diff = Math.abs(after - before);
    // Track maximum difference point
  }
  // Return change point if maxDiff / overallStd > 1.5
}
```

The algorithm uses a window of 5 data points (50 seconds at 10-second buckets) to compute local averages before and after each candidate change point. A step change is detected when the difference exceeds 1.5 standard deviations.

**Anomaly type:** `step_change` | **Severity:** `critical`

#### Bimodal Distribution Detection

Identifies metrics that exhibit two distinct clusters of values, indicating inconsistent behavior (e.g., cache hits vs. cache misses).

```typescript
function detectBimodal(values: number[]): boolean {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const lowerMean = mean(sorted.slice(0, mid));
  const upperMean = mean(sorted.slice(mid));
  const overallStd = stddev(values);
  // Bimodal if separation between halves > 1.5 standard deviations
  return (upperMean - lowerMean) / overallStd > 1.5;
}
```

The algorithm splits sorted values at the median and checks if the means of the two halves are separated by more than 1.5 standard deviations. Requires at least 10 data points for reliable detection.

**Anomaly type:** `bimodal_distribution` | **Severity:** `warning`

#### Error Burst Detection

Identifies sustained periods of elevated error rates.

```typescript
function detectErrorBursts(
  errorRates: number[],
  timestamps: number[],
  burstThreshold = 0.1,  // 10% error rate
): { start: number; end: number }[] {
  // Track contiguous periods where errorRate exceeds threshold
}
```

Consecutive data points with error rates above 10% are grouped into burst windows. Each burst is reported with start and end timestamps.

**Anomaly type:** `error_burst` | **Severity:** `critical`

#### Throughput Drop Detection

A throughput drop is detected using the same z-score mechanism applied to RPS metrics. Points where throughput drops below -3 standard deviations from the mean are flagged.

**Anomaly type:** `throughput_drop` | **Severity:** `warning`

---

## 7. Rate Limiting and Error Handling

### Claude API Rate Limiting

The `ScenarioGenerator`, `SummaryAnalyzer`, and `RegressionDetector` classes each create their own Anthropic client instance. Rate limiting is handled at the application level:

- **Concurrent AI operations:** Limited to 1 per test run to prevent token waste
- **Retry policy:** The Anthropic SDK includes built-in retry with exponential backoff for 429 (rate limited) and 500+ responses
- **Timeout:** max_tokens is set to 4096 to cap response generation time

### Error Handling

```typescript
// All AI callers follow this pattern:
const response = await this.client.messages.create({
  model: this.model,
  max_tokens: 4096,
  tools: [TOOL_DEFINITION],
  messages: [{ role: 'user', content: prompt }],
});

const toolUse = response.content.find((b) => b.type === 'tool_use');
if (!toolUse || toolUse.type !== 'tool_use') {
  throw new Error(
    'AI response did not contain a tool_use block. ' +
    'The model may have refused or failed to generate output.'
  );
}
```

**Error scenarios:**

| Scenario | Behavior |
|----------|----------|
| `ANTHROPIC_API_KEY` not set | Clear error: "AI generation requires an API connection" |
| API returns 401 | Error propagated: "Invalid API key" |
| API returns 429 | Anthropic SDK retries with exponential backoff |
| API returns 500+ | Anthropic SDK retries (up to 2 attempts) |
| Model refuses to generate | Error: "AI response did not contain a tool_use block" |
| Invalid OpenAPI spec | Parser throws before AI call: "Missing or invalid openapi version field" |
| Empty HAR file | Parser throws: "Invalid HAR format: missing log.entries array" |
| Circular $ref in OpenAPI | Parser resolves to depth 1, returns raw $ref for deeper cycles |

---

## 8. Cost Estimation

AI operations consume Claude API tokens. The platform tracks token usage for cost visibility.

### Token Usage Tracking

Every AI response includes token counts that are stored in the `ai_analyses` table:

```typescript
type TokenUsage = {
  promptTokens: number;      // Input tokens (prompt + tool definition)
  completionTokens: number;  // Output tokens (tool response)
};
```

### Estimated Cost per Operation

Based on Claude Sonnet pricing (approximate, varies by model):

| Operation | Avg Prompt Tokens | Avg Completion Tokens | Est. Cost |
|-----------|------------------|----------------------|-----------|
| Scenario from OpenAPI (10 endpoints) | 800-1,200 | 500-800 | $0.005-$0.010 |
| Scenario from HAR (20 requests) | 600-1,000 | 500-800 | $0.004-$0.008 |
| Scenario from natural language | 300-500 | 500-800 | $0.003-$0.005 |
| Summary analysis | 400-800 | 400-700 | $0.003-$0.007 |
| Regression analysis | 500-1,000 | 300-600 | $0.003-$0.008 |

Anomaly detection (`AnomalyDetector`) does not call the AI API and incurs zero token cost. It runs purely statistical algorithms on time-series data.

### Cost Breakdown in Run Costs

AI costs are included in the `run_costs.breakdown` JSONB field:

```json
{
  "compute": {
    "workers": 4,
    "duration_seconds": 600,
    "cost_usd": 0.45
  },
  "ai": {
    "prompt_tokens": 1250,
    "completion_tokens": 680,
    "model": "claude-sonnet-4-20250514",
    "cost_usd": 0.008
  },
  "data_transfer": {
    "bytes_sent": 1048576,
    "bytes_received": 52428800,
    "cost_usd": 0.005
  }
}
```

---

## 9. Generation Options

Users can customize AI generation via the `GenerationOptions` type:

```typescript
type GenerationOptions = {
  language?: 'javascript' | 'typescript' | 'yaml';  // Script language
  vus?: number;           // Target VU count for generated stages
  duration?: string;      // Target duration (e.g., "5m")
  thinkTime?: number;     // Seconds between requests
  focusEndpoints?: string[];  // Generate only for these endpoints
  includeThresholds?: boolean;  // Include threshold definitions (default: true)
};
```

These options are appended to the prompt as additional requirements:

```
Additional requirements:
Target VUs: 500
Duration: 10m
Think time between requests: 2s
Focus on these endpoints: /api/checkout, /api/cart
```

### CLI Usage

```bash
# Generate from OpenAPI with options
lt scenario-gen --openapi petstore.yaml \
  --vus 500 \
  --duration 10m \
  --think-time 2 \
  --focus /api/checkout,/api/cart \
  --language typescript \
  -o checkout-test.ts

# Generate from HAR with defaults
lt scenario-gen --har recording.har -o replay-test.js

# Generate from natural language
lt scenario-gen --prompt "simulate 200 users browsing an e-commerce site" -o browse-test.js

# Dry run: see parsed endpoints without AI call
lt scenario-gen --openapi spec.yaml --dry-run
```

The `--dry-run` flag parses the source material and displays detected endpoints without making any AI API calls, allowing users to verify their input before spending tokens.
