# LoadTest Platform -- CI/CD Integration Guide

Integrate load testing into your continuous integration and delivery pipelines.
This guide covers GitHub Actions (with the included custom action), GitLab CI,
Jenkins, generic CI systems, API token management, scheduled tests, and best
practices.

---

## GitHub Actions Integration

The LoadTest Platform includes a ready-to-use GitHub Action at
`.github/actions/load-test/` that triggers a test run, polls for completion,
evaluates thresholds, and posts results as a PR comment.

### Using the Load Test Action

#### Minimal Workflow

```yaml
# .github/workflows/load-test.yml
name: Load Test

on:
  pull_request:
    branches: [main]

jobs:
  load-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run Load Test
        uses: ./.github/actions/load-test
        with:
          api-url: ${{ secrets.LOADTEST_API_URL }}
          api-token: ${{ secrets.LOADTEST_API_TOKEN }}
          scenario-id: ${{ secrets.LOADTEST_SCENARIO_ID }}
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

This triggers a load test on every pull request, waits for it to complete, and
posts results as a PR comment.

#### Full Workflow with All Options

```yaml
# .github/workflows/load-test-full.yml
name: Load Test (Full)

on:
  pull_request:
    branches: [main, staging]
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      scenario-id:
        description: "Scenario ID to run"
        required: true
      vus:
        description: "Virtual users"
        default: "50"

permissions:
  pull-requests: write
  contents: read

jobs:
  load-test:
    runs-on: ubuntu-latest
    timeout-minutes: 45

    steps:
      - uses: actions/checkout@v4

      - name: Run Load Test
        id: loadtest
        uses: ./.github/actions/load-test
        with:
          api-url: ${{ secrets.LOADTEST_API_URL }}
          api-token: ${{ secrets.LOADTEST_API_TOKEN }}
          scenario-id: ${{ inputs.scenario-id || secrets.LOADTEST_SCENARIO_ID }}
          threshold-file: thresholds/production.json
          comment-on-pr: "true"
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### Action Inputs

| Input | Required | Default | Description |
|-------|----------|---------|-------------|
| `api-url` | Yes | -- | Base URL of the LoadTest Platform API (e.g., `https://loadtest.example.com`) |
| `api-token` | Yes | -- | API token with `runs:create` and `runs:read` scopes |
| `scenario-id` | Yes | -- | ID of the scenario to execute |
| `threshold-file` | No | -- | Path to a JSON file with performance thresholds |
| `comment-on-pr` | No | `true` | Whether to post results as a PR comment |

### Threshold File Format

Create `thresholds/production.json`:

```json
{
  "p95_response_time_ms": 500,
  "p99_response_time_ms": 1000,
  "error_rate_percent": 1.0,
  "max_response_time_ms": 5000
}
```

The action exits with code 1 (failing the build) if any threshold is violated.

### PR Comment Format

When `comment-on-pr` is enabled and the workflow runs on a pull request, the
action posts a comment like this:

```markdown
## :white_check_mark: Load Test Results -- Passed

**Run ID:** `run_abc123def456`
**Scenario:** `scn_petstore_v2`
**Status:** completed

### Metrics Summary

| Metric | Value |
|--------|-------|
| Total Requests | 14,230 |
| Requests/sec | 47.43 |
| p50 Response Time | 118ms |
| p95 Response Time | 335ms |
| p99 Response Time | 505ms |
| Error Rate | 0.1% |
```

If thresholds fail, the comment includes a "Threshold Violations" section and
the check fails:

```markdown
## :x: Load Test Results -- Failed

...

### Threshold Violations

- :warning: p95 response time 620ms exceeds threshold 500ms
```

### Regression Detection

To compare against a baseline and fail on regressions, use the API directly in
a workflow step:

```yaml
      - name: Check for Regressions
        run: |
          RESULT=$(curl -s -H "Authorization: Bearer ${{ secrets.LOADTEST_API_TOKEN }}" \
            "${{ secrets.LOADTEST_API_URL }}/api/v1/runs/${RUN_ID}/regression")

          REGRESSION=$(echo "$RESULT" | jq -r '.hasRegression')
          if [ "$REGRESSION" = "true" ]; then
            echo "Performance regression detected!"
            echo "$RESULT" | jq '.findings[]'
            exit 1
          fi
```

### Secrets Management

Add the following secrets to your GitHub repository (Settings > Secrets and
variables > Actions):

| Secret | Description | Example |
|--------|-------------|---------|
| `LOADTEST_API_URL` | Platform API base URL | `https://loadtest.example.com` |
| `LOADTEST_API_TOKEN` | CI/CD API token | `lt_ci_abc123...` |
| `LOADTEST_SCENARIO_ID` | Default scenario ID | `scn_abc123` |

The `GITHUB_TOKEN` is automatically provided by GitHub Actions and is used for
posting PR comments.

---

## GitLab CI Integration

### Basic Pipeline

```yaml
# .gitlab-ci.yml
stages:
  - test
  - load-test

load_test:
  stage: load-test
  image: node:22-alpine
  variables:
    LOADTEST_API_URL: $LOADTEST_API_URL
    LOADTEST_API_TOKEN: $LOADTEST_API_TOKEN
  script:
    - npm install -g @loadtest/cli

    # Trigger and wait for the test
    - |
      RUN_ID=$(lt run-remote \
        --api-url "$LOADTEST_API_URL" \
        --api-token "$LOADTEST_API_TOKEN" \
        --scenario "$LOADTEST_SCENARIO_ID" \
        --wait \
        --json | jq -r '.id')

    - echo "Run ID: $RUN_ID"

    # Check thresholds
    - |
      lt report "$RUN_ID" \
        --api-url "$LOADTEST_API_URL" \
        --api-token "$LOADTEST_API_TOKEN" \
        --threshold-file thresholds/staging.json \
        --exit-code

  artifacts:
    when: always
    paths:
      - loadtest-report.json
    expire_in: 30 days

  rules:
    - if: $CI_MERGE_REQUEST_ID
    - if: $CI_COMMIT_BRANCH == "main"
```

### GitLab Variables

Add the following variables in GitLab (Settings > CI/CD > Variables):

- `LOADTEST_API_URL` -- Platform API URL
- `LOADTEST_API_TOKEN` -- API token (masked)
- `LOADTEST_SCENARIO_ID` -- Default scenario ID

### Collecting Artifacts

Save the test report as a GitLab artifact:

```yaml
    script:
      # ... run test ...
      - lt report "$RUN_ID" --format json > loadtest-report.json

    artifacts:
      when: always
      reports:
        performance: loadtest-report.json
      paths:
        - loadtest-report.json
```

---

## Jenkins Integration

### Declarative Pipeline

```groovy
// Jenkinsfile
pipeline {
    agent {
        docker {
            image 'node:22-alpine'
        }
    }

    environment {
        LOADTEST_API_URL     = credentials('loadtest-api-url')
        LOADTEST_API_TOKEN   = credentials('loadtest-api-token')
        LOADTEST_SCENARIO_ID = credentials('loadtest-scenario-id')
    }

    stages {
        stage('Install CLI') {
            steps {
                sh 'npm install -g @loadtest/cli'
            }
        }

        stage('Run Load Test') {
            steps {
                script {
                    def result = sh(
                        script: """
                            lt run-remote \
                              --api-url "\$LOADTEST_API_URL" \
                              --api-token "\$LOADTEST_API_TOKEN" \
                              --scenario "\$LOADTEST_SCENARIO_ID" \
                              --wait \
                              --json
                        """,
                        returnStdout: true
                    ).trim()

                    def runId = readJSON(text: result).id
                    env.RUN_ID = runId
                    echo "Load test run: ${runId}"
                }
            }
        }

        stage('Evaluate Results') {
            steps {
                sh """
                    lt report "\$RUN_ID" \
                      --api-url "\$LOADTEST_API_URL" \
                      --api-token "\$LOADTEST_API_TOKEN" \
                      --threshold-file thresholds/production.json \
                      --format json > loadtest-report.json

                    lt report "\$RUN_ID" \
                      --api-url "\$LOADTEST_API_URL" \
                      --api-token "\$LOADTEST_API_TOKEN" \
                      --threshold-file thresholds/production.json \
                      --exit-code
                """
            }
        }
    }

    post {
        always {
            archiveArtifacts artifacts: 'loadtest-report.json', fingerprint: true
        }
        failure {
            echo 'Load test failed! Check the report for details.'
        }
    }
}
```

### Jenkins Credentials

Add the following credentials in Jenkins (Manage Jenkins > Credentials):

- `loadtest-api-url` -- Secret text: Platform API URL
- `loadtest-api-token` -- Secret text: API token
- `loadtest-scenario-id` -- Secret text: Default scenario ID

---

## Generic CI Integration

For any CI system, the CLI provides all the primitives needed:

### Using the CLI

```bash
# Install
npm install -g @loadtest/cli

# Trigger a remote test and wait for completion
RUN_ID=$(lt run-remote \
  --api-url "$LOADTEST_API_URL" \
  --api-token "$LOADTEST_API_TOKEN" \
  --scenario "$SCENARIO_ID" \
  --wait \
  --timeout 30m \
  --json | jq -r '.id')

echo "Run completed: $RUN_ID"

# Evaluate thresholds (exits with code 1 on failure)
lt report "$RUN_ID" \
  --api-url "$LOADTEST_API_URL" \
  --api-token "$LOADTEST_API_TOKEN" \
  --threshold-file thresholds.json \
  --exit-code
```

### Exit Codes

| Code | Meaning |
|------|---------|
| 0 | Test passed -- all thresholds met, no regressions |
| 1 | Test failed -- threshold violation or regression detected |
| 2 | Error -- could not trigger, connect, or parse results |
| 3 | Timeout -- test did not complete within the timeout period |

### JSON Output for Custom Reporting

```bash
# Get full results as JSON
lt report "$RUN_ID" \
  --api-url "$LOADTEST_API_URL" \
  --api-token "$LOADTEST_API_TOKEN" \
  --format json > results.json

# Parse specific metrics
P95=$(jq '.summary_metrics.p95' results.json)
ERROR_RATE=$(jq '.summary_metrics.errorRate' results.json)
RPS=$(jq '.summary_metrics.rps' results.json)

echo "p95: ${P95}ms, Error rate: ${ERROR_RATE}%, RPS: ${RPS}"

# Custom threshold check
if (( $(echo "$P95 > 500" | bc -l) )); then
  echo "FAIL: p95 latency ${P95}ms exceeds 500ms threshold"
  exit 1
fi
```

### Using the REST API Directly

If you cannot install the CLI, use the API with curl:

```bash
# Trigger a test run
RUN_RESPONSE=$(curl -s -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"scenarioId\": \"$SCENARIO_ID\", \"trigger_type\": \"ci\"}" \
  "$API_URL/api/v1/runs")

RUN_ID=$(echo "$RUN_RESPONSE" | jq -r '.id')
echo "Triggered run: $RUN_ID"

# Poll for completion
while true; do
  STATUS=$(curl -s \
    -H "Authorization: Bearer $API_TOKEN" \
    "$API_URL/api/v1/runs/$RUN_ID" | jq -r '.status')

  echo "Status: $STATUS"

  case "$STATUS" in
    completed|failed|cancelled|error) break ;;
  esac

  sleep 10
done

# Get results
curl -s \
  -H "Authorization: Bearer $API_TOKEN" \
  "$API_URL/api/v1/runs/$RUN_ID" | jq '.summary_metrics'
```

---

## API Token Management

### Creating CI/CD Tokens

Create a token scoped for CI/CD usage via the dashboard or API:

**Via Dashboard:**
1. Navigate to Organization Settings > API Tokens
2. Click "Create Token"
3. Name: `ci-cd-pipeline` (or descriptive name)
4. Scopes: `runs:create`, `runs:read`, `scenarios:read`
5. Click "Generate"
6. Copy the token (shown only once)

**Via API:**

```bash
curl -X POST \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "ci-cd-pipeline",
    "scopes": ["runs:create", "runs:read", "scenarios:read"]
  }' \
  "$API_URL/api/v1/tokens"
```

Response:

```json
{
  "id": "tok_abc123",
  "name": "ci-cd-pipeline",
  "token": "lt_ci_abc123def456...",
  "scopes": ["runs:create", "runs:read", "scenarios:read"],
  "createdAt": "2026-05-12T00:00:00Z"
}
```

The token value is shown only once. Store it securely in your CI/CD system's
secrets manager.

### Token Scopes

| Scope | Allows |
|-------|--------|
| `runs:create` | Trigger new test runs |
| `runs:read` | Read run status, metrics, and reports |
| `scenarios:read` | Read scenario definitions |
| `scenarios:write` | Create and update scenarios |
| `analysis:read` | Read AI analysis results |
| `tokens:manage` | Create and revoke tokens (admin only) |

For CI/CD, the minimum required scopes are `runs:create` and `runs:read`.

### Token Rotation

Rotate tokens periodically (recommended: every 90 days):

1. Create a new token with the same scopes
2. Update the CI/CD secret with the new token
3. Verify a pipeline run succeeds with the new token
4. Revoke the old token:

```bash
curl -X DELETE \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  "$API_URL/api/v1/tokens/tok_old_id"
```

---

## Scheduling Recurring Tests

### Via the API

Create a schedule to run tests on a cron basis:

```bash
curl -X POST \
  -H "Authorization: Bearer $API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "scenarioId": "scn_abc123",
    "cron": "0 6 * * *",
    "timezone": "America/New_York",
    "enabled": true
  }' \
  "$API_URL/api/v1/schedules"
```

This runs the scenario every day at 6:00 AM Eastern.

### Via CI/CD Cron Triggers

**GitHub Actions:**

```yaml
on:
  schedule:
    - cron: '0 6 * * 1-5'  # Weekdays at 6 AM UTC
```

**GitLab CI:**

```yaml
load_test_scheduled:
  rules:
    - if: $CI_PIPELINE_SOURCE == "schedule"
```

Configure the schedule in GitLab UI: CI/CD > Schedules.

### Webhook Triggers from Deployment Pipelines

Trigger a load test after a deployment completes:

```bash
# In your deployment script, after deploy succeeds:
curl -X POST \
  -H "Authorization: Bearer $LOADTEST_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{
    \"scenarioId\": \"$SCENARIO_ID\",
    \"trigger_type\": \"webhook\",
    \"metadata\": {
      \"deployment\": \"$DEPLOY_ID\",
      \"environment\": \"staging\",
      \"version\": \"$APP_VERSION\"
    }
  }" \
  "$LOADTEST_API_URL/api/v1/runs"
```

---

## Best Practices

### Baseline Management

- Establish a performance baseline by running the same scenario 5-10 times on
  a stable build
- The platform automatically uses the most recent passing run as the baseline
  for regression detection
- Tag baseline runs: `--tags baseline=true,version=v2.0`
- Re-establish baselines after significant architecture changes

### Threshold Tuning

- Start with generous thresholds (e.g., p95 < 2000ms) and tighten over time
- Set different thresholds per environment:
  - `thresholds/staging.json` -- looser (staging may have fewer resources)
  - `thresholds/production.json` -- tighter (production SLA targets)
- Include error rate thresholds alongside latency thresholds
- Use absolute thresholds (p95 < 500ms) rather than relative ones for
  consistency

### Test Data Management in CI

- Use dedicated test data that does not affect production databases
- Create test data as part of the CI pipeline setup step
- Clean up test data after the load test completes
- Use environment-specific scenario configurations:

```yaml
      - name: Run Load Test
        uses: ./.github/actions/load-test
        with:
          api-url: ${{ secrets.LOADTEST_API_URL }}
          api-token: ${{ secrets.LOADTEST_API_TOKEN }}
          scenario-id: ${{ env.STAGING_SCENARIO_ID }}
```

### Parallelizing Tests Across Environments

Run load tests against multiple environments in parallel:

```yaml
jobs:
  load-test:
    strategy:
      matrix:
        environment: [staging, production-canary]
        include:
          - environment: staging
            scenario: scn_staging_001
            api_url_secret: LOADTEST_API_URL_STAGING
          - environment: production-canary
            scenario: scn_prod_canary_001
            api_url_secret: LOADTEST_API_URL_PROD
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Run Load Test (${{ matrix.environment }})
        uses: ./.github/actions/load-test
        with:
          api-url: ${{ secrets[matrix.api_url_secret] }}
          api-token: ${{ secrets.LOADTEST_API_TOKEN }}
          scenario-id: ${{ matrix.scenario }}
          threshold-file: thresholds/${{ matrix.environment }}.json
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### Pipeline Design Recommendations

1. **Run on PRs, not every commit.** Load tests take time; trigger them on pull
   request events rather than every push.
2. **Set a timeout.** Always configure a job timeout (30-60 minutes) to prevent
   stuck pipelines.
3. **Make load tests non-blocking initially.** When first adopting, set the
   action to `continue-on-error: true` and review results manually before
   enforcing pass/fail.
4. **Use shorter tests in CI.** A 2-5 minute test with moderate VUs catches
   most regressions. Save long-duration, high-VU tests for scheduled nightly
   runs.
5. **Cache the CLI.** In CI, cache the npm global install to speed up
   subsequent runs:

```yaml
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Cache CLI
        uses: actions/cache@v4
        with:
          path: ~/.npm
          key: loadtest-cli-${{ runner.os }}
      - run: npm install -g @loadtest/cli
```
