import type { ApiKeysRuntime } from '@brawltome/api-keys'
import type { RankedRegion } from '@brawltome/game-data/ranked'

// where the official boards list a player, null for nowhere
export type PlayerBoardPlaces = {
  globalRank: number | null
  regionRank: number | null
  // the modes they are Valhallan in, null for none
  valhallan: {
    oneVsOne: boolean
    fixedTwoVsTwoTeams: ReadonlyArray<{ brawlhallaIdOne: number; brawlhallaIdTwo: number }>
    soloTwoVsTwo: boolean
  } | null
}

export type FoundPlayer = {
  brawlhallaId: number
  // the old name that matched, null when their name or id did
  matchedAlias: string | null
}

// player can't import ranking, which depends on player, so the API process hands in what the answers need from others
export type PlayerRuntime = ApiKeysRuntime & {
  player: {
    // ranking's, by brawlhalla id. the region is the one they play 1v1 in
    readBoardPlaces: (
      players: ReadonlyArray<{ brawlhallaId: number; region: RankedRegion | null }>,
    ) => Promise<ReadonlyMap<number, PlayerBoardPlaces>>
    // discovery's, best match first
    searchPlayers: (query: string) => Promise<FoundPlayer[]>
  }
}
