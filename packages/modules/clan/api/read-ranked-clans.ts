import type { RankedClanListContract } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import type { RankedClansPage } from '../db/list-ranked-clans'
import { listRankedClans } from '../db/list-ranked-clans'
import { tierOfClan } from '../domain/clan-tier'

const rankedClanPageSize = 30

function toRankedClanList(result: RankedClansPage, page: number): RankedClanListContract {
  return {
    page,
    pageSize: rankedClanPageSize,
    hasMore: page * rankedClanPageSize < result.totalRows,
    totalRows: result.totalRows,
    entries: result.rows.map(({ clanXp, ...clan }) => ({ ...clan, tier: tierOfClan(clanXp).tier })),
  }
}

export async function readRankedClans(database: Database, page: number): Promise<RankedClanListContract> {
  const result = await listRankedClans(database, { page, pageSize: rankedClanPageSize })

  return toRankedClanList(result, page)
}
