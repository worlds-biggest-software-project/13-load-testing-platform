# LoadTest Platform -- Cloud Provider Deployment Guide

Deploy the LoadTest Platform on AWS, Google Cloud, or Azure using managed
services for databases, caching, container orchestration, and serverless
compute. Includes monitoring integration with Prometheus, Grafana Cloud,
and Datadog.

---

## AWS Deployment

### Architecture Overview

```
                        ┌──────────────────────────┐
 Users ──> ALB ──────> │  EKS Cluster              │
                        │  ┌─────┐  ┌──────┐       │
                        │  │ API │  │ Web  │       │
                        │  └──┬──┘  └──────┘       │
                        │     │                     │
                        │  ┌──┴──────────────────┐  │
                        │  │ K8s Operator         │  │
                        │  │  └─> Worker Pods     │  │
                        │  └──────────────────────┘  │
                        └──────────┬────────┬────────┘
                                   │        │
                            ┌──────┴──┐  ┌──┴──────────┐
                            │ RDS     │  │ ElastiCache  │
                            │ PG 16   │  │ Redis 7      │
                            └─────────┘  └──────────────┘
```

### EKS Cluster Setup

Create an EKS cluster:

```bash
eksctl create cluster \
  --name loadtest-cluster \
  --version 1.29 \
  --region us-east-1 \
  --nodegroup-name workers \
  --node-type m6i.xlarge \
  --nodes 3 \
  --nodes-min 2 \
  --nodes-max 10 \
  --managed
```

Verify the cluster:

```bash
kubectl get nodes
```

Install the Helm chart:

```bash
helm install loadtest ./helm/load-testing-platform -f aws-values.yaml
```

### RDS PostgreSQL Configuration

Create an RDS PostgreSQL instance:

```bash
aws rds create-db-instance \
  --db-instance-identifier loadtest-db \
  --db-instance-class db.r6g.large \
  --engine postgres \
  --engine-version 16.4 \
  --master-username loadtest \
  --master-user-password "$(openssl rand -hex 16)" \
  --allocated-storage 100 \
  --storage-type gp3 \
  --vpc-security-group-ids sg-xxxxxxxx \
  --db-subnet-group-name loadtest-subnet-group \
  --backup-retention-period 7 \
  --multi-az \
  --storage-encrypted
```

Wait for the instance to become available:

```bash
aws rds wait db-instance-available --db-instance-identifier loadtest-db
```

Get the endpoint:

```bash
aws rds describe-db-instances \
  --db-instance-identifier loadtest-db \
  --query 'DBInstances[0].Endpoint.Address' \
  --output text
```

### ElastiCache Redis Configuration

Create an ElastiCache Redis cluster:

```bash
aws elasticache create-replication-group \
  --replication-group-id loadtest-redis \
  --replication-group-description "LoadTest Platform Redis" \
  --engine redis \
  --engine-version 7.1 \
  --cache-node-type cache.r6g.large \
  --num-cache-clusters 2 \
  --automatic-failover-enabled \
  --at-rest-encryption-enabled \
  --transit-encryption-enabled \
  --cache-subnet-group-name loadtest-subnet-group \
  --security-group-ids sg-xxxxxxxx
```

Get the primary endpoint:

```bash
aws elasticache describe-replication-groups \
  --replication-group-id loadtest-redis \
  --query 'ReplicationGroups[0].NodeGroups[0].PrimaryEndpoint.Address' \
  --output text
```

### AWS Values File

Create `aws-values.yaml`:

```yaml
api:
  image:
    repository: 123456789012.dkr.ecr.us-east-1.amazonaws.com/loadtest/api
    tag: "0.1.0"
  replicas: 3
  port: 3000
  env:
    NODE_ENV: production
    LOG_LEVEL: info
  resources:
    requests:
      cpu: 500m
      memory: 1Gi
    limits:
      cpu: "2"
      memory: 2Gi

web:
  image:
    repository: 123456789012.dkr.ecr.us-east-1.amazonaws.com/loadtest/web
    tag: "0.1.0"
  replicas: 2
  port: 3001

operator:
  image:
    repository: 123456789012.dkr.ecr.us-east-1.amazonaws.com/loadtest/operator
    tag: "0.1.0"

postgres:
  enabled: false  # Using RDS

redis:
  enabled: false  # Using ElastiCache

config:
  databaseName: loadtest
  redisUrl: "rediss://loadtest-redis.xxxxxx.use1.cache.amazonaws.com:6379"

secrets:
  jwtSecret: "generated-secret-here"
  databaseUser: loadtest
  databasePassword: "rds-password-here"

ingress:
  enabled: true
  className: alb
  host: loadtest.example.com
  tls: true
  annotations:
    alb.ingress.kubernetes.io/scheme: internet-facing
    alb.ingress.kubernetes.io/target-type: ip
    alb.ingress.kubernetes.io/certificate-arn: arn:aws:acm:us-east-1:123456789012:certificate/xxxxx
    alb.ingress.kubernetes.io/listen-ports: '[{"HTTPS":443}]'
    alb.ingress.kubernetes.io/ssl-redirect: "443"
```

### Lambda Workers

For serverless execution as an alternative to Kubernetes worker pods:

**IAM Role:**

```bash
aws iam create-role \
  --role-name loadtest-lambda-worker \
  --assume-role-policy-document file://lambda-trust-policy.json

aws iam attach-role-policy \
  --role-name loadtest-lambda-worker \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaVPCAccessExecutionRole
```

`lambda-trust-policy.json`:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "lambda.amazonaws.com" },
    "Action": "sts:AssumeRole"
  }]
}
```

**Deploy the Lambda function:**

```bash
# Build the engine worker for Lambda
cd packages/engine
npm run build:lambda

# Create the function
aws lambda create-function \
  --function-name loadtest-worker \
  --runtime nodejs22.x \
  --handler dist/worker/lambda-handler.handler \
  --role arn:aws:iam::123456789012:role/loadtest-lambda-worker \
  --memory-size 1024 \
  --timeout 900 \
  --vpc-config SubnetIds=subnet-xxx,SecurityGroupIds=sg-xxx \
  --environment "Variables={
    REDIS_URL=rediss://loadtest-redis.xxx.cache.amazonaws.com:6379,
    API_URL=https://loadtest.example.com
  }" \
  --zip-file fileb://dist/lambda-worker.zip
```

### S3 for Report Storage

Configure S3 for storing large test reports and exported data:

```bash
aws s3 mb s3://loadtest-reports-us-east-1

aws s3api put-bucket-lifecycle-configuration \
  --bucket loadtest-reports-us-east-1 \
  --lifecycle-configuration '{
    "Rules": [{
      "ID": "expire-old-reports",
      "Status": "Enabled",
      "Expiration": { "Days": 365 },
      "Transitions": [{
        "Days": 90,
        "StorageClass": "GLACIER_IR"
      }]
    }]
  }'
```

Add to the API environment:

```yaml
  env:
    REPORT_STORAGE: s3
    S3_BUCKET: loadtest-reports-us-east-1
    S3_REGION: us-east-1
```

### Cost Optimization

- **Spot instances for worker nodes:** Add a spot instance node group for load
  test worker pods:

```bash
eksctl create nodegroup \
  --cluster loadtest-cluster \
  --name spot-workers \
  --node-type m6i.2xlarge \
  --nodes 0 \
  --nodes-min 0 \
  --nodes-max 20 \
  --managed \
  --spot \
  --instance-types m6i.2xlarge,m5.2xlarge,m5a.2xlarge
```

Label spot nodes and configure worker pods to prefer them:

```yaml
# In the LoadTest CRD
spec:
  worker:
    nodeSelector:
      eks.amazonaws.com/capacityType: SPOT
    tolerations:
      - key: "spot"
        operator: "Equal"
        value: "true"
        effect: "NoSchedule"
```

- **Reserved capacity for API/web:** Use reserved instances or savings plans
  for the always-on API and web servers.
- **Scale down non-production hours:** Use a Kubernetes CronJob or Karpenter
  to scale down to minimum nodes outside business hours.

---

## Google Cloud Deployment

### GKE Setup

Create a GKE cluster:

```bash
gcloud container clusters create loadtest-cluster \
  --zone us-central1-a \
  --machine-type e2-standard-4 \
  --num-nodes 3 \
  --min-nodes 2 \
  --max-nodes 10 \
  --enable-autoscaling \
  --enable-network-policy \
  --release-channel regular
```

Get credentials:

```bash
gcloud container clusters get-credentials loadtest-cluster --zone us-central1-a
```

Install the Helm chart:

```bash
helm install loadtest ./helm/load-testing-platform -f gcp-values.yaml
```

### Cloud SQL PostgreSQL

Create a Cloud SQL instance:

```bash
gcloud sql instances create loadtest-db \
  --database-version=POSTGRES_16 \
  --tier=db-custom-2-8192 \
  --region=us-central1 \
  --availability-type=REGIONAL \
  --storage-size=100GB \
  --storage-auto-increase \
  --backup-start-time=02:00 \
  --enable-point-in-time-recovery

gcloud sql users set-password postgres \
  --instance=loadtest-db \
  --password="$(openssl rand -hex 16)"

gcloud sql databases create loadtest \
  --instance=loadtest-db
```

Use the Cloud SQL Auth Proxy for secure connections:

```bash
# Install the proxy as a sidecar in the API deployment
# Add to your values file:
api:
  sidecars:
    - name: cloud-sql-proxy
      image: gcr.io/cloud-sql-connectors/cloud-sql-proxy:2
      args:
        - "--private-ip"
        - "--structured-logs"
        - "PROJECT_ID:us-central1:loadtest-db"
```

### Memorystore Redis

Create a Memorystore Redis instance:

```bash
gcloud redis instances create loadtest-redis \
  --size=2 \
  --region=us-central1 \
  --redis-version=redis_7_0 \
  --tier=STANDARD_HA
```

Get the host:

```bash
gcloud redis instances describe loadtest-redis \
  --region=us-central1 \
  --format='value(host)'
```

### Cloud Run Alternative

For smaller deployments, deploy the API on Cloud Run:

```bash
gcloud run deploy loadtest-api \
  --image us-central1-docker.pkg.dev/PROJECT_ID/loadtest/api:0.1.0 \
  --platform managed \
  --region us-central1 \
  --port 3100 \
  --min-instances 1 \
  --max-instances 10 \
  --memory 1Gi \
  --cpu 2 \
  --set-env-vars "DATABASE_URL=postgresql://...,REDIS_URL=redis://...,JWT_SECRET=..." \
  --allow-unauthenticated
```

### GCS for Report Storage

```bash
gsutil mb -l us-central1 gs://loadtest-reports

gsutil lifecycle set - gs://loadtest-reports << 'EOF'
{
  "rule": [{
    "action": {"type": "Delete"},
    "condition": {"age": 365}
  }, {
    "action": {"type": "SetStorageClass", "storageClass": "NEARLINE"},
    "condition": {"age": 90}
  }]
}
EOF
```

---

## Azure Deployment

### AKS Setup

Create an AKS cluster:

```bash
az aks create \
  --resource-group loadtest-rg \
  --name loadtest-cluster \
  --node-count 3 \
  --min-count 2 \
  --max-count 10 \
  --enable-cluster-autoscaler \
  --node-vm-size Standard_D4s_v5 \
  --network-plugin azure \
  --generate-ssh-keys
```

Get credentials:

```bash
az aks get-credentials --resource-group loadtest-rg --name loadtest-cluster
```

Install the Helm chart:

```bash
helm install loadtest ./helm/load-testing-platform -f azure-values.yaml
```

### Azure Database for PostgreSQL

Create a Flexible Server:

```bash
az postgres flexible-server create \
  --resource-group loadtest-rg \
  --name loadtest-db \
  --version 16 \
  --sku-name Standard_D2s_v3 \
  --storage-size 128 \
  --admin-user loadtest \
  --admin-password "$(openssl rand -hex 16)" \
  --tier GeneralPurpose \
  --high-availability ZoneRedundant

az postgres flexible-server db create \
  --resource-group loadtest-rg \
  --server-name loadtest-db \
  --database-name loadtest
```

Get the connection string:

```bash
az postgres flexible-server show \
  --resource-group loadtest-rg \
  --name loadtest-db \
  --query "fullyQualifiedDomainName" \
  --output tsv
```

### Azure Cache for Redis

```bash
az redis create \
  --resource-group loadtest-rg \
  --name loadtest-redis \
  --sku Standard \
  --vm-size C2 \
  --enable-non-ssl-port false \
  --minimum-tls-version 1.2
```

Get the connection details:

```bash
az redis show \
  --resource-group loadtest-rg \
  --name loadtest-redis \
  --query "hostName" --output tsv

az redis list-keys \
  --resource-group loadtest-rg \
  --name loadtest-redis \
  --query "primaryKey" --output tsv
```

### Azure Container Instances Alternative

For evaluation or light workloads, deploy without Kubernetes:

```bash
az container create \
  --resource-group loadtest-rg \
  --name loadtest-api \
  --image your-registry.azurecr.io/loadtest/api:0.1.0 \
  --cpu 2 \
  --memory 4 \
  --ports 3100 \
  --ip-address Public \
  --environment-variables \
    DATABASE_URL="postgresql://..." \
    REDIS_URL="rediss://..." \
    JWT_SECRET="..." \
    NODE_ENV="production"
```

---

## Monitoring Integration

### Prometheus Remote Write

Configure the API to push metrics to a Prometheus-compatible remote endpoint:

```yaml
# values.yaml or environment variables
api:
  env:
    PROMETHEUS_REMOTE_WRITE_URL: "https://prometheus.example.com/api/v1/write"
    PROMETHEUS_REMOTE_WRITE_USER: "your-username"
    PROMETHEUS_REMOTE_WRITE_PASSWORD: "your-password"
```

Or configure Prometheus server to scrape the API:

```yaml
# prometheus.yml
scrape_configs:
  - job_name: 'loadtest-api'
    kubernetes_sd_configs:
      - role: endpoints
    relabel_configs:
      - source_labels: [__meta_kubernetes_service_label_app_kubernetes_io_component]
        regex: api
        action: keep
      - source_labels: [__meta_kubernetes_pod_container_port_name]
        regex: http
        action: keep
```

### Grafana Cloud Configuration

Configure the platform to push metrics to Grafana Cloud:

```yaml
api:
  env:
    GRAFANA_CLOUD_ENABLED: "true"
    GRAFANA_CLOUD_URL: "https://prometheus-prod-01-us-east-0.grafana.net/api/prom/push"
    GRAFANA_CLOUD_USER: "123456"
    GRAFANA_CLOUD_API_KEY: "glc_xxx..."
```

Import the LoadTest Platform dashboard in Grafana:

1. Open Grafana > Dashboards > Import
2. Upload the dashboard JSON from `monitoring/grafana-dashboard.json`
3. Select the Prometheus data source
4. Save

The dashboard includes panels for:
- Active test runs and virtual users
- API request rate and latency
- Database connection pool utilization
- Redis memory and throughput
- Worker pod status and resource usage
- Test pass/fail rate over time

### Datadog Integration

Configure the platform to export metrics to Datadog:

```yaml
api:
  env:
    DATADOG_ENABLED: "true"
    DATADOG_API_KEY: "your-datadog-api-key"
    DATADOG_SITE: "datadoghq.com"  # or datadoghq.eu, us3.datadoghq.com, etc.
    DATADOG_METRICS_PREFIX: "loadtest"
```

Or use the Datadog Agent as a sidecar:

```yaml
api:
  sidecars:
    - name: datadog-agent
      image: gcr.io/datadoghq/agent:7
      env:
        - name: DD_API_KEY
          valueFrom:
            secretKeyRef:
              name: datadog-secret
              key: api-key
        - name: DD_DOGSTATSD_NON_LOCAL_TRAFFIC
          value: "true"
      ports:
        - containerPort: 8125
          name: dogstatsd
          protocol: UDP
```

Key metrics exported to Datadog:

| Metric | Type | Description |
|--------|------|-------------|
| `loadtest.api.requests` | Count | API requests by method and status |
| `loadtest.api.latency` | Distribution | API request duration |
| `loadtest.runs.active` | Gauge | Currently running tests |
| `loadtest.runs.vus` | Gauge | Active virtual users |
| `loadtest.runs.completed` | Count | Completed test runs |
| `loadtest.workers.active` | Gauge | Active worker pods |

### Custom Dashboard Templates

Each cloud provider has a recommended monitoring setup:

**AWS CloudWatch:**

```bash
# Create a CloudWatch dashboard
aws cloudwatch put-dashboard \
  --dashboard-name LoadTestPlatform \
  --dashboard-body file://monitoring/cloudwatch-dashboard.json
```

**Google Cloud Monitoring:**

```bash
# Import the monitoring dashboard
gcloud monitoring dashboards create \
  --config-from-file=monitoring/gcp-dashboard.json
```

**Azure Monitor:**

```bash
# Create a workbook
az monitor app-insights workbook create \
  --resource-group loadtest-rg \
  --display-name "LoadTest Platform" \
  --serialized-data @monitoring/azure-workbook.json
```

---

## Cross-Cloud Comparison

| Feature | AWS | Google Cloud | Azure |
|---------|-----|-------------|-------|
| Kubernetes | EKS | GKE | AKS |
| PostgreSQL | RDS | Cloud SQL | Azure DB for PostgreSQL |
| Redis | ElastiCache | Memorystore | Azure Cache for Redis |
| Serverless | Lambda | Cloud Run | Container Instances |
| Object Storage | S3 | GCS | Blob Storage |
| Load Balancer | ALB | Cloud Load Balancing | Application Gateway |
| TLS Certificates | ACM | Managed Certificates | App Service Certificates |
| Secrets | Secrets Manager | Secret Manager | Key Vault |
| Monitoring | CloudWatch | Cloud Monitoring | Azure Monitor |
| Spot/Preemptible | Spot Instances | Spot VMs | Spot VMs |

---

## Troubleshooting

### EKS Pods Cannot Reach RDS

Verify security groups allow traffic from the EKS node security group to the
RDS security group on port 5432:

```bash
aws ec2 describe-security-groups --group-ids sg-xxx \
  --query 'SecurityGroups[0].IpPermissions'
```

### GKE Pods Cannot Reach Cloud SQL

Ensure the Cloud SQL Auth Proxy sidecar is running and the service account has
the `cloudsql.client` role:

```bash
gcloud projects add-iam-policy-binding PROJECT_ID \
  --member="serviceAccount:loadtest-sa@PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/cloudsql.client"
```

### AKS Cannot Pull Images from ACR

Attach the ACR to the AKS cluster:

```bash
az aks update \
  --resource-group loadtest-rg \
  --name loadtest-cluster \
  --attach-acr your-registry
```

### High Latency to Managed Redis

Ensure the Redis instance is in the same region and VPC/VNet as the Kubernetes
cluster. Cross-region Redis traffic adds significant latency. For ElastiCache,
verify the subnet group matches the EKS VPC subnets.

### Lambda Worker Timeout

Lambda functions have a maximum execution time of 15 minutes. For longer tests,
use the chunked execution mode where the worker processes a time slice and
reports partial results. Configure the platform to chain multiple Lambda
invocations for tests exceeding 15 minutes.
