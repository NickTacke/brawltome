import type { SQL } from 'drizzle-orm'
import { sql } from 'drizzle-orm'
import { customType } from 'drizzle-orm/pg-core'

// drizzle's json columns stringify the value and postgres.js serializes that string again, so Postgres would store
// a json string. postgres.js also types booleans, Dates, bytes and bigints itself, so the json goes as a text
// parameter that postgres.js passes through untouched and is cast in sql
function jsonText(value: unknown, columnType: 'json' | 'jsonb'): SQL {
  const text = JSON.stringify(value)

  return columnType === 'jsonb' ? sql`${text}::text::jsonb` : sql`${text}::text::json`
}

export function jsonb<Data>(name: string) {
  const column = customType<{ data: Data; driverData: Data }>({
    dataType: () => 'jsonb',
    toDriver: (value) => jsonText(value, 'jsonb'),
  })

  return column(name)
}

export function json<Data>(name: string) {
  const column = customType<{ data: Data; driverData: Data }>({
    dataType: () => 'json',
    toDriver: (value) => jsonText(value, 'json'),
  })

  return column(name)
}
