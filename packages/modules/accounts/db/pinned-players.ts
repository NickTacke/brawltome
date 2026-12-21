import type { Sql, TransactionSql } from '@brawltome/foundation'
import type { PinnedPlayer } from '../domain/accounts'
import { InvalidPinnedPlayerError, MAX_PINNED_PLAYERS } from '../domain/accounts'

interface PinnedPlayerRow {
  brawlhalla_id: number
  position: number
  pinned_at: Date
}

export async function readPinnedPlayers(client: Sql | TransactionSql, accountId: string): Promise<PinnedPlayer[]> {
  const rows = await client.unsafe<PinnedPlayerRow[]>(
    `SELECT brawlhalla_id::int, position, pinned_at
     FROM accounts.pinned_players
     WHERE account_id = $1
     ORDER BY position, brawlhalla_id`,
    [accountId],
  )

  return rows.map(mapPinnedPlayer)
}

export async function pinPlayer(client: Sql, accountId: string, brawlhallaId: number): Promise<PinnedPlayer> {
  return client.begin(async (transaction) => {
    await lockPinnedPlayers(transaction, accountId)

    const [primaryPlayer] = await transaction.unsafe<Array<{ brawlhalla_id: number }>>(
      `SELECT brawlhalla_id::int
       FROM accounts.primary_players
       WHERE account_id = $1`,
      [accountId],
    )

    const pinnedPlayers = await readPinnedPlayers(transaction, accountId)
    const existing = pinnedPlayers.find((player) => player.brawlhallaId === brawlhallaId)

    if (existing) {
      return existing
    }

    const managedPinnedPlayers = pinnedPlayers.filter(
      ({ brawlhallaId: pinnedBrawlhallaId }) => pinnedBrawlhallaId !== primaryPlayer?.brawlhalla_id,
    )

    if (managedPinnedPlayers.length >= MAX_PINNED_PLAYERS) {
      throw new InvalidPinnedPlayerError(`Pinned Players cannot exceed ${MAX_PINNED_PLAYERS}`)
    }

    const [pinnedPlayer] = await transaction.unsafe<PinnedPlayerRow[]>(
      `INSERT INTO accounts.pinned_players (account_id, brawlhalla_id, position)
       VALUES ($1, $2, $3)
       RETURNING brawlhalla_id::int, position, pinned_at`,
      [accountId, brawlhallaId, pinnedPlayers.length],
    )

    if (!pinnedPlayer) {
      throw new Error('Failed to pin player')
    }

    return mapPinnedPlayer(pinnedPlayer)
  })
}

export async function unpinPlayer(client: Sql, accountId: string, brawlhallaId: number): Promise<void> {
  await client.begin(async (transaction) => {
    await lockPinnedPlayers(transaction, accountId)

    const [removed] = await transaction.unsafe<Array<{ position: number }>>(
      `DELETE FROM accounts.pinned_players
       WHERE account_id = $1 AND brawlhalla_id = $2
       RETURNING position`,
      [accountId, brawlhallaId],
    )

    if (!removed) {
      return
    }

    await transaction.unsafe(
      `UPDATE accounts.pinned_players
       SET position = position - 1
       WHERE account_id = $1 AND position > $2`,
      [accountId, removed.position],
    )
  })
}

export async function reorderPinnedPlayers(
  client: Sql,
  accountId: string,
  orderedBrawlhallaIds: readonly number[],
): Promise<PinnedPlayer[]> {
  return client.begin(async (transaction) => {
    await lockPinnedPlayers(transaction, accountId)
    const current = await readPinnedPlayers(transaction, accountId)
    const currentIds = current.map(({ brawlhallaId }) => brawlhallaId).sort((left, right) => left - right)
    const requestedIds = [...orderedBrawlhallaIds].sort((left, right) => left - right)

    if (
      currentIds.length !== requestedIds.length ||
      currentIds.some((brawlhallaId, index) => brawlhallaId !== requestedIds[index])
    ) {
      throw new InvalidPinnedPlayerError('Pinned Player order must contain the complete pinned collection')
    }

    const [primaryPlayer] = await transaction.unsafe<Array<{ brawlhalla_id: number }>>(
      `SELECT brawlhalla_id::int
       FROM accounts.primary_players
       WHERE account_id = $1`,
      [accountId],
    )

    const retainedPrimary = current.find(({ brawlhallaId }) => brawlhallaId === primaryPlayer?.brawlhalla_id)

    if (retainedPrimary && orderedBrawlhallaIds.indexOf(retainedPrimary.brawlhallaId) !== retainedPrimary.order) {
      throw new InvalidPinnedPlayerError('Primary Player position cannot be changed')
    }

    await transaction.unsafe(
      `UPDATE accounts.pinned_players pinned
       SET position = requested.position
       FROM (
         SELECT brawlhalla_id, ordinality::int - 1 AS position
         FROM unnest($2::bigint[]) WITH ORDINALITY AS ordered(brawlhalla_id, ordinality)
       ) requested
       WHERE pinned.account_id = $1 AND pinned.brawlhalla_id = requested.brawlhalla_id`,
      [accountId, orderedBrawlhallaIds],
    )

    return readPinnedPlayers(transaction, accountId)
  })
}

async function lockPinnedPlayers(transaction: TransactionSql, accountId: string): Promise<void> {
  await transaction.unsafe('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`account:${accountId}`])
}

function mapPinnedPlayer({ brawlhalla_id, position, pinned_at }: PinnedPlayerRow): PinnedPlayer {
  return {
    brawlhallaId: brawlhalla_id,
    order: position,
    pinnedAt: pinned_at,
  }
}
