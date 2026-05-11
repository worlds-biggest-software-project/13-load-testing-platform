import { pgTable, uuid, doublePrecision, timestamp, jsonb } from 'drizzle-orm/pg-core';
import { testRuns } from './test-runs';

export const runCosts = pgTable('run_costs', {
  id: uuid('id').primaryKey().defaultRandom(),
  testRunId: uuid('test_run_id').notNull().references(() => testRuns.id, { onDelete: 'cascade' }),
  totalCostUsd: doublePrecision('total_cost_usd').notNull().default(0),
  breakdown: jsonb('breakdown').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
