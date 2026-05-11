import { pgTable, uuid, varchar, integer, smallint, doublePrecision, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { testRuns } from './test-runs';

export const metricBuckets = pgTable('metric_buckets', {
  id: uuid('id').primaryKey().defaultRandom(),
  testRunId: uuid('test_run_id').notNull().references(() => testRuns.id, { onDelete: 'cascade' }),
  bucketStart: timestamp('bucket_start', { withTimezone: true }).notNull(),
  bucketSeconds: integer('bucket_seconds').notNull().default(10),
  method: varchar('method', { length: 10 }),
  urlPattern: varchar('url_pattern', { length: 2048 }),
  statusCode: smallint('status_code'),
  protocol: varchar('protocol', { length: 20 }).default('http'),
  requestCount: integer('request_count').notNull().default(0),
  errorCount: integer('error_count').notNull().default(0),
  avgMs: doublePrecision('avg_ms'),
  p50Ms: doublePrecision('p50_ms'),
  p90Ms: doublePrecision('p90_ms'),
  p95Ms: doublePrecision('p95_ms'),
  p99Ms: doublePrecision('p99_ms'),
  minMs: doublePrecision('min_ms'),
  maxMs: doublePrecision('max_ms'),
  protocolMetrics: jsonb('protocol_metrics'),
  activeVus: integer('active_vus'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('metric_buckets_run_start_idx').on(table.testRunId, table.bucketStart),
  index('metric_buckets_run_method_url_idx').on(table.testRunId, table.method, table.urlPattern),
]);
