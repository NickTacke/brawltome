import type { RequestJson } from './request'
import { withQuery } from './request'
import type { GuildAnswer, GuildOrder, GuildsAnswer } from './types'

export type GuildsOptions = {
  /** `lastWeek` when left out, the game's own weekly ranking */
  order?: GuildOrder
  /** the first one when left out */
  page?: number
  /** up to 100, which it is when left out */
  perPage?: number
}

export type GuildCalls = {
  /** a guild with its points, its places and all its members */
  getGuild(id: number): Promise<GuildAnswer>
  /** the best guilds, in one of four orders */
  getGuilds(options?: GuildsOptions): Promise<GuildsAnswer>
}

export function createGuildCalls(requestJson: RequestJson): GuildCalls {
  return {
    getGuild: (id) => requestJson<GuildAnswer>(`/guilds/${encodeURIComponent(id)}`),
    getGuilds: ({ order, page, perPage } = {}) =>
      requestJson<GuildsAnswer>(withQuery('/guilds', { order, page, perPage })),
  }
}
