import { sql } from 'drizzle-orm'
import { char, integer, pgSchema, timestamp, uuid, varchar } from 'drizzle-orm/pg-core'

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
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})
