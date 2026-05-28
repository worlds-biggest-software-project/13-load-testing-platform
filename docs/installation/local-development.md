# LoadTest Platform -- Local Development Setup

Complete guide to setting up the full LoadTest Platform on your development
machine, including the API server, web dashboard, test engine, database, and
all supporting services.

---

## Prerequisites

| Requirement | Minimum Version | Check Command | Notes |
|-------------|-----------------|---------------|-------|
| Node.js     | 22.0.0          | `node --version` | LTS recommended |
| pnpm        | 10.0.0          | `pnpm --version` | Install via `corepack enable` |
| PostgreSQL  | 16              | `psql --version` | Port 5433 (non-default to avoid conflicts) |
| Redis       | 7.0             | `redis-server --version` | Used for metric streaming and worker coordination |
| Go          | 1.22+           | `go version` | Only needed for the Kubernetes operator |
| Git         | 2.x             | `git --version` | |

### Installing Prerequisites

**Node.js 22 (via nvm):**

```bash
nvm install 22
nvm use 22
```

**pnpm (via corepack):**

```bash
corepack enable
corepack prepare pnpm@latest --activate
pnpm --version
```

**PostgreSQL 16 (macOS with Homebrew):**

```bash
brew install postgresql@16
brew services start postgresql@16
```

**PostgreSQL 16 (Ubuntu/Debian):**

```bash
sudo apt-get install postgresql-16
sudo systemctl start postgresql
```

**Redis 7 (macOS with Homebrew):**

```bash
brew install redis
brew services start redis
```

**Redis 7 (Ubuntu/Debian):**

```bash
sudo apt-get install redis-server
sudo systemctl start redis-server
```

---

## Step 1: Clone and Install

```bash
git clone https://github.com/your-org/load-testing-platform.git
cd load-testing-platform
pnpm install
```

Verify the install completed without errors:

```bash
pnpm ls --depth 0
```

Expected output shows all workspace packages:

```
@loadtest/ai 0.1.0
@loadtest/api 0.1.0
@loadtest/cli 0.1.0
@loadtest/core 0.1.0
@loadtest/db 0.1.0
@loadtest/engine 0.1.0
@loadtest/web 0.1.0
```

---

## Step 2: Database Setup

### Create the Database

Create a PostgreSQL database and user for the platform. The default
configuration uses port 5433 to avoid conflicts with other PostgreSQL
installations:

```bash
createuser -p 5433 loadtest 2>/dev/null || true
createdb -p 5433 -O loadtest loadtest 2>/dev/null || true
```

Or via psql:

```bash
psql -p 5433 -U postgres -c "CREATE USER loadtest WITH PASSWORD 'loadtest_dev';"
psql -p 5433 -U postgres -c "CREATE DATABASE loadtest OWNER loadtest;"
```

Verify the database is accessible:

```bash
psql -p 5433 -U loadtest -d loadtest -c "SELECT 1;"
```

Expected output:

```
 ?column?
----------
        1
(1 row)
```

### Run Migrations

Apply the database schema using Drizzle ORM migrations:

```bash
pnpm --filter @loadtest/db db:migrate
```

Expected output:

```
Running migrations...
  Applied: 0001_create_organizations
  Applied: 0002_create_users
  Applied: 0003_create_projects
  Applied: 0004_create_scenarios
  Applied: 0005_create_test_runs
  Applied: 0006_create_metric_buckets
  ...
All migrations applied successfully.
```

### Seed Development Data (Optional)

Populate the database with sample data for development:

```bash
pnpm --filter @loadtest/db db:seed
```

This creates a sample organization, user, project, and a few test scenarios
you can use during development.

---

## Step 3: Redis Setup

Verify Redis is running:

```bash
redis-cli ping
```

Expected output:

```
PONG
```

No additional Redis configuration is needed for development. The platform uses
Redis Streams for real-time metric transport and pub/sub for distributed worker
coordination.

---

## Step 4: Environment Configuration

Create a `.env` file in the repository root:

```bash
cp .env.example .env
```

If `.env.example` does not exist, create `.env` with the following content:

```ini
# Database
DATABASE_URL=postgresql://loadtest:loadtest_dev@localhost:5433/loadtest

# Redis
REDIS_URL=redis://localhost:6379

# Authentication
JWT_SECRET=dev-jwt-secret-change-in-production

# AI Features (optional -- required for scenario generation and analysis)
ANTHROPIC_API_KEY=sk-ant-your-key-here

# API Server
API_PORT=3100
API_HOST=0.0.0.0
LOG_LEVEL=debug
NODE_ENV=development

# Web Dashboard
NEXT_PUBLIC_API_URL=http://localhost:3100

# Observability (optional)
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
```

### Environment Variable Reference

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `DATABASE_URL` | Yes | -- | PostgreSQL connection string |
| `REDIS_URL` | Yes | -- | Redis connection string |
| `JWT_SECRET` | Yes | -- | Secret for signing JWT tokens (min 32 chars in production) |
| `ANTHROPIC_API_KEY` | No | -- | Anthropic API key for AI features |
| `API_PORT` | No | `3100` | Port for the API server |
| `API_HOST` | No | `0.0.0.0` | Host binding for the API server |
| `LOG_LEVEL` | No | `info` | Log level: `debug`, `info`, `warn`, `error` |
| `NODE_ENV` | No | `development` | Environment: `development`, `production`, `test` |
| `NEXT_PUBLIC_API_URL` | No | `http://localhost:3100` | API URL the web dashboard connects to |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | No | -- | OpenTelemetry collector endpoint |

---

## Step 5: Start Development Servers

Start all services concurrently:

```bash
pnpm dev
```

This runs the API server and web dashboard in parallel using `tsx watch` for
hot-reloading:

| Service | URL | Description |
|---------|-----|-------------|
| API Server | `http://localhost:3100` | Fastify REST API with WebSocket support |
| Web Dashboard | `http://localhost:3000` | Next.js dashboard with hot module replacement |

Verify the API is running:

```bash
curl http://localhost:3100/health
```

Expected output:

```json
{
  "status": "healthy",
  "version": "0.1.0",
  "uptime": 5.123
}
```

Verify the dashboard is running by opening `http://localhost:3000` in your
browser.

### Starting Services Individually

If you prefer to run services in separate terminals:

```bash
# Terminal 1: API server
pnpm --filter @loadtest/api dev

# Terminal 2: Web dashboard
pnpm --filter @loadtest/web dev
```

### Using Docker for Infrastructure Only

If you prefer Docker for PostgreSQL, Redis, and Jaeger but want to run the
application services natively:

```bash
docker compose -f docker/docker-compose.yml up -d
```

This starts PostgreSQL (port 5433), Redis (port 6379), and Jaeger (port 16686)
in containers while you run the Node.js services locally.

---

## Step 6: Running Tests

### Run All Tests

```bash
pnpm test
```

This runs Vitest across all workspace packages.

### Watch Mode

```bash
pnpm test:watch
```

Reruns affected tests on file changes.

### Test Coverage

```bash
pnpm test -- --coverage
```

### Run Tests for a Specific Package

```bash
pnpm --filter @loadtest/engine test
pnpm --filter @loadtest/api test
pnpm --filter @loadtest/core test
```

### Run a Specific Test File

```bash
pnpm --filter @loadtest/api test -- src/__tests__/runs.test.ts
```

---

## Step 7: Linting and Type Checking

### Lint All Packages

```bash
pnpm lint
```

### Fix Lint Issues Automatically

```bash
pnpm lint:fix
```

### Type Check All Packages

```bash
pnpm typecheck
```

This runs `tsc --noEmit` across every workspace package. It catches type errors
without producing output files.

### Format Code

```bash
pnpm format
```

Check formatting without writing:

```bash
pnpm format:check
```

---

## Step 8: Building for Production

Build all packages:

```bash
pnpm build
```

This compiles TypeScript to JavaScript in the `dist/` directory of each package
and runs `next build` for the web dashboard. The build order is managed by pnpm
to respect workspace dependencies (`core` builds first since other packages
depend on it).

Build a specific package:

```bash
pnpm --filter @loadtest/api build
```

---

## Step 9: Database Management

### View the Schema

Launch Drizzle Studio (a browser-based database viewer):

```bash
pnpm db:studio
```

This opens a visual interface at `https://local.drizzle.studio` where you can
browse tables, run queries, and inspect data.

### Create a New Migration

After modifying table definitions in `packages/db/src/schema/`:

```bash
pnpm --filter @loadtest/db drizzle-kit generate
```

This generates a new SQL migration file in `packages/db/src/migrations/`.
Review it, then apply:

```bash
pnpm --filter @loadtest/db db:migrate
```

### Roll Back a Migration

```bash
pnpm --filter @loadtest/db db:migrate:down
```

### Reset the Database

Drop all tables and re-apply all migrations:

```bash
psql -p 5433 -U postgres -c "DROP DATABASE loadtest;"
psql -p 5433 -U postgres -c "CREATE DATABASE loadtest OWNER loadtest;"
pnpm --filter @loadtest/db db:migrate
pnpm --filter @loadtest/db db:seed
```

---

## Step 10: Building the Kubernetes Operator (Optional)

The operator is a Go project using kubebuilder. It is only needed if you are
developing the distributed execution features.

```bash
cd packages/k8s-operator
go mod download
make build
```

Run operator tests:

```bash
make test
```

Generate CRDs:

```bash
make manifests
```

---

## Troubleshooting

### Port 3100 Already in Use

Another process is using the API port. Find and stop it:

```bash
lsof -ti:3100 | xargs kill -9
```

Or change the port in `.env`:

```ini
API_PORT=3101
```

### Port 3000 Already in Use

Another Next.js or web server is using port 3000:

```bash
lsof -ti:3000 | xargs kill -9
```

Or start the dashboard on a different port:

```bash
pnpm --filter @loadtest/web dev -- --port 3001
```

### PostgreSQL Connection Refused

Verify PostgreSQL is running on the expected port:

```bash
pg_isready -p 5433
```

If using Homebrew on macOS, ensure the service is started:

```bash
brew services list | grep postgresql
brew services start postgresql@16
```

Check your `DATABASE_URL` matches the actual port, username, and database name.

### Redis Connection Refused

Verify Redis is running:

```bash
redis-cli ping
```

If using Homebrew:

```bash
brew services start redis
```

### pnpm Install Fails with Lockfile Mismatch

If `pnpm install` fails due to a lockfile mismatch after pulling changes:

```bash
pnpm install --no-frozen-lockfile
```

### TypeScript Errors After Pulling Changes

Rebuild all packages to regenerate type declarations:

```bash
pnpm build
```

If errors persist, clean and reinstall:

```bash
rm -rf node_modules packages/*/node_modules packages/*/dist
pnpm install
pnpm build
```

### Drizzle Migration Errors

If migrations fail with "relation already exists", the database may be in an
inconsistent state. Reset it:

```bash
psql -p 5433 -U postgres -c "DROP DATABASE loadtest;"
psql -p 5433 -U postgres -c "CREATE DATABASE loadtest OWNER loadtest;"
pnpm --filter @loadtest/db db:migrate
```

### AI Features Return Errors

If scenario generation or analysis fails:

1. Verify your `ANTHROPIC_API_KEY` is set in `.env`
2. Verify the key is valid: `echo $ANTHROPIC_API_KEY`
3. Check your Anthropic account has available credits
4. AI features degrade gracefully -- the platform works without them, you just
   cannot use `lt scenarios generate` or `lt analyze`

### Hot Reload Not Working

If changes to source files are not reflected:

1. Verify `tsx watch` is running (check terminal output)
2. For the web dashboard, try hard-refreshing the browser (Cmd+Shift+R)
3. Restart the dev servers: stop with Ctrl+C and run `pnpm dev` again

---

## Project Structure Reference

```
load-testing-platform/
  packages/
    core/          @loadtest/core     Shared types, Zod schemas, utilities
    engine/        @loadtest/engine   Test execution engine, VU runner, metrics
    cli/           @loadtest/cli      CLI commands (run, scenario-gen, analyze)
    api/           @loadtest/api      Fastify REST API + WebSocket server
    web/           @loadtest/web      Next.js 15 dashboard
    ai/            @loadtest/ai       AI scenario generation + result analysis
    db/            @loadtest/db       Drizzle ORM schema, migrations, seeds
    k8s-operator/  (Go)               Kubernetes operator for distributed execution
  docker/                             Dockerfiles and docker-compose.yml
  helm/                               Helm chart for Kubernetes deployment
  .github/actions/load-test/          GitHub Action for CI/CD integration
```

### Dependency Graph

```
core (no dependencies)
  ^
  |--- engine (core)
  |--- db (core)
  |--- ai (core)
  |--- api (core, db, ai)
  |--- cli (core, engine, ai)
  |--- web (core)
```

Every package depends on `@loadtest/core` for shared types and schemas.
The `core` package must build first; pnpm handles this automatically.
