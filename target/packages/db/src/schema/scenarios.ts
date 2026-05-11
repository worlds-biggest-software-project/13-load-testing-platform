import { pgTable, uuid, varchar, text, integer, timestamp, jsonb } from 'drizzle-orm/pg-core';
import { projects } from './projects';
import { users } from './identity';

export const scenarios = pgTable('scenarios', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  scriptLanguage: varchar('script_language', { length: 20 }).notNull().default('javascript'),
  scriptContent: text('script_content').notNull(),
  scriptHash: varchar('script_hash', { length: 64 }).notNull(),
  version: integer('version').notNull().default(1),
  protocol: varchar('protocol', { length: 50 }).notNull().default('http'),
  protocolConfig: jsonb('protocol_config').notNull().default('{}'),
  generationInfo: jsonb('generation_info'),
  createdBy: uuid('created_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const scenarioSources = pgTable('scenario_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  scenarioId: uuid('scenario_id').notNull().references(() => scenarios.id, { onDelete: 'cascade' }),
  sourceType: varchar('source_type', { length: 50 }).notNull(),
  filename: varchar('filename', { length: 255 }),
  contentType: varchar('content_type', { length: 100 }),
  sourceData: jsonb('source_data'),
  sourceRaw: text('source_raw'),
  fileHash: varchar('file_hash', { length: 64 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
