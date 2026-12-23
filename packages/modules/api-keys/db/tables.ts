import { sql } from 'drizzle-orm'
import { char, integer, pgSchema, timestamp, uuid, varchar } from 'drizzle-orm/pg-core'

// every column of each table the code uses, since tests/tables.test.ts compares them all with the database;
// defaults, checks and indexes stay in the migrations

export const apiKeysSchema = pgSchema('api_keys')

export const clients = apiKeysSchema.table('clients', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id'),
  siteName: varchar('site_name', { length: 64 }),
  requestLimitPerWindow: integer('request_limit_per_window').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
})

export const keys = apiKeysSchema.table('keys', {
  id: uuid('id').primaryKey().defaultRandom(),
  clientId: uuid('client_id').notNull(),
  name: varchar('name', { length: 64 }).notNull(),
  keyHash: char('key_hash', { length: 64 }).notNull(),
  keyPrefix: varchar('key_prefix', { length: 8 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
})
