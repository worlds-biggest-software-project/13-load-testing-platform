import { pgTable, uuid, varchar, text, integer, boolean, timestamp, jsonb, uniqueIndex, index } from 'drizzle-orm/pg-core';
import { projects } from './projects';
import { environments } from './projects';
import { scenarios } from './scenarios';
import { organizations } from './identity';

export const testRuns = pgTable('test_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id),
  scenarioId: uuid('scenario_id').notNull().references(() => scenarios.id),
  environmentId: uuid('environment_id').references(() => environments.id),
  organizationId: uuid('organization_id').notNull().references(() => organizations.id),
  status: varchar('status', { length: 30 }).notNull().default('pending'),
  durationSeconds: integer('duration_seconds').notNull(),
  targetVus: integer('target_vus').notNull(),
  executionMode: varchar('execution_mode', { length: 30 }).notNull().default('local'),
  parallelism: integer('parallelism').default(1),
  executionConfig: jsonb('execution_config').notNull().default('{}'),
  triggerContext: jsonb('trigger_context').notNull().default('{}'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  pass: boolean('pass'),
  summaryMetrics: jsonb('summary_metrics'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index('test_runs_project_started_idx').on(table.projectId, table.startedAt),
  index('test_runs_scenario_idx').on(table.scenarioId),
  index('test_runs_org_idx').on(table.organizationId),
  index('test_runs_trigger_context_idx').using('gin', table.triggerContext),
]);

export const workers = pgTable('workers', {
  id: uuid('id').primaryKey().defaultRandom(),
  testRunId: uuid('test_run_id').notNull().references(() => testRuns.id, { onDelete: 'cascade' }),
  workerIndex: integer('worker_index').notNull(),
  status: varchar('status', { length: 30 }).notNull().default('pending'),
  vusAssigned: integer('vus_assigned').notNull(),
  runtimeConfig: jsonb('runtime_config').notNull().default('{}'),
  resourceUsage: jsonb('resource_usage'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex('workers_run_index_idx').on(table.testRunId, table.workerIndex),
]);
