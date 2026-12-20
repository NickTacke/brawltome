import type { SQL } from 'drizzle-orm'
import { sql } from 'drizzle-orm'

// only a code and a message, which is how reservation failures have always been stored
export function reservationFailure(code: string, message: string): SQL {
  return sql`${JSON.stringify({ code, message })}::text::jsonb`
}

export const reservationExpiredFailure = reservationFailure(
  'admission_reservation_expired',
  'Admission reservation expired',
)

export function deadLetterReservation(lastError: SQL) {
  return {
    status: 'dead_letter' as const,
    reservationToken: null,
    reservationExpiresAt: null,
    completedAt: sql`clock_timestamp()`,
    updatedAt: sql`clock_timestamp()`,
    lastError,
  }
}
