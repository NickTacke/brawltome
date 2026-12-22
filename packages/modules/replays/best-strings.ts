import type { MatchInsights, MatchStringContract } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import { readMatchInsightsFor } from './insights'
import type { ReplaysDeps } from './model'

// each player's hardest string, worked out from the match's insights and kept with its players for the match lists.
// a player's best_string is null until then, and json's own null once they turn out to have landed none

type Punish = MatchInsights['insights']['punishes'][number]

// by slot; a player who landed no string isn't in it
export function bestStringsOf(insights: MatchInsights | null): Map<number, MatchStringContract> {
  const hardest = new Map<number, Punish>()

  for (const punish of insights?.insights.punishes ?? []) {
    const isString = punish.hits.length > 1

    if (isString && punish.damage > (hardest.get(punish.attacker)?.damage ?? 0)) {
      hardest.set(punish.attacker, punish)
    }
  }

  return new Map([...hardest].map(([slot, punish]) => [slot, stringOf(punish)]))
}

function stringOf({ damage, hits }: Punish): MatchStringContract {
  return { damage: Math.round(damage), moves: hits.map(({ move, weapon }) => ({ move, weapon })) }
}

// throws when the match's insights can't be worked out
export async function workOutBestStrings(
  deps: Pick<ReplaysDeps, 'database' | 'objectStore' | 'artStore' | 'logger'>,
  matchId: string,
): Promise<void> {
  const insights = await readMatchInsightsFor(deps, matchId)

  await storeBestStrings(deps.database.sql, matchId, bestStringsOf(insights))
}

async function storeBestStrings(
  sql: Sql,
  matchId: string,
  bestStrings: Map<number, MatchStringContract>,
): Promise<void> {
  const bySlot = JSON.stringify(Object.fromEntries(bestStrings))

  await sql`
    UPDATE replays.match_players
    SET best_string = coalesce(${bySlot}::text::jsonb -> slot::text, 'null'::jsonb)
    WHERE match_id = ${matchId}
  `
}
