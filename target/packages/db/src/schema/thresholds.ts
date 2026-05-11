import { pgTable, uuid, varchar, boolean, doublePrecision, timestamp, jsonb } from 'drizzle-orm/pg-core';
import { scenarios } from './scenarios';
import { testRuns } from './test-runs';

export const thresholds = pgTable('thresholds', {
  id: uuid('id').primaryKey().defaultRandom(),
  scenarioId: uuid('scenario_id').notNull().references(() => scenarios.id, { onDelete: 'cascade' }),
  metricName: varchar('metric_name', { length: 100 }).notNull(),
  aggregation: varchar('aggregation', { length: 20 }).notNull(),
  operator: varchar('operator', { length: 5 }).notNull(),
  value: doublePrecision('value').notNull(),
  abortOnFail: boolean('abort_on_fail').default(false),
  config: jsonb('config').notNull().default('{}'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const thresholdResults = pgTable('threshold_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  testRunId: uuid('test_run_id').notNull().references(() => testRuns.id, { onDelete: 'cascade' }),
  thresholdId: uuid('threshold_id').notNull().references(() => thresholds.id),
  passed: boolean('passed').notNull(),
  actualValue: doublePrecision('actual_value').notNull(),
  evaluatedAt: timestamp('evaluated_at', { withTimezone: true }).notNull().defaultNow(),
});
