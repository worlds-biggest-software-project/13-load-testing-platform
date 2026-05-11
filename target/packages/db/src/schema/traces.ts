import { pgTable, uuid, varchar, doublePrecision, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { testRuns } from './test-runs';

export const traceSamples = pgTable('trace_samples', {
  id: uuid('id').primaryKey().defaultRandom(),
  testRunId: uuid('test_run_id').notNull().references(() => testRuns.id, { onDelete: 'cascade' }),
  method: varchar('method', { length: 10 }).notNull(),
  url: varchar('url', { length: 2048 }).notNull(),
  responseTimeMs: doublePrecision('response_time_ms').notNull(),
  sampledAt: timestamp('sampled_at', { withTimezone: true }).notNull(),
  traceContext: jsonb('trace_context').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('trace_samples_run_response_idx').on(table.testRunId, table.responseTimeMs),
  index('trace_samples_trace_context_idx').using('gin', table.traceContext),
]);
