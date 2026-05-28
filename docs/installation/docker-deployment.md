# LoadTest Platform -- Docker / Docker Compose Deployment

Deploy the complete LoadTest Platform using Docker Compose. This is the
recommended approach for team environments, staging deployments, and
evaluating the full platform without Kubernetes.

---

## Prerequisites

| Requirement | Minimum Version | Check Command |
|-------------|-----------------|---------------|
| Docker      | 24.0            | `docker --version` |
| Docker Compose | v2 (bundled with Docker Desktop) | `docker compose version` |

Ensure Docker is running:

```bash
docker info > /dev/null 2>&1 && echo "Docker is running" || echo "Docker is not running"
```

---

## Step 1: Clone the Repository

```bash
git clone https://github.com/your-org/load-testing-platform.git
cd load-testing-platform
```

---

## Step 2: Configure Environment Variables

Create a `.env` file in the repository root. Docker Compose reads this
automatically:

```bash
cat > .env << 'ENVFILE'
# Database
POSTGRES_USER=loadtest
POSTGRES_PASSWORD=change-me-in-production
POSTGRES_DB=loadtest
DATABASE_URL=postgresql://loadtest:change-me-in-production@postgres:5432/loadtest

# Redis
REDIS_URL=redis://redis:6379

# Authentication
JWT_SECRET=change-this-to-a-random-64-char-string

# AI Features (optional)
ANTHROPIC_API_KEY=sk-ant-your-key-here

# API
API_PORT=3100
LOG_LEVEL=info
NODE_ENV=production

# Web
NEXT_PUBLIC_API_URL=http://localhost:3100
ENVFILE
```

### Environment Variable Reference

| Variable | Required | Description |
|----------|----------|-------------|
| `POSTGRES_USER` | Yes | PostgreSQL username |
| `POSTGRES_PASSWORD` | Yes | PostgreSQL password |
| `POSTGRES_DB` | Yes | PostgreSQL database name |
| `DATABASE_URL` | Yes | Full connection string (use `postgres` as hostname -- the Docker service name) |
| `REDIS_URL` | Yes | Redis connection string (use `redis` as hostname) |
| `JWT_SECRET` | Yes | Secret for JWT signing. Use at least 32 random characters in production |
| `ANTHROPIC_API_KEY` | No | Anthropic API key for AI scenario generation and analysis |
| `API_PORT` | No | API server port (default: 3100) |
| `LOG_LEVEL` | No | Log level: `debug`, `info`, `warn`, `error` |
| `NEXT_PUBLIC_API_URL` | No | URL the web dashboard uses to reach the API |

---

## Step 3: Full Docker Compose Configuration

The repository includes `docker/docker-compose.yml` for infrastructure
services. For a full-stack deployment including the application services,
create `docker-compose.production.yml` in the repository root:

```yaml
services:
  # --- Infrastructure ---

  postgres:
    image: postgres:16-alpine
    ports:
      - "5433:5432"
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${POSTGRES_USER}"]
      interval: 5s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redisdata:/data
    command: redis-server --appendonly yes
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5
    restart: unless-stopped

  # --- Application ---

  api:
    build:
      context: .
      dockerfile: docker/Dockerfile.api
    ports:
      - "${API_PORT:-3100}:3100"
    environment:
      DATABASE_URL: ${DATABASE_URL}
      REDIS_URL: ${REDIS_URL}
      JWT_SECRET: ${JWT_SECRET}
      ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY:-}
      PORT: "3100"
      LOG_LEVEL: ${LOG_LEVEL:-info}
      NODE_ENV: production
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "wget", "--no-verbose", "--tries=1", "--spider", "http://localhost:3100/health"]
      interval: 10s
      timeout: 5s
      retries: 3
      start_period: 15s
    restart: unless-stopped

  web:
    build:
      context: .
      dockerfile: docker/Dockerfile.web
    ports:
      - "3000:3000"
    environment:
      NEXT_PUBLIC_API_URL: ${NEXT_PUBLIC_API_URL:-http://localhost:3100}
      NODE_ENV: production
    depends_on:
      api:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "wget", "--no-verbose", "--tries=1", "--spider", "http://localhost:3000"]
      interval: 10s
      timeout: 5s
      retries: 3
      start_period: 20s
    restart: unless-stopped

  engine-worker:
    build:
      context: .
      dockerfile: docker/Dockerfile.engine
    environment:
      DATABASE_URL: ${DATABASE_URL}
      REDIS_URL: ${REDIS_URL}
      API_URL: http://api:3100
      NODE_ENV: production
    depends_on:
      api:
        condition: service_healthy
      redis:
        condition: service_healthy
    restart: unless-stopped

  # --- Migrations (run once) ---

  migrate:
    build:
      context: .
      dockerfile: docker/Dockerfile.api
    command: ["node", "packages/db/dist/migrate.js"]
    environment:
      DATABASE_URL: ${DATABASE_URL}
    depends_on:
      postgres:
        condition: service_healthy
    restart: "no"

volumes:
  pgdata:
  redisdata:
```

---

## Step 4: Build Images

Build all Docker images:

```bash
docker compose -f docker-compose.production.yml build
```

Expected output:

```
[+] Building 45.2s (32/32) FINISHED
 => [api builder] ...
 => [web builder] ...
 => [engine-worker builder] ...
```

Build a specific service:

```bash
docker compose -f docker-compose.production.yml build api
```

---

## Step 5: Start the Stack

Run database migrations first, then start all services:

```bash
# Start infrastructure and run migrations
docker compose -f docker-compose.production.yml up -d postgres redis
docker compose -f docker-compose.production.yml run --rm migrate

# Start application services
docker compose -f docker-compose.production.yml up -d
```

Alternatively, start everything at once (migration runs as part of the stack):

```bash
docker compose -f docker-compose.production.yml up -d
```

---

## Step 6: Verify the Deployment

### Check Service Status

```bash
docker compose -f docker-compose.production.yml ps
```

Expected output:

```
NAME                    STATUS          PORTS
api                     Up (healthy)    0.0.0.0:3100->3100/tcp
web                     Up (healthy)    0.0.0.0:3000->3000/tcp
postgres                Up (healthy)    0.0.0.0:5433->5432/tcp
redis                   Up (healthy)    0.0.0.0:6379->6379/tcp
engine-worker           Up              
```

### Check API Health

```bash
curl http://localhost:3100/health
```

Expected output:

```json
{
  "status": "healthy",
  "version": "0.1.0",
  "uptime": 12.456,
  "database": "connected",
  "redis": "connected"
}
```

### Check Web Dashboard

Open `http://localhost:3000` in your browser. You should see the LoadTest
Platform login page.

### View Logs

```bash
# All services
docker compose -f docker-compose.production.yml logs -f

# Specific service
docker compose -f docker-compose.production.yml logs -f api

# Last 100 lines
docker compose -f docker-compose.production.yml logs --tail 100 api
```

---

## Persistent Volumes

The stack uses two named volumes for data persistence:

| Volume | Mount Path | Purpose |
|--------|------------|---------|
| `pgdata` | `/var/lib/postgresql/data` | PostgreSQL database files |
| `redisdata` | `/data` | Redis append-only file for persistence |

Data survives `docker compose down`. To remove data as well:

```bash
docker compose -f docker-compose.production.yml down -v
```

> **Warning:** The `-v` flag deletes all data. Only use this to start fresh.

### Backup PostgreSQL Data

```bash
docker compose -f docker-compose.production.yml exec postgres \
  pg_dump -U loadtest loadtest > backup-$(date +%Y%m%d).sql
```

### Restore PostgreSQL Data

```bash
docker compose -f docker-compose.production.yml exec -T postgres \
  psql -U loadtest loadtest < backup-20260512.sql
```

---

## Scaling Engine Workers

Scale the number of engine workers to handle more concurrent load test
executions:

```bash
docker compose -f docker-compose.production.yml up -d --scale engine-worker=4
```

Verify scaling:

```bash
docker compose -f docker-compose.production.yml ps engine-worker
```

Expected output:

```
NAME                         STATUS    PORTS
engine-worker-1              Up
engine-worker-2              Up
engine-worker-3              Up
engine-worker-4              Up
```

Each worker connects to Redis for job coordination and to the API for result
reporting. Workers scale horizontally without additional configuration.

---

## Updating the Platform

### Pull Latest Images (Pre-built)

If using a container registry:

```bash
docker compose -f docker-compose.production.yml pull
docker compose -f docker-compose.production.yml up -d
```

### Rebuild from Source

```bash
git pull origin main
docker compose -f docker-compose.production.yml build
docker compose -f docker-compose.production.yml run --rm migrate
docker compose -f docker-compose.production.yml up -d
```

### Zero-Downtime Rolling Restart

Restart services one at a time to avoid downtime:

```bash
docker compose -f docker-compose.production.yml up -d --no-deps api
docker compose -f docker-compose.production.yml up -d --no-deps web
docker compose -f docker-compose.production.yml up -d --no-deps engine-worker
```

---

## Monitoring

### Resource Usage

```bash
docker stats --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.NetIO}}"
```

### Container Health

```bash
docker compose -f docker-compose.production.yml ps --format "table {{.Name}}\t{{.Status}}\t{{.Ports}}"
```

### API Prometheus Metrics

The API server exposes Prometheus-compatible metrics:

```bash
curl http://localhost:3100/metrics
```

---

## Production Considerations

### Resource Limits

Add resource constraints to prevent a single service from consuming all host
resources. Add to each service in the compose file:

```yaml
    deploy:
      resources:
        limits:
          cpus: "2.0"
          memory: 1G
        reservations:
          cpus: "0.5"
          memory: 256M
```

### Secrets Management

For production, avoid storing secrets in `.env` files. Use Docker secrets or
an external secrets manager:

```yaml
services:
  api:
    secrets:
      - jwt_secret
      - db_password

secrets:
  jwt_secret:
    file: ./secrets/jwt_secret.txt
  db_password:
    file: ./secrets/db_password.txt
```

### Networking

For production, consider placing the stack behind a reverse proxy (nginx,
Caddy, Traefik) for TLS termination:

```yaml
  reverse-proxy:
    image: caddy:2-alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile
      - caddy_data:/data
    depends_on:
      - api
      - web
```

Example `Caddyfile`:

```
loadtest.example.com {
    handle /api/* {
        reverse_proxy api:3100
    }
    handle {
        reverse_proxy web:3000
    }
}
```

### Log Aggregation

Forward Docker logs to a centralized logging system:

```yaml
services:
  api:
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

For production, consider using the `fluentd` or `gelf` logging drivers to ship
logs to Elasticsearch, Loki, or a similar system.

---

## Troubleshooting

### API Cannot Connect to PostgreSQL

```
Error: connect ECONNREFUSED 172.18.0.2:5432
```

PostgreSQL may not be ready yet. The `depends_on` condition with health checks
should handle this, but if the issue persists:

```bash
docker compose -f docker-compose.production.yml restart api
```

### Web Dashboard Shows "API Unreachable"

Verify `NEXT_PUBLIC_API_URL` is set to a URL accessible from the browser (not
a Docker-internal hostname). For local access, use `http://localhost:3100`.

### Out of Disk Space

Check Docker disk usage:

```bash
docker system df
```

Clean up unused images and build cache:

```bash
docker system prune -a --volumes
```

> **Warning:** This removes all unused containers, networks, images, and
> volumes. Only use this if you are comfortable losing cached data.

### Migration Fails

Check the migration logs:

```bash
docker compose -f docker-compose.production.yml logs migrate
```

If the database is in an inconsistent state, reset it:

```bash
docker compose -f docker-compose.production.yml down -v
docker compose -f docker-compose.production.yml up -d
```

### Container Keeps Restarting

Check logs for the specific service:

```bash
docker compose -f docker-compose.production.yml logs --tail 50 api
```

Common causes:
- Missing environment variables (check `.env`)
- Database not ready (check PostgreSQL health)
- Port conflict with another process on the host
