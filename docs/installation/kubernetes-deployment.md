# LoadTest Platform -- Kubernetes / Helm Deployment

Production-grade deployment of the LoadTest Platform on Kubernetes using the
included Helm chart. This guide covers single-cluster deployment, external
database/Redis integration, the custom LoadTest operator, auto-scaling, TLS,
monitoring, and production hardening.

---

## Prerequisites

| Requirement | Minimum Version | Check Command |
|-------------|-----------------|---------------|
| Kubernetes  | 1.28            | `kubectl version --client` |
| Helm        | 3.x             | `helm version` |
| kubectl     | matching cluster | `kubectl cluster-info` |

Verify cluster connectivity:

```bash
kubectl cluster-info
kubectl get nodes
```

---

## Helm Chart Overview

The chart at `helm/load-testing-platform/` deploys the following components:

| Component | Kind | Description |
|-----------|------|-------------|
| API Server | Deployment + Service | Fastify REST API (default: 2 replicas) |
| Web Dashboard | Deployment + Service | Next.js frontend (default: 2 replicas) |
| K8s Operator | Deployment | Manages LoadTest CRDs and worker pods (1 replica) |
| PostgreSQL | StatefulSet | Database (optional -- can use external) |
| Redis | Deployment + Service | Metric streaming and worker coordination (optional -- can use external) |
| Ingress | Ingress | Routes traffic to API and web services |
| ConfigMap | ConfigMap | Non-sensitive configuration |
| Secret | Secret | Credentials and connection strings |

---

## Quick Install

Install with default values for evaluation:

```bash
helm install loadtest ./helm/load-testing-platform \
  --set secrets.jwtSecret="$(openssl rand -hex 32)" \
  --set secrets.databasePassword="$(openssl rand -hex 16)"
```

Verify the deployment:

```bash
kubectl get pods -l app.kubernetes.io/instance=loadtest
```

Expected output:

```
NAME                              READY   STATUS    RESTARTS   AGE
loadtest-api-7d8f9b6c4-abc12     1/1     Running   0          45s
loadtest-api-7d8f9b6c4-def34     1/1     Running   0          45s
loadtest-web-5c4a8e7d3-ghi56     1/1     Running   0          45s
loadtest-web-5c4a8e7d3-jkl78     1/1     Running   0          45s
loadtest-operator-6b9d2e1f-mn90   1/1     Running   0          45s
postgres-0                        1/1     Running   0          45s
redis-8f7c6d5e4-opq12            1/1     Running   0          45s
```

Port-forward to access the dashboard locally:

```bash
kubectl port-forward svc/loadtest-web 3000:3001 &
kubectl port-forward svc/loadtest-api 3100:3000 &
```

Open `http://localhost:3000` in your browser.

---

## Configuring values.yaml

Create a custom values file for your environment:

```bash
cp helm/load-testing-platform/values.yaml my-values.yaml
```

### API Configuration

```yaml
api:
  image:
    repository: your-registry.example.com/loadtest/api
    tag: "0.1.0"
    pullPolicy: IfNotPresent
  replicas: 3
  port: 3000
  env:
    NODE_ENV: production
    LOG_LEVEL: info
  resources:
    requests:
      cpu: 250m
      memory: 512Mi
    limits:
      cpu: "1"
      memory: 1Gi
```

### Web Dashboard Configuration

```yaml
web:
  image:
    repository: your-registry.example.com/loadtest/web
    tag: "0.1.0"
    pullPolicy: IfNotPresent
  replicas: 2
  port: 3001
  resources:
    requests:
      cpu: 100m
      memory: 256Mi
    limits:
      cpu: 500m
      memory: 512Mi
```

### Operator Configuration

```yaml
operator:
  image:
    repository: your-registry.example.com/loadtest/operator
    tag: "0.1.0"
    pullPolicy: IfNotPresent
  replicas: 1
  resources:
    requests:
      cpu: 100m
      memory: 128Mi
    limits:
      cpu: 250m
      memory: 256Mi
```

### PostgreSQL Configuration

```yaml
postgres:
  enabled: true
  image:
    repository: postgres
    tag: "16-alpine"
  storage: 50Gi
  resources:
    requests:
      cpu: 250m
      memory: 512Mi
    limits:
      cpu: "1"
      memory: 2Gi
```

### Redis Configuration

```yaml
redis:
  enabled: true
  image:
    repository: redis
    tag: "7-alpine"
  resources:
    requests:
      cpu: 100m
      memory: 128Mi
    limits:
      cpu: 500m
      memory: 512Mi
```

### Secrets

```yaml
secrets:
  jwtSecret: "your-jwt-secret-at-least-32-characters"
  databaseUser: loadtest
  databasePassword: "your-database-password"
```

Install with the custom values:

```bash
helm install loadtest ./helm/load-testing-platform -f my-values.yaml
```

---

## TLS / Ingress Configuration

### With cert-manager (Recommended)

Install cert-manager if not already present:

```bash
helm repo add jetstack https://charts.jetstack.io
helm repo update
helm install cert-manager jetstack/cert-manager \
  --namespace cert-manager \
  --create-namespace \
  --set crds.enabled=true
```

Create a ClusterIssuer for Let's Encrypt:

```yaml
# cluster-issuer.yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: your-email@example.com
    privateKeySecretRef:
      name: letsencrypt-prod
    solvers:
      - http01:
          ingress:
            class: nginx
```

```bash
kubectl apply -f cluster-issuer.yaml
```

Configure the Helm values for TLS:

```yaml
ingress:
  enabled: true
  className: nginx
  host: loadtest.example.com
  tls: true
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
```

### With nginx Ingress Controller

Install the nginx ingress controller if not present:

```bash
helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm repo update
helm install ingress-nginx ingress-nginx/ingress-nginx \
  --namespace ingress-nginx \
  --create-namespace
```

The Helm chart's Ingress template routes `/api` paths to the API service and
all other paths to the web dashboard.

Verify the ingress:

```bash
kubectl get ingress
```

Expected output:

```
NAME       CLASS   HOSTS                 ADDRESS        PORTS     AGE
loadtest   nginx   loadtest.example.com  203.0.113.10   80, 443   30s
```

---

## External Database (RDS / Cloud SQL)

To use an external PostgreSQL instance instead of the bundled one:

```yaml
postgres:
  enabled: false

config:
  databaseName: loadtest

secrets:
  databaseUser: loadtest
  databasePassword: "your-rds-password"
```

Override the database URL in the secret template. Add this to your values:

```yaml
api:
  env:
    DATABASE_URL_OVERRIDE: "postgresql://loadtest:your-rds-password@your-rds-endpoint.amazonaws.com:5432/loadtest?sslmode=require"
```

Or create the secret manually before installing:

```bash
kubectl create secret generic loadtest-secret \
  --from-literal=jwt-secret="$(openssl rand -hex 32)" \
  --from-literal=database-url="postgresql://loadtest:password@your-rds-endpoint:5432/loadtest?sslmode=require" \
  --from-literal=database-user="loadtest" \
  --from-literal=database-password="password"
```

---

## External Redis (ElastiCache / Memorystore)

To use an external Redis instance:

```yaml
redis:
  enabled: false

config:
  redisUrl: "redis://your-redis-endpoint.cache.amazonaws.com:6379"
```

For Redis with authentication:

```yaml
config:
  redisUrl: "redis://:your-auth-token@your-redis-endpoint:6379"
```

For Redis with TLS (ElastiCache in-transit encryption):

```yaml
config:
  redisUrl: "rediss://:your-auth-token@your-redis-endpoint:6379"
```

---

## CRD Installation and Operator Setup

The Kubernetes operator manages distributed load test execution. It watches
for `LoadTest` custom resources and creates/manages worker pods.

### Install CRDs

```bash
kubectl apply -f packages/k8s-operator/config/crd/bases/
```

Verify CRDs are installed:

```bash
kubectl get crd | grep loadtest
```

Expected output:

```
loadtests.loadtest.io   2026-05-12T00:00:00Z
```

### Verify Operator RBAC

The Helm chart creates the necessary ServiceAccount, ClusterRole, and
ClusterRoleBinding. Verify:

```bash
kubectl get clusterrole | grep loadtest
kubectl get clusterrolebinding | grep loadtest
```

---

## Running Load Tests via CRD

Create a `LoadTest` custom resource to trigger a distributed test:

```yaml
# loadtest-example.yaml
apiVersion: loadtest.io/v1alpha1
kind: LoadTest
metadata:
  name: petstore-load-test
spec:
  scenarioId: "scn_abc123"
  targetVUs: 1000
  duration: "5m"
  parallelism: 10
  rampUp: "30s"
  worker:
    image: your-registry.example.com/loadtest/engine:0.1.0
    resources:
      requests:
        cpu: 500m
        memory: 512Mi
      limits:
        cpu: "2"
        memory: 2Gi
  apiEndpoint: "http://loadtest-api:3000"
  cleanupTTL: "10m"
```

Apply it:

```bash
kubectl apply -f loadtest-example.yaml
```

Watch the test execution:

```bash
kubectl get loadtest petstore-load-test -w
```

Expected output progression:

```
NAME                  STATUS      VUS    WORKERS   DURATION   AGE
petstore-load-test    Pending     0/1000 0/10      5m         5s
petstore-load-test    Running     500/1000 10/10   5m         35s
petstore-load-test    Running     1000/1000 10/10  5m         65s
petstore-load-test    Completed   1000    10/10    5m         5m35s
```

View worker pods:

```bash
kubectl get pods -l loadtest.io/test=petstore-load-test
```

Expected output:

```
NAME                              READY   STATUS    RESTARTS   AGE
petstore-load-test-worker-0       1/1     Running   0          30s
petstore-load-test-worker-1       1/1     Running   0          30s
...
petstore-load-test-worker-9       1/1     Running   0          30s
```

### LoadTest CRD Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `scenarioId` | string | Yes | ID of the scenario to execute |
| `targetVUs` | int | Yes | Total virtual users across all workers |
| `duration` | string | Yes | Test duration (e.g., `5m`, `1h`) |
| `parallelism` | int | Yes | Number of worker pods to create |
| `rampUp` | string | No | Ramp-up period (default: `0s`) |
| `worker.image` | string | Yes | Engine worker container image |
| `worker.resources` | object | No | CPU/memory requests and limits |
| `apiEndpoint` | string | Yes | API server URL for result reporting |
| `cleanupTTL` | string | No | Time to keep worker pods after completion (default: `10m`) |

---

## Auto-Scaling Workers

### Horizontal Pod Autoscaler for API

Create an HPA for the API server:

```yaml
# api-hpa.yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: loadtest-api-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: loadtest-api
  minReplicas: 2
  maxReplicas: 10
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 70
    - type: Resource
      resource:
        name: memory
        target:
          type: Utilization
          averageUtilization: 80
```

```bash
kubectl apply -f api-hpa.yaml
```

### Cluster Autoscaler

For the distributed test workers, ensure your cluster has auto-scaling enabled
so that new nodes are provisioned when worker pods cannot be scheduled:

**EKS:**

```bash
eksctl utils update-cluster-autoscaler --cluster=my-cluster --approve
```

**GKE:**

```bash
gcloud container clusters update my-cluster \
  --enable-autoscaling \
  --min-nodes=1 \
  --max-nodes=20
```

---

## Monitoring

### Prometheus Metrics

The API server exposes Prometheus-compatible metrics at `/metrics`. Create a
ServiceMonitor (if using the Prometheus Operator):

```yaml
# servicemonitor.yaml
apiVersion: monitoring.coreos.com/v1
kind: ServiceMonitor
metadata:
  name: loadtest-api
  labels:
    release: prometheus
spec:
  selector:
    matchLabels:
      app.kubernetes.io/component: api
  endpoints:
    - port: http
      path: /metrics
      interval: 15s
```

```bash
kubectl apply -f servicemonitor.yaml
```

### Key Metrics

| Metric | Type | Description |
|--------|------|-------------|
| `loadtest_api_requests_total` | Counter | Total API requests by method and status |
| `loadtest_api_request_duration_seconds` | Histogram | API request latency |
| `loadtest_active_runs` | Gauge | Currently running test executions |
| `loadtest_active_vus` | Gauge | Currently active virtual users across all runs |
| `loadtest_worker_pods_total` | Gauge | Total worker pods managed by operator |

### Grafana Dashboard

Import the included Grafana dashboard:

```bash
kubectl create configmap loadtest-grafana-dashboard \
  --from-file=dashboard.json=monitoring/grafana-dashboard.json
```

Or import manually in the Grafana UI using dashboard ID from the project
repository.

---

## Backup and Disaster Recovery

### Database Backups

If using the bundled PostgreSQL:

```bash
# Create a backup
kubectl exec postgres-0 -- pg_dump -U loadtest loadtest > backup-$(date +%Y%m%d).sql

# Restore from backup
kubectl exec -i postgres-0 -- psql -U loadtest loadtest < backup-20260512.sql
```

For production, configure automated backups:

```yaml
# backup-cronjob.yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  name: loadtest-db-backup
spec:
  schedule: "0 2 * * *"  # Daily at 2 AM
  jobTemplate:
    spec:
      template:
        spec:
          containers:
            - name: backup
              image: postgres:16-alpine
              command:
                - /bin/sh
                - -c
                - |
                  pg_dump -h postgres -U loadtest loadtest | \
                  gzip > /backups/loadtest-$(date +%Y%m%d-%H%M%S).sql.gz
              volumeMounts:
                - name: backups
                  mountPath: /backups
              env:
                - name: PGPASSWORD
                  valueFrom:
                    secretKeyRef:
                      name: loadtest-secret
                      key: database-password
          volumes:
            - name: backups
              persistentVolumeClaim:
                claimName: loadtest-backups
          restartPolicy: OnFailure
```

---

## Upgrading

### Helm Upgrade

```bash
helm upgrade loadtest ./helm/load-testing-platform -f my-values.yaml
```

### With New Image Tags

```bash
helm upgrade loadtest ./helm/load-testing-platform -f my-values.yaml \
  --set api.image.tag="0.2.0" \
  --set web.image.tag="0.2.0" \
  --set operator.image.tag="0.2.0"
```

### Rolling Update Verification

Watch the rollout:

```bash
kubectl rollout status deployment/loadtest-api
kubectl rollout status deployment/loadtest-web
```

If something goes wrong, roll back:

```bash
helm rollback loadtest
```

### Upgrading CRDs

CRDs are not managed by Helm upgrades. Update them manually:

```bash
kubectl apply -f packages/k8s-operator/config/crd/bases/
```

---

## Multi-Cluster Deployment

For organizations with multiple Kubernetes clusters:

1. **Control plane cluster:** Deploy the API, web dashboard, database, and
   Redis in a central cluster.

2. **Worker clusters:** Deploy only the operator in each worker cluster,
   configured to report back to the central API.

```yaml
# Worker cluster values
api:
  replicas: 0  # No API in worker cluster
web:
  replicas: 0  # No web in worker cluster
operator:
  replicas: 1
  env:
    CENTRAL_API_URL: "https://loadtest.example.com/api"
    CENTRAL_API_TOKEN: "lt_worker_token_xxx"
postgres:
  enabled: false
redis:
  enabled: false
```

This allows running distributed load tests from geographically distributed
clusters while aggregating results centrally.

---

## Production Hardening Checklist

Before going to production, verify the following:

### Security

- [ ] JWT secret is a random string of at least 64 characters
- [ ] Database password is randomly generated and stored in a Kubernetes Secret
- [ ] Ingress is configured with TLS (HTTPS)
- [ ] Network policies restrict pod-to-pod communication
- [ ] RBAC is configured with least-privilege roles
- [ ] Container images are pulled from a private registry
- [ ] Pod security standards are enforced (non-root containers)
- [ ] API rate limiting is enabled

### Reliability

- [ ] API and web deployments have at least 2 replicas
- [ ] Pod disruption budgets are configured
- [ ] Liveness and readiness probes are set for all services
- [ ] Resource requests and limits are defined for all containers
- [ ] HPA is configured for the API deployment
- [ ] Database has automated backups
- [ ] Redis persistence is enabled (AOF or RDB)

### Observability

- [ ] Prometheus scraping is configured for all services
- [ ] Grafana dashboards are imported
- [ ] Log aggregation is configured (Loki, Elasticsearch, etc.)
- [ ] Alerts are set for API error rate, latency, and pod restarts

### Networking

- [ ] Ingress controller is installed and configured
- [ ] DNS records point to the ingress load balancer
- [ ] TLS certificates are valid and auto-renewed (cert-manager)
- [ ] If using external database/Redis, security groups allow cluster egress

### Pod Disruption Budget Example

```yaml
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: loadtest-api-pdb
spec:
  minAvailable: 1
  selector:
    matchLabels:
      app.kubernetes.io/component: api
```

### Network Policy Example

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: loadtest-api-netpol
spec:
  podSelector:
    matchLabels:
      app.kubernetes.io/component: api
  policyTypes:
    - Ingress
    - Egress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app.kubernetes.io/component: web
      ports:
        - port: 3000
    - from:
        - namespaceSelector: {}
          podSelector:
            matchLabels:
              app.kubernetes.io/name: ingress-nginx
      ports:
        - port: 3000
  egress:
    - to:
        - podSelector:
            matchLabels:
              app.kubernetes.io/component: postgres
      ports:
        - port: 5432
    - to:
        - podSelector:
            matchLabels:
              app.kubernetes.io/component: redis
      ports:
        - port: 6379
```

---

## Troubleshooting

### Pods Stuck in Pending

Check for insufficient resources:

```bash
kubectl describe pod <pod-name> | grep -A 5 Events
```

Common causes:
- Insufficient CPU or memory on nodes (scale up or add nodes)
- PersistentVolumeClaim not bound (check storage class)
- Image pull errors (check registry credentials)

### API Returns 502 Bad Gateway

The API pod may not be ready. Check readiness probe:

```bash
kubectl logs -l app.kubernetes.io/component=api --tail 50
kubectl describe pod -l app.kubernetes.io/component=api | grep -A 5 Readiness
```

### Database Connection Errors

Verify the database is running and the secret is correct:

```bash
kubectl get pods -l app.kubernetes.io/component=postgres
kubectl exec -it postgres-0 -- psql -U loadtest -d loadtest -c "SELECT 1;"
```

### Worker Pods Not Created

Check operator logs:

```bash
kubectl logs -l app.kubernetes.io/component=operator --tail 100
```

Verify CRDs are installed:

```bash
kubectl get crd loadtests.loadtest.io
```

### Helm Install Fails

Check for existing resources:

```bash
helm list --all
kubectl get all -l app.kubernetes.io/instance=loadtest
```

If a previous install left orphaned resources:

```bash
helm uninstall loadtest
kubectl delete all -l app.kubernetes.io/instance=loadtest
```
