import type { RequestJson } from './request'
import { withQuery } from './request'
import type { LegendPlayersAnswer, LegendPlayersRegion, PlayerLegendPlaces } from './types'

export type LegendPlayersOptions = {
  /** like `EU`; every region together when left out */
  region?: LegendPlayersRegion | (string & {})
  /** 50 players to a page, the first one when left out */
  page?: number
}

export type LegendCalls = {
  /** the best players of a legend this season, by its name, like `Wu Shang`, or its id */
  getLegendPlayers(legend: string | number, options?: LegendPlayersOptions): Promise<LegendPlayersAnswer>
  /** a player's place among the best players of each of their legends, by their Brawlhalla id */
  getLegendPlaces(id: number): Promise<PlayerLegendPlaces>
}

export function createLegendCalls(requestJson: RequestJson): LegendCalls {
  return {
    getLegendPlayers: (legend, { region, page } = {}) =>
      requestJson<LegendPlayersAnswer>(withQuery(`/legends/${encodeURIComponent(legend)}/players`, { region, page })),
    getLegendPlaces: (id) => requestJson<PlayerLegendPlaces>(`/players/${encodeURIComponent(id)}/legend-places`),
  }
}
