import type { Transaction } from '@brawltome/foundation'
import { clans } from './tables'

// every clan table references clans.clans, so the identity row comes first
export async function ensureClanIdentity(transaction: Transaction, clanId: number): Promise<void> {
  await transaction.insert(clans).values({ clanId }).onConflictDoNothing()
}
