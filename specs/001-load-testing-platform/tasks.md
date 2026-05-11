# Tasks: AI-Powered Load Testing Platform

**Input**: Design documents from `specs/001-load-testing-platform/`
**Prerequisites**: plan.md (required), spec.md (required), research.md, data-model.md, contracts/

**Tests**: Included per constitution Principle II (Test-Driven Development). Named test scenarios are written before implementation.

**Organization**: Tasks grouped by user story for independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US6)
- Include exact file paths in descriptions

---

## Phase 1: Setup

**Purpose**: Initialize monorepo scaffold, build configuration, and development environment.

- [x] T001 Initialize pnpm workspace with `pnpm-workspace.yaml` listing `packages/*`
- [x] T002 Create `tsconfig.base.json` with strict mode, ES2022 target, bundler module resolution, and path aliases for `@loadtest/*`
- [x] T003 [P] Create `packages/core/package.json` and `packages/core/tsconfig.json` extending base
- [x] T004 [P] Create `packages/engine/package.json` and `packages/engine/tsconfig.json` extending base
- [x] T005 [P] Create `packages/cli/package.json` and `packages/cli/tsconfig.json` extending base
- [x] T006 [P] Create `packages/api/package.json` and `packages/api/tsconfig.json` extending base
- [x] T007 [P] Create `packages/web/package.json` and `packages/web/tsconfig.json` extending base with Next.js config
- [x] T008 [P] Create `packages/ai/package.json` and `packages/ai/tsconfig.json` extending base
- [x] T009 [P] Create `packages/db/package.json` and `packages/db/tsconfig.json` extending base
- [x] T010 Create `vitest.workspace.ts` discovering all `packages/*/vitest.config.ts`
- [x] T011 [P] Create ESLint 9 flat config at `eslint.config.js` with TypeScript and Prettier integration
- [x] T012 [P] Create `.prettierrc` with project formatting rules
- [x] T013 Create `docker/docker-compose.yml` with PostgreSQL 16, Redis 7, and Jaeger services
- [x] T014 Add root `package.json` with workspace scripts: `build`, `test`, `lint`, `typecheck`, `format`, `dev`
- [x] T015 Add placeholder `src/index.ts` and `vitest.config.ts` in each package with a passing smoke test
- [x] T016 Verify `pnpm install && pnpm build && pnpm test && pnpm lint && pnpm typecheck` all succeed

**Checkpoint**: Monorepo builds, lints, type-checks, and runs placeholder tests across all packages.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core domain types, database schema, and shared infrastructure that ALL user stories depend on.

**CRITICAL**: No user story work can begin until this phase is complete.

- [x] T017 [P] Define `Scenario` types (`ScriptLanguage`, `Protocol`, `SourceType`, `Scenario`, `ScenarioGenerationInfo`) in `packages/core/src/types/scenario.ts`
- [x] T018 [P] Define `TestRun` types (`TestRunStatus`, `ExecutionMode`, `TriggerType`, `TestRun`, `SummaryMetrics`) in `packages/core/src/types/test-run.ts`
- [x] T019 [P] Define `MetricBucket` type in `packages/core/src/types/metrics.ts`
- [x] T020 [P] Define `Threshold` types (`Aggregation`, `ThresholdOperator`, `Threshold`, `ThresholdResult`) in `packages/core/src/types/threshold.ts`
- [x] T021 [P] Define `Worker` types (`WorkerStatus`, `Worker`, `ResourceUsage`) in `packages/core/src/types/worker.ts`
- [x] T022 [P] Define `AIAnalysis` types (`AnalysisType`, `FindingType`, `Severity`, `AIAnalysis`, `AIFinding`) in `packages/core/src/types/ai-analysis.ts`
- [x] T023 [P] Define `TraceSample` type in `packages/core/src/types/trace.ts`
- [x] T024 [P] Define `Organization`, `User`, `OrganizationMember` types in `packages/core/src/types/identity.ts`
- [x] T025 [P] Define `Project`, `Environment` types in `packages/core/src/types/project.ts`
- [x] T026 [P] Define `Schedule`, `ApiToken`, `RunCost` types in `packages/core/src/types/operations.ts`
- [x] T027 Create barrel export at `packages/core/src/index.ts` re-exporting all types
- [x] T028 [P] Create Zod validation schemas matching all core types in `packages/core/src/schemas/`
- [x] T029 [P] Write type-level tests verifying Zod schemas match TypeScript types in `packages/core/src/schemas/__tests__/schema-sync.test.ts`
- [x] T030 Implement Drizzle schema for `organizations`, `users`, `organization_members` tables in `packages/db/src/schema/identity.ts`
- [x] T031 [P] Implement Drizzle schema for `projects`, `environments` tables in `packages/db/src/schema/projects.ts`
- [x] T032 [P] Implement Drizzle schema for `scenarios`, `scenario_sources` tables in `packages/db/src/schema/scenarios.ts`
- [x] T033 [P] Implement Drizzle schema for `test_runs`, `workers` tables in `packages/db/src/schema/test-runs.ts`
- [x] T034 [P] Implement Drizzle schema for `metric_buckets` table in `packages/db/src/schema/metrics.ts`
- [x] T035 [P] Implement Drizzle schema for `thresholds`, `threshold_results` tables in `packages/db/src/schema/thresholds.ts`
- [x] T036 [P] Implement Drizzle schema for `trace_samples` table in `packages/db/src/schema/traces.ts`
- [x] T037 [P] Implement Drizzle schema for `ai_analyses` table in `packages/db/src/schema/ai-analyses.ts`
- [x] T038 [P] Implement Drizzle schema for `schedules`, `api_tokens` tables in `packages/db/src/schema/operations.ts`
- [x] T039 [P] Implement Drizzle schema for `run_costs` table in `packages/db/src/schema/costs.ts`
- [x] T040 Create barrel export at `packages/db/src/schema/index.ts` and database connection helper in `packages/db/src/index.ts`
- [x] T041 Generate Drizzle migration files from schema definitions in `packages/db/src/migrations/`
- [x] T042 Write database migration tests: migrate up, verify tables exist, migrate down, verify cleanup in `packages/db/src/__tests__/migrations.test.ts`
- [x] T043 [P] Create seed data script with sample org, user, project, scenario, and test run in `packages/db/seeds/dev-seed.ts`
- [x] T044 [P] Write foreign key constraint tests verifying referential integrity in `packages/db/src/__tests__/constraints.test.ts`
- [x] T045 Add `db:migrate`, `db:migrate:down`, `db:seed`, `db:studio` scripts to `packages/db/package.json`
- [x] T046 Verify `docker compose up -d && pnpm db:migrate && pnpm db:seed` succeeds end-to-end

**Checkpoint**: All 17 tables created with migrations, types compile, Zod schemas validate. Foundation ready.

---

## Phase 3: User Story 1 — Run a Local Load Test from the CLI (Priority: P1)

**Goal**: A user writes a test script and runs it locally with real-time terminal output and pass/fail thresholds.

**Independent Test**: `load-test run script.js --vus 50 --duration 30s` produces live metrics and a summary report.

### Tests for User Story 1

- [ ] T047 [P] [US1] Write VU ramp-up test (0→100 VUs over 10s) in `packages/engine/src/runner/__tests__/vu-manager.test.ts`
- [ ] T048 [P] [US1] Write VU ramp-down test (100→0 VUs, no iterations after drain) in `packages/engine/src/runner/__tests__/vu-manager.test.ts`
- [ ] T049 [P] [US1] Write multi-stage VU test (ramp-up, sustain, ramp-down) in `packages/engine/src/runner/__tests__/vu-manager.test.ts`
- [ ] T050 [P] [US1] Write VU graceful-stop test (active iterations complete within timeout) in `packages/engine/src/runner/__tests__/vu-manager.test.ts`
- [ ] T051 [P] [US1] Write VU error-isolation test (one VU exception doesn't affect others) in `packages/engine/src/runner/__tests__/vu-manager.test.ts`
- [ ] T052 [P] [US1] Write HTTP GET/POST/timings/timeout/redirect tests in `packages/engine/src/protocols/__tests__/http.test.ts`
- [ ] T053 [P] [US1] Write metric percentile accuracy test (1000 samples, < 1% error) in `packages/engine/src/metrics/__tests__/collector.test.ts`
- [ ] T054 [P] [US1] Write metric bucket aggregation test (25s → 2 complete + 1 partial bucket) in `packages/engine/src/metrics/__tests__/collector.test.ts`
- [ ] T055 [P] [US1] Write metric endpoint separation test (/products vs /checkout) in `packages/engine/src/metrics/__tests__/collector.test.ts`
- [ ] T056 [P] [US1] Write test runner simple-script test (5s, 10 VUs → valid TestResult) in `packages/engine/src/runner/__tests__/test-runner.test.ts`
- [ ] T057 [P] [US1] Write test runner threshold pass/fail tests in `packages/engine/src/runner/__tests__/test-runner.test.ts`
- [ ] T058 [P] [US1] Write test runner abort test (stops within 5s, partial results) in `packages/engine/src/runner/__tests__/test-runner.test.ts`
- [ ] T059 [P] [US1] Write CLI run command parsing tests (--stage, --threshold, --env, --out) in `packages/cli/src/commands/__tests__/run.test.ts`
- [ ] T060 [P] [US1] Write CLI exit code tests (0 on pass, 99 on threshold fail) in `packages/cli/src/commands/__tests__/run.test.ts`

### Implementation for User Story 1

- [ ] T061 [US1] Implement HDR histogram wrapper in `packages/engine/src/metrics/hdr-histogram.ts`
- [ ] T062 [US1] Implement `MetricCollector` with bucket aggregation and percentile computation in `packages/engine/src/metrics/collector.ts`
- [ ] T063 [US1] Implement `HTTPClient` with undici for HTTP/1.1 and native `http2` module in `packages/engine/src/protocols/http.ts`
- [ ] T064 [US1] Implement `HTTPTimings` instrumentation via undici diagnostics channel in `packages/engine/src/protocols/http.ts`
- [ ] T065 [US1] Implement `VUManager` with linear interpolation ramp, spawn/drain, event emission in `packages/engine/src/runner/vu-manager.ts`
- [ ] T066 [US1] Implement `VUInstance` async iteration loop (execute default function, think time, counter) in `packages/engine/src/runner/vu-instance.ts`
- [ ] T067 [US1] Implement script sandbox using `vm.Module` with whitelisted `@loadtest/core` API in `packages/engine/src/runner/script-sandbox.ts`
- [ ] T068 [US1] Implement `TestRunner` orchestrating VUManager + MetricCollector + ThresholdEvaluator in `packages/engine/src/runner/test-runner.ts`
- [ ] T069 [US1] Implement threshold evaluator (parse threshold syntax, evaluate against summary) in `packages/engine/src/runner/threshold-evaluator.ts`
- [ ] T070 [US1] Implement `http`, `check`, `sleep` runtime API exports in `packages/core/src/runtime/index.ts`
- [ ] T071 [US1] Implement CLI `run` command with option parsing (commander.js) in `packages/cli/src/commands/run.ts`
- [ ] T072 [US1] Implement terminal output formatter (live-updating metrics table) in `packages/cli/src/output/terminal-formatter.ts`
- [ ] T073 [US1] Implement JSON and CSV output formatters in `packages/cli/src/output/json-formatter.ts` and `packages/cli/src/output/csv-formatter.ts`
- [ ] T074 [US1] Implement CLI entry point with `run` command registration in `packages/cli/src/index.ts`
- [ ] T075 [US1] End-to-end integration test: run a script against a local HTTP server, verify metrics output in `packages/cli/src/__tests__/e2e-run.test.ts`

**Checkpoint**: `load-test run script.js --vus 50 --duration 30s` works locally with real-time output, thresholds, and exit codes.

---

## Phase 4: User Story 2 — Generate Test Scenarios with AI (Priority: P2)

**Goal**: Users generate runnable load test scripts from OpenAPI specs, HAR files, or natural language prompts.

**Independent Test**: `load-test scenario-gen --openapi petstore.yaml -o test.js` produces a valid, runnable script.

### Tests for User Story 2

- [ ] T076 [P] [US2] Write OpenAPI parser tests (JSON, YAML, $ref resolution, security schemes, invalid spec) in `packages/ai/src/generators/__tests__/openapi-parser.test.ts`
- [ ] T077 [P] [US2] Write HAR parser tests (URL normalization, think times, journey detection, endpoint stats) in `packages/ai/src/generators/__tests__/har-parser.test.ts`
- [ ] T078 [P] [US2] Write scenario generator tests (OpenAPI→script, HAR→script, NL→script, includes thresholds/checks) in `packages/ai/src/generators/__tests__/scenario-generator.test.ts`
- [ ] T079 [P] [US2] Write CLI scenario-gen tests (--openapi, --har, --prompt, --dry-run, stdout default) in `packages/cli/src/commands/__tests__/scenario-gen.test.ts`

### Implementation for User Story 2

- [ ] T080 [US2] Implement OpenAPI 3.x parser (JSON/YAML, $ref resolution, endpoint/schema/security extraction) in `packages/ai/src/generators/openapi-parser.ts`
- [ ] T081 [US2] Implement HAR parser (URL normalization, UUID/numeric ID detection, think time computation, journey grouping) in `packages/ai/src/generators/har-parser.ts`
- [ ] T082 [US2] Implement `ScenarioGenerator` with Claude API `tool_use` for structured script output in `packages/ai/src/generators/scenario-generator.ts`
- [ ] T083 [US2] Create prompt templates for OpenAPI, HAR, and NL generation sources in `packages/ai/src/prompts/scenario-gen-prompts.ts`
- [ ] T084 [US2] Implement CLI `scenario-gen` command with --openapi, --har, --prompt, --dry-run options in `packages/cli/src/commands/scenario-gen.ts`
- [ ] T085 [US2] Register `scenario-gen` command in CLI entry point `packages/cli/src/index.ts`
- [ ] T086 [US2] End-to-end test: generate script from bundled petstore OpenAPI spec and verify it parses without errors in `packages/ai/src/__tests__/e2e-generation.test.ts`

**Checkpoint**: All three generation sources produce runnable scripts. `--dry-run` shows parsed endpoints without AI calls.

---

## Phase 5: User Story 3 — View Results and AI Analysis in a Web Dashboard (Priority: P3)

**Goal**: Users view test results with real-time charts, AI analysis summaries, and comparison views in a web dashboard.

**Independent Test**: Complete a test run, open the dashboard, verify charts render and AI analysis produces findings.

### Tests for User Story 3

- [ ] T087 [P] [US3] Write API auth tests (register, login, invalid creds, token auth, tenant isolation) in `packages/api/src/__tests__/auth.test.ts`
- [ ] T088 [P] [US3] Write API test-run CRUD tests (create, list, filter, detail, delete) in `packages/api/src/__tests__/runs.test.ts`
- [ ] T089 [P] [US3] Write API scenario CRUD tests (create, update version, delete with runs → 409) in `packages/api/src/__tests__/scenarios.test.ts`
- [ ] T090 [P] [US3] Write API metric ingestion + query tests in `packages/api/src/__tests__/metrics.test.ts`
- [ ] T091 [P] [US3] Write API comparison tests (regression/improvement/stable, missing endpoints) in `packages/api/src/__tests__/compare.test.ts`
- [ ] T092 [P] [US3] Write AI summary analyzer tests (bottleneck detection, severity, capacity estimate) in `packages/ai/src/analyzers/__tests__/summary-analyzer.test.ts`
- [ ] T093 [P] [US3] Write AI regression detector tests (significance, multiple endpoints, explanation) in `packages/ai/src/analyzers/__tests__/regression-detector.test.ts`
- [ ] T094 [P] [US3] Write anomaly detector tests (bimodal, spike, step-change, error-burst, clean data) in `packages/ai/src/analyzers/__tests__/anomaly-detector.test.ts`

### Implementation for User Story 3

#### API Server

- [ ] T095 [US3] Implement Fastify server builder with plugin registration in `packages/api/src/server.ts`
- [ ] T096 [US3] Implement JWT auth middleware (verify, extract userId/orgId/role) in `packages/api/src/middleware/auth.ts`
- [ ] T097 [US3] Implement tenant isolation query wrapper (`withTenant`) in `packages/api/src/middleware/tenant.ts`
- [ ] T098 [US3] Implement rate limiting middleware (100/min per token, 1000/min per org) in `packages/api/src/middleware/rate-limit.ts`
- [ ] T099 [US3] Implement auth routes (register, login, token create) in `packages/api/src/routes/auth.ts`
- [ ] T100 [US3] Implement project CRUD routes in `packages/api/src/routes/projects.ts`
- [ ] T101 [US3] Implement scenario CRUD routes with version management in `packages/api/src/routes/scenarios.ts`
- [ ] T102 [US3] Implement test-run CRUD routes with metric ingestion in `packages/api/src/routes/runs.ts`
- [ ] T103 [US3] Implement metric query and export routes (JSON/CSV) in `packages/api/src/routes/metrics.ts`
- [ ] T104 [US3] Implement comparison route with baseline auto-selection (most recent passing run) in `packages/api/src/routes/compare.ts`
- [ ] T105 [US3] Implement WebSocket endpoint for real-time metric streaming at `/runs/:runId/live` in `packages/api/src/websocket/live-metrics.ts`
- [ ] T106 [US3] Implement health/readiness/metrics endpoints in `packages/api/src/routes/health.ts`
- [ ] T107 [US3] Implement structured pino logging with requestId, orgId, testRunId in `packages/api/src/middleware/logging.ts`

#### AI Analyzers

- [ ] T108 [US3] Implement `SummaryAnalyzer` with Claude API `tool_use` for structured findings in `packages/ai/src/analyzers/summary-analyzer.ts`
- [ ] T109 [US3] Implement `RegressionDetector` with Welch's t-test and AI explanation in `packages/ai/src/analyzers/regression-detector.ts`
- [ ] T110 [US3] Implement `AnomalyDetector` with statistical methods (bimodality, z-score, CUSUM) in `packages/ai/src/analyzers/anomaly-detector.ts`
- [ ] T111 [US3] Create prompt templates for summary, regression, and capacity analysis in `packages/ai/src/prompts/analysis-prompts.ts`
- [ ] T112 [US3] Implement AI analysis route (POST /runs/:runId/analyze) in `packages/api/src/routes/analysis.ts`

#### Web Dashboard

- [ ] T113 [US3] Initialize Next.js 15 app with App Router, Tailwind CSS, and shadcn/ui in `packages/web/`
- [ ] T114 [US3] Implement app shell layout (sidebar nav, org/project selector, header) in `packages/web/src/app/layout.tsx` and `packages/web/src/components/app-shell.tsx`
- [ ] T115 [US3] Implement login and registration pages in `packages/web/src/app/(auth)/login/page.tsx` and `packages/web/src/app/(auth)/register/page.tsx`
- [ ] T116 [US3] Implement dashboard overview page (project cards, recent runs) in `packages/web/src/app/(dashboard)/page.tsx`
- [ ] T117 [US3] Implement project detail page (scenarios, runs, environments tabs) in `packages/web/src/app/(dashboard)/projects/[slug]/page.tsx`
- [ ] T118 [US3] Implement test-run list page with filters and pagination in `packages/web/src/app/(dashboard)/projects/[slug]/runs/page.tsx`
- [ ] T119 [US3] Implement test-run detail page with summary cards in `packages/web/src/app/(dashboard)/runs/[id]/page.tsx`
- [ ] T120 [US3] Implement latency percentile time-series chart (Recharts AreaChart) in `packages/web/src/components/charts/latency-chart.tsx`
- [ ] T121 [US3] Implement RPS and error rate time-series chart in `packages/web/src/components/charts/throughput-chart.tsx`
- [ ] T122 [US3] Implement active VUs time-series chart in `packages/web/src/components/charts/vus-chart.tsx`
- [ ] T123 [US3] Implement per-endpoint metrics table (sortable by any column) in `packages/web/src/components/tables/endpoint-table.tsx`
- [ ] T124 [US3] Implement threshold results display (pass/fail badges, actual vs expected) in `packages/web/src/components/threshold-results.tsx`
- [ ] T125 [US3] Implement AI analysis panel (summary, findings list, recommendations) in `packages/web/src/components/ai-analysis.tsx`
- [ ] T126 [US3] Implement `useTestRunMetrics` hook with WebSocket for real-time chart updates in `packages/web/src/hooks/useTestRunMetrics.ts`
- [ ] T127 [US3] Implement comparison page (baseline selector, side-by-side table, overlay chart) in `packages/web/src/app/(dashboard)/runs/[id]/compare/page.tsx`
- [ ] T128 [US3] Implement scenario editor page with Monaco code editor in `packages/web/src/app/(dashboard)/projects/[slug]/scenarios/[id]/page.tsx`
- [ ] T129 [US3] Implement AI generation panel (source selector, options, generate button) in `packages/web/src/components/scenario-generator.tsx`

#### CLI Analyze Command

- [ ] T130 [US3] Implement CLI `analyze` command (--run, --results, --baseline, --type, --output) in `packages/cli/src/commands/analyze.ts`
- [ ] T131 [US3] Register `analyze` command in CLI entry point `packages/cli/src/index.ts`

**Checkpoint**: API serves data, dashboard renders charts + AI analysis, comparison view works. Real-time streaming functional for running tests.

---

## Phase 6: User Story 4 — Run Distributed Load Tests on Kubernetes (Priority: P4)

**Goal**: Users run `--kubernetes` to distribute load across worker pods managed by a custom operator.

**Independent Test**: Create a LoadTest CR with `parallelism: 4`, observe 4 worker pods, confirm aggregated results.

### Tests for User Story 4

- [ ] T132 [P] [US4] Write CRD validation tests (valid spec accepted, invalid rejected, defaults applied) in `packages/k8s-operator/controllers/loadtest_controller_test.go`
- [ ] T133 [P] [US4] Write operator reconciliation tests (pod creation, labels, resources, failure handling) in `packages/k8s-operator/controllers/loadtest_controller_test.go`
- [ ] T134 [P] [US4] Write distributed worker tests (init, metric stream to Redis, VU assignment, graceful shutdown) in `packages/engine/src/worker/__tests__/distributed-worker.test.ts`
- [ ] T135 [P] [US4] Write metric aggregator tests (merge buckets, persist, summary update, all-workers-complete) in `packages/api/src/services/__tests__/metric-aggregator.test.ts`

### Implementation for User Story 4

- [ ] T136 [US4] Initialize kubebuilder project in `packages/k8s-operator/` with LoadTest CRD
- [ ] T137 [US4] Define LoadTest CRD types (spec, status, phases) in `packages/k8s-operator/api/v1alpha1/loadtest_types.go`
- [ ] T138 [US4] Implement reconciliation controller (Pending→Provisioning→Running→Completed/Failed) in `packages/k8s-operator/controllers/loadtest_controller.go`
- [ ] T139 [US4] Implement worker pod creation with labels, resource limits, and ConfigMap volume in `packages/k8s-operator/controllers/pod_builder.go`
- [ ] T140 [US4] Implement pod health monitoring and cleanup with TTL in `packages/k8s-operator/controllers/pod_monitor.go`
- [ ] T141 [US4] Generate Kustomize manifests (RBAC, CRD, deployment) in `packages/k8s-operator/config/`
- [ ] T142 [US4] Implement `DistributedWorker` process (init, wait-for-start, execute, shutdown) in `packages/engine/src/worker/distributed-worker.ts`
- [ ] T143 [US4] Implement Redis Streams metric publishing in worker in `packages/engine/src/worker/redis-publisher.ts`
- [ ] T144 [US4] Implement Redis pub/sub for start signal and worker completion in `packages/engine/src/worker/redis-coordinator.ts`
- [ ] T145 [US4] Implement `MetricAggregator` service (consume Redis Stream, merge buckets, persist, emit events) in `packages/api/src/services/metric-aggregator.ts`
- [ ] T146 [US4] Add `--kubernetes` and `--parallelism` options to CLI `run` command in `packages/cli/src/commands/run.ts`
- [ ] T147 [US4] Build engine worker Docker image at `docker/Dockerfile.engine`

**Checkpoint**: LoadTest CR with `parallelism: 4` creates 4 pods, metrics aggregate into single summary, status transitions correctly.

---

## Phase 7: User Story 5 — Integrate Load Testing into CI/CD Pipelines (Priority: P5)

**Goal**: Teams add a GitHub Action that triggers tests, posts PR comments, and fails builds on regression.

**Independent Test**: Configure action with scenario ID, trigger PR build, verify comment posted and exit code correct.

### Tests for User Story 5

- [ ] T148 [P] [US5] Write API token tests (create with prefix, auth, expired→401, scope enforcement→403, revoke) in `packages/api/src/__tests__/tokens.test.ts`
- [ ] T149 [P] [US5] Write schedule tests (create with cron, trigger, next-run advance, disabled skip) in `packages/api/src/__tests__/schedules.test.ts`

### Implementation for User Story 5

- [ ] T150 [US5] Implement API token creation (lt_ prefix, SHA-256 hash, scopes, expiry) in `packages/api/src/services/token-service.ts`
- [ ] T151 [US5] Implement API token authentication middleware (hash lookup, scope check, expiry check) in `packages/api/src/middleware/token-auth.ts`
- [ ] T152 [US5] Implement token management routes (POST/GET/DELETE /tokens) in `packages/api/src/routes/tokens.ts`
- [ ] T153 [US5] Implement `TestScheduler` service (poll due schedules, execute, compute next run) in `packages/api/src/services/scheduler.ts`
- [ ] T154 [US5] Implement schedule management routes (CRUD + manual trigger) in `packages/api/src/routes/schedules.ts`
- [ ] T155 [US5] Create GitHub Action definition at `.github/actions/load-test/action.yml`
- [ ] T156 [US5] Implement GitHub Action script (trigger run, poll completion, post PR comment, set exit code) at `.github/actions/load-test/index.js`

**Checkpoint**: API tokens authenticate CI requests, schedules trigger runs, GitHub Action posts PR comments with regression status.

---

## Phase 8: User Story 6 — Track Infrastructure Costs per Test Run (Priority: P6)

**Goal**: Each test run shows a cost breakdown (compute, data transfer, AI tokens) with project and org dashboards.

**Independent Test**: Complete a K8s run, view cost breakdown on run detail page, view monthly trend on project page.

### Tests for User Story 6

- [ ] T157 [P] [US6] Write cost tracker tests (K8s compute, Lambda, AI tokens, project aggregate) in `packages/api/src/services/__tests__/cost-tracker.test.ts`

### Implementation for User Story 6

- [ ] T158 [US6] Implement `CostTracker` service (compute from worker resources, AI tokens, data transfer) in `packages/api/src/services/cost-tracker.ts`
- [ ] T159 [US6] Implement cost routes (GET /runs/:runId/cost, GET /projects/:projectId/costs, GET /organizations/:orgId/costs) in `packages/api/src/routes/costs.ts`
- [ ] T160 [US6] Implement cost breakdown card component on run detail page in `packages/web/src/components/cost-breakdown.tsx`
- [ ] T161 [US6] Implement monthly cost trend chart on project settings page in `packages/web/src/components/charts/cost-trend-chart.tsx`
- [ ] T162 [US6] Implement per-project cost table on organization settings page in `packages/web/src/components/tables/org-cost-table.tsx`

**Checkpoint**: Run detail shows cost breakdown. Project and org pages show cost trends and per-project totals.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Trace correlation, Lambda execution, Helm chart, security, export connectors, packaging.

### OpenTelemetry Trace Correlation

- [ ] T163 [P] Implement `TraceInjector` (W3C traceparent header injection, sample rate, OTLP export) in `packages/engine/src/tracing/trace-injector.ts`
- [ ] T164 [P] Integrate trace injection into `HTTPClient` request pipeline in `packages/engine/src/protocols/http.ts`
- [ ] T165 Implement trace query routes (GET /runs/:runId/traces, /traces/slowest, /traces/bottlenecks) in `packages/api/src/routes/traces.ts`
- [ ] T166 Enhance AI `SummaryAnalyzer` to incorporate trace bottleneck data in `packages/ai/src/analyzers/summary-analyzer.ts`

### AWS Lambda Distributed Execution

- [ ] T167 [P] Implement Lambda worker handler (execute test, push metrics via HTTP) in `packages/engine/src/worker/lambda-handler.ts`
- [ ] T168 Implement `LambdaOrchestrator` (deploy function, invoke N workers, aggregate) in `packages/engine/src/worker/lambda-orchestrator.ts`
- [ ] T169 Add `--lambda` and `--region` options to CLI `run` command in `packages/cli/src/commands/run.ts`

### Metric Export Push Connectors

- [ ] T170 [P] Implement Prometheus remote-write push connector in `packages/api/src/services/export/prometheus-remote-write.ts`
- [ ] T171 [P] Implement Grafana Cloud push adapter (wraps Prometheus remote-write) in `packages/api/src/services/export/grafana-cloud.ts`
- [ ] T172 [P] Implement Datadog push connector in `packages/api/src/services/export/datadog.ts`
- [ ] T173 Implement export configuration routes and push trigger in `packages/api/src/routes/exports.ts`

### Security Hardening

- [ ] T174 [P] Implement CORS middleware with configurable allowed origins in `packages/api/src/middleware/cors.ts`
- [ ] T175 [P] Implement CSRF protection (double-submit cookie) in `packages/api/src/middleware/csrf.ts`
- [ ] T176 [P] Implement script content sanitization (reject require('fs'), child_process) in `packages/engine/src/runner/script-validator.ts`
- [ ] T177 Implement RBAC enforcement middleware (viewer→read-only, member→CRUD, admin→settings, owner→transfer) in `packages/api/src/middleware/rbac.ts`

### Data Retention

- [ ] T178 Implement partition creation for `metric_buckets` and `trace_samples` tables in `packages/db/src/schema/partitions.ts`
- [ ] T179 Implement retention purge job (drop partitions > 90 days, delete runs > 1 year) in `packages/api/src/services/retention-purge.ts`

### Helm Chart

- [ ] T180 [P] Create Helm chart with values.yaml for api, web, operator, postgres, redis in `helm/load-testing-platform/`
- [ ] T181 [P] Create Helm templates (deployments, services, ingress, configmaps, secrets) in `helm/load-testing-platform/templates/`
- [ ] T182 Validate Helm chart with `helm template` and `helm lint`

### Observability

- [ ] T183 [P] Implement Prometheus metrics endpoint (request duration, active runs, buckets ingested, AI tokens) in `packages/api/src/middleware/prometheus.ts`
- [ ] T184 [P] Build API server Docker image at `docker/Dockerfile.api`
- [ ] T185 [P] Build web dashboard Docker image at `docker/Dockerfile.web`

### CLI Packaging

- [ ] T186 Configure CLI as npm package `@loadtest/cli` with `bin: { "load-test": "./dist/index.js" }` in `packages/cli/package.json`
- [ ] T187 [P] Add standalone binary build script (bun compile or pkg) for Linux/macOS/Windows in `packages/cli/scripts/build-binaries.sh`

### Final Validation

- [ ] T188 Run full test suite across all packages (`pnpm test`) and verify zero failures
- [ ] T189 Run `docker compose up && pnpm dev` and verify full stack starts
- [ ] T190 Run quickstart.md validation end-to-end

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Phase 1 completion — BLOCKS all user stories
- **US1 (Phase 3)**: Depends on Phase 2 — core engine, no API/DB needed
- **US2 (Phase 4)**: Depends on Phase 2 — AI package, no API needed. Can run in parallel with US1
- **US3 (Phase 5)**: Depends on Phase 2 + US1 (engine types) — API + dashboard + analyzers
- **US4 (Phase 6)**: Depends on US1 (engine) + US3 (API for result storage)
- **US5 (Phase 7)**: Depends on US3 (API for token/schedule management)
- **US6 (Phase 8)**: Depends on US3 (API) + US4 (K8s cost data source)
- **Polish (Phase 9)**: Depends on all prior phases

### User Story Dependencies

```text
Phase 2 (Foundation)
  ├── US1 (Local Engine) ──────┐
  ├── US2 (AI Generation)      ├── US3 (Dashboard + API) ──┬── US4 (Kubernetes) ──┬── US6 (Costs)
  └───────────────────────────-┘                           └── US5 (CI/CD)        │
                                                                                   └── US6 (Costs)
```

### Parallel Opportunities

- **Phase 1**: T003–T009 (all package scaffolds) run in parallel
- **Phase 2**: T017–T026 (all type definitions) run in parallel; T030–T039 (all Drizzle schemas) run in parallel
- **US1**: T047–T060 (all tests) run in parallel; T061–T062 (metrics) parallel with T063–T064 (HTTP) parallel with T065–T066 (VU)
- **US2**: T076–T079 (all tests) run in parallel; T080 (OpenAPI) parallel with T081 (HAR)
- **US3**: T087–T094 (all tests) run in parallel; API routes (T099–T107) after server/middleware; dashboard components (T120–T129) after layout
- **US1 + US2**: Can execute entirely in parallel after Phase 2

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Run a local load test end-to-end
5. This alone is a usable product (CLI load testing tool)

### Incremental Delivery

1. Setup + Foundational → Foundation ready
2. US1 (Local Engine) → CLI load testing works → **MVP**
3. US2 (AI Generation) → Scenario generation adds value → Demo
4. US3 (Dashboard + API) → Full web experience → Deploy
5. US4 (Kubernetes) → Enterprise scale → Deploy
6. US5 (CI/CD) → Pipeline integration → Deploy
7. US6 (Costs) → Cost visibility → Deploy
8. Polish → Production-ready → Ship

### Parallel Team Strategy

With multiple developers after Foundation:

- Developer A: US1 (engine + CLI)
- Developer B: US2 (AI generation)
- Developer C: US3 API (Fastify routes)
- Developer D: US3 Dashboard (Next.js pages)
- After US1 + US3 complete: E works on US4, F on US5

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to user story for traceability
- Tests written FIRST per constitution Principle II (TDD)
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
