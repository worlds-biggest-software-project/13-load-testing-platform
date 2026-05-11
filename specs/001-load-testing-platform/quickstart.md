# Quickstart: Load Testing Platform

## Prerequisites

- Node.js 22+ LTS
- pnpm 9+
- Docker and Docker Compose (for PostgreSQL, Redis, Jaeger)
- Go 1.22+ (only for Kubernetes operator development)

## Setup

```bash
# Clone and install
git clone <repo-url> load-testing-platform
cd load-testing-platform
pnpm install

# Start infrastructure (PostgreSQL, Redis, Jaeger)
docker compose -f docker/docker-compose.yml up -d

# Run database migrations
pnpm --filter @loadtest/db db:migrate

# Seed development data (optional)
pnpm --filter @loadtest/db db:seed

# Verify setup
pnpm typecheck
pnpm test
```

## Run a Local Load Test

```bash
# Write a simple test script
cat > my-test.js << 'EOF'
import { http, check, sleep } from '@loadtest/core';

export const options = {
  stages: [
    { duration: '10s', target: 50 },
    { duration: '30s', target: 50 },
    { duration: '5s', target: 0 },
  ],
  thresholds: {
    'http_req_duration': ['p(95)<500'],
  },
};

export default function () {
  const res = http.get('https://httpbin.org/get');
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}
EOF

# Run it
pnpm --filter @loadtest/cli start -- run my-test.js
```

## Generate a Scenario with AI

```bash
# From an OpenAPI spec
pnpm --filter @loadtest/cli start -- scenario-gen \
  --openapi path/to/openapi.yaml \
  -o generated-test.js

# From a HAR file
pnpm --filter @loadtest/cli start -- scenario-gen \
  --har path/to/traffic.har \
  -o generated-test.js

# From a natural language prompt
pnpm --filter @loadtest/cli start -- scenario-gen \
  --prompt "simulate 100 users browsing products and checking out" \
  -o generated-test.js
```

Requires `ANTHROPIC_API_KEY` environment variable.

## Start the API Server

```bash
# Set environment variables
export DATABASE_URL=postgres://loadtest:loadtest_dev@localhost:5432/loadtest
export REDIS_URL=redis://localhost:6379
export JWT_SECRET=dev-secret-change-in-production
export ANTHROPIC_API_KEY=sk-ant-...

# Start the API
pnpm --filter @loadtest/api dev
# → http://localhost:3001
```

## Start the Web Dashboard

```bash
pnpm --filter @loadtest/web dev
# → http://localhost:3000
```

## Run Tests

```bash
# All packages
pnpm test

# Specific package
pnpm --filter @loadtest/engine test

# Watch mode
pnpm --filter @loadtest/core test -- --watch
```

## Development Commands

```bash
# Type-check all packages
pnpm typecheck

# Lint all packages
pnpm lint

# Format code
pnpm format

# Build all packages
pnpm build

# Database operations
pnpm --filter @loadtest/db db:migrate        # Run migrations
pnpm --filter @loadtest/db db:migrate:down   # Rollback last migration
pnpm --filter @loadtest/db db:seed           # Seed dev data
pnpm --filter @loadtest/db db:studio         # Open Drizzle Studio
```

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| DATABASE_URL | Yes (API) | - | PostgreSQL connection string |
| REDIS_URL | Yes (API) | - | Redis connection string |
| JWT_SECRET | Yes (API) | - | JWT signing secret |
| ANTHROPIC_API_KEY | Yes (AI) | - | Claude API key |
| PORT | No | 3001 | API server port |
| WEB_PORT | No | 3000 | Dashboard port |
| LOG_LEVEL | No | info | pino log level |
| OTEL_EXPORTER_OTLP_ENDPOINT | No | - | OpenTelemetry collector endpoint |
| TRACE_SAMPLE_RATE | No | 0.01 | Trace sampling rate (0.0 to 1.0) |
