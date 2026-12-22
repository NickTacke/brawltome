import type { MatchInsights, MatchStringContract } from '@brawltome/contracts'
import type { Sql } from '@brawltome/foundation'
import { insightsOf, logInsightsFailure } from './insights'
import type { StoredMatchRow } from './match-row'
import { findMatchRow } from './match-row'
import type { ReplaysDeps } from './model'

// each player's hardest string, worked out from the match's insights and kept with its players for the match lists.
// a player's best_string is null until then, and json's own null once they turn out to have landed none

// reading a match's line and working its insights out takes well under a second
const TRY_TIMEOUT_MS = 10_000

type BestStringsDeps = Pick<ReplaysDeps, 'database' | 'objectStore' | 'artStore' | 'logger'>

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

// logs instead of throwing, and stops waiting for a store that doesn't answer: the upkeep tries again later
export async function tryBestStrings(
  deps: BestStringsDeps,
  matchId: string,
  timeoutMs = TRY_TIMEOUT_MS,
): Promise<void> {
  try {
    await answeredWithin(timeoutMs, workOutBestStrings(deps, matchId))
  } catch (error) {
    logInsightsFailure(deps.logger, matchId, error)
  }
}

async function answeredWithin(timeoutMs: number, work: Promise<void>): Promise<void> {
  let timer: Timer | undefined

  const timedOut = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`work out the best strings: no answer in ${timeoutMs} ms`)), timeoutMs)
  })

  try {
    await Promise.race([work, timedOut])
  } finally {
    clearTimeout(timer)
  }
}

async function workOutBestStrings(deps: BestStringsDeps, matchId: string): Promise<void> {
  const match = await findMatchRow(deps.database.sql, matchId)

  if (!match) {
    return
  }

  const insights = await insightsOf(deps, match)

  await storeBestStrings(deps.database.sql, match, bestStringsOf(insights))
}

// only while the match still has the line they were worked out from: a re-parse meanwhile stores its own. the match is
// locked before its players, the order a re-parse takes them in
async function storeBestStrings(
  sql: Sql,
  match: Pick<StoredMatchRow, 'id' | 'timelineKey'>,
  bestStrings: Map<number, MatchStringContract>,
): Promise<void> {
  const bySlot = JSON.stringify(Object.fromEntries(bestStrings))

  await sql.begin(async (transaction) => {
    const current = await transaction`
      UPDATE replays.matches SET best_string_timeline_key = timeline_key
      WHERE id = ${match.id} AND timeline_key = ${match.timelineKey}
    `

    if (current.count === 0) {
      return
    }

    await transaction`
      UPDATE replays.match_players
      SET best_string = coalesce(${bySlot}::text::jsonb -> slot::text, 'null'::jsonb)
      WHERE match_id = ${match.id}
    `
  })
}
