import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { createHash } from 'node:crypto';
import {
  organizations,
  users,
  organizationMembers,
  projects,
  environments,
  scenarios,
  testRuns,
} from '../src/schema/index.js';

const DATABASE_URL = process.env.DATABASE_URL || 'postgres://loadtest:loadtest_dev@localhost:5433/loadtest';

async function seed() {
  const client = postgres(DATABASE_URL);
  const db = drizzle(client);

  console.log('Seeding development data...');

  const [org] = await db.insert(organizations).values({
    name: 'Acme Corp',
    slug: 'acme-corp',
    settings: { plan: 'pro', maxVus: 10000 },
  }).returning();

  const [user] = await db.insert(users).values({
    email: 'admin@acme.test',
    displayName: 'Admin User',
    passwordHash: '$2b$10$placeholder.hash.for.dev.seed.only',
    authConfig: {},
    preferences: { theme: 'dark', timezone: 'America/New_York' },
  }).returning();

  await db.insert(organizationMembers).values({
    organizationId: org.id,
    userId: user.id,
    role: 'owner',
    permissions: [],
  });

  const [project] = await db.insert(projects).values({
    organizationId: org.id,
    name: 'Checkout API',
    slug: 'checkout-api',
    description: 'Load testing for the checkout service',
    config: { defaultDuration: 300, defaultVus: 100 },
    createdBy: user.id,
  }).returning();

  await db.insert(environments).values({
    projectId: project.id,
    name: 'staging',
    baseUrl: 'https://staging.acme.test',
    config: { headers: { 'X-Test-Env': 'staging' } },
  });

  const scriptContent = `import { http, check, sleep } from '@loadtest/core';

export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '1m', target: 50 },
    { duration: '10s', target: 0 },
  ],
  thresholds: {
    'http_req_duration': ['p(95)<500'],
  },
};

export default function () {
  const res = http.get('https://staging.acme.test/api/products');
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}`;

  const scriptHash = createHash('sha256').update(scriptContent).digest('hex');

  const [scenario] = await db.insert(scenarios).values({
    projectId: project.id,
    name: 'Product Listing Load Test',
    description: 'Simulates users browsing the product catalog',
    scriptLanguage: 'javascript',
    scriptContent,
    scriptHash,
    version: 1,
    protocol: 'http',
    protocolConfig: {},
    createdBy: user.id,
  }).returning();

  await db.insert(testRuns).values({
    projectId: project.id,
    scenarioId: scenario.id,
    organizationId: org.id,
    status: 'completed',
    durationSeconds: 100,
    targetVus: 50,
    executionMode: 'local',
    parallelism: 1,
    executionConfig: {},
    triggerContext: { type: 'manual' },
    startedAt: new Date(Date.now() - 100_000),
    completedAt: new Date(),
    pass: true,
    summaryMetrics: {
      total_requests: 4500,
      total_errors: 12,
      error_rate: 0.0027,
      rps: 45,
      avg_ms: 85,
      p50_ms: 72,
      p90_ms: 145,
      p95_ms: 210,
      p99_ms: 480,
      max_ms: 1200,
      duration_actual_seconds: 100,
      peak_vus: 50,
    },
  });

  console.log('Seed complete.');
  console.log(`  Organization: ${org.name} (${org.id})`);
  console.log(`  User: ${user.email} (${user.id})`);
  console.log(`  Project: ${project.name} (${project.id})`);
  console.log(`  Scenario: ${scenario.name} (${scenario.id})`);

  await client.end();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
