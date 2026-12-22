import type { ReplayVisibility } from '@brawltome/contracts'
import { sql } from 'drizzle-orm'
import { boolean, char, integer, pgSchema, timestamp, uuid, varchar } from 'drizzle-orm/pg-core'

// every column of each table the code uses, since tests/tables.test.ts compares them all with the database;
// defaults, checks and indexes stay in the migrations

export const replayApiSchema = pgSchema('replay_api')

export const clients = replayApiSchema.table('clients', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 64 }).notNull(),
  keyHash: char('key_hash', { length: 64 }).notNull(),
  keyPrefix: varchar('key_prefix', { length: 8 }).notNull(),
  status: varchar('status', { length: 8 }).notNull().default('active'),
  dailyParseLimit: integer('daily_parse_limit').notNull(),
  requestLimitPerWindow: integer('request_limit_per_window').notNull(),
  isPublic: boolean('is_public').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})

export const parses = replayApiSchema.table('parses', {
  id: uuid('id').primaryKey().defaultRandom(),
  clientId: uuid('client_id').notNull(),
  digest: varchar('digest', { length: 71 }).notNull(),
  visibility: varchar('visibility', { length: 7 }).$type<ReplayVisibility>().notNull().default('public'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})
