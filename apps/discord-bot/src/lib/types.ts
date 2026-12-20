import type { ApiClient } from './api'

type Answer<Call extends (...args: never[]) => Promise<unknown>> = Awaited<ReturnType<Call>>

export type PlayerReferenceResponse = NonNullable<Answer<ApiClient['player']['referenceById']>>
export type PlayerRankedResponse = Answer<ApiClient['player']['rankedById']>
export type PlayerCareerResponse = Answer<ApiClient['player']['careerById']>
export type PlayerRefreshResponse = Answer<ApiClient['discord']['refreshPlayer']>
export type CanonicalPlayerResponse = {
  reference: PlayerReferenceResponse
  currentSeason: PlayerRankedResponse
  career: PlayerCareerResponse
}
export type ClanResponse = NonNullable<Answer<ApiClient['clan']['byId']>>
export type ClanRefreshResponse = Answer<ApiClient['discord']['refreshClan']>
export type SearchResponse = Answer<ApiClient['discovery']['search']>
