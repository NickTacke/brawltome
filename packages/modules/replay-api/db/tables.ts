import type { ReplayVisibility } from '@brawltome/contracts'
import { sql } from 'drizzle-orm'
import { boolean, date, integer, pgSchema, primaryKey, timestamp, uuid, varchar } from 'drizzle-orm/pg-core'

// every column of each table the code uses, since tests/tables.test.ts compares them all with the database;
// defaults, checks and indexes stay in the migrations

export const replayApiSchema = pgSchema('replay_api')

export const clientLimits = replayApiSchema.table('client_limits', {
  clientId: uuid('client_id').primaryKey(),
  dailyParseLimit: integer('daily_parse_limit').notNull(),
  isPublic: boolean('is_public').notNull(),
})

export const dailyFiles = replayApiSchema.table(
  'daily_files',
  {
    clientId: uuid('client_id').notNull(),
    day: date('day').notNull(),
    files: integer('files').notNull(),
  },
  (table) => [primaryKey({ columns: [table.clientId, table.day] })],
)

export const parses = replayApiSchema.table('parses', {
  id: uuid('id').primaryKey().defaultRandom(),
  clientId: uuid('client_id').notNull(),
  digest: varchar('digest', { length: 71 }).notNull(),
  visibility: varchar('visibility', { length: 7 }).$type<ReplayVisibility>().notNull().default('public'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})
