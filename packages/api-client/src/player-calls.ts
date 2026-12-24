import type { RequestJson } from './request'
import type {
  FoundPlayersAnswer,
  LadderAnswer,
  LadderRegion,
  PlayerAnswer,
  PlayerHistory,
  PlayersAnswer,
  RankedMode,
} from './types'

export type HistoryOptions = {
  /** the season running now when left out */
  season?: number
  /** only what came from this time on; a string is an ISO time like `2026-12-23T20:15:00Z` */
  since?: string | Date
  /** every mode when left out */
  mode?: RankedMode
}

export type LadderOptions = {
  /** like `EU`, or `all` for every region together; each region on its own when left out */
  region?: LadderRegion | (string & {})
}

export type PlayerCalls = {
  /** a player's names, and their ranked standing in every mode */
  getPlayer(id: number): Promise<PlayerAnswer>
  /** many players in one request, in the order of the ids; ids BrawlTome never saw are left out */
  getPlayers(ids: readonly number[]): Promise<PlayersAnswer>
  /** players by name, old name or id, best match first */
  findPlayers(query: string): Promise<FoundPlayersAnswer>
  /** one season of rating changes on every ladder they played, and when they played 1v1 */
  getHistory(id: number, options?: HistoryOptions): Promise<PlayerHistory>
  /** how many players stand at each rating this season */
  getLadder(mode: RankedMode, options?: LadderOptions): Promise<LadderAnswer>
}

function withQuery(path: string, values: Record<string, string | number | undefined>): string {
  const parameters = new URLSearchParams()

  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined) {
      parameters.set(name, String(value))
    }
  }

  return parameters.size === 0 ? path : `${path}?${parameters}`
}

function playerPath(id: number): string {
  return `/players/${encodeURIComponent(id)}`
}

export function createPlayerCalls(requestJson: RequestJson): PlayerCalls {
  return {
    getPlayer: (id) => requestJson<PlayerAnswer>(playerPath(id)),
    getPlayers: (ids) => requestJson<PlayersAnswer>(withQuery('/players', { ids: ids.join(',') })),
    findPlayers: (query) => requestJson<FoundPlayersAnswer>(withQuery('/players/search', { query })),
    // async, so a Date that isn't a time rejects like every other failure
    async getHistory(id, { season, since, mode } = {}) {
      const sinceTime = since instanceof Date ? since.toISOString() : since

      return requestJson<PlayerHistory>(withQuery(`${playerPath(id)}/history`, { season, since: sinceTime, mode }))
    },
    getLadder: (mode, { region } = {}) =>
      requestJson<LadderAnswer>(withQuery(`/ladders/${encodeURIComponent(mode)}`, { region })),
  }
}
