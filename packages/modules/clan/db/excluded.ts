import type { SQL } from 'drizzle-orm'
import { sql } from 'drizzle-orm'
import type { PgColumn } from 'drizzle-orm/pg-core'

export function excluded(column: PgColumn): SQL {
  return sql`excluded.${sql.identifier(column.name)}`
}
