import type { PlayerRankedProfileContract } from '@brawltome/contracts'
import { officialTier } from '@brawltome/player'
import type { PlayerValhallanEvidence } from './leaderboard-views'

type RankedSnapshot = NonNullable<PlayerRankedProfileContract['snapshot']>

function teamKey(playerOne: number, playerTwo: number): string {
  return [playerOne, playerTwo].sort((left, right) => left - right).join(':')
}

function withFixedTeamTiers(
  teams: RankedSnapshot['fixedTeams'],
  evidence: PlayerValhallanEvidence,
): RankedSnapshot['fixedTeams'] {
  const valhallanTeams = new Set(
    evidence.fixedTwoVsTwoTeams.map(({ brawlhallaIdOne, brawlhallaIdTwo }) =>
      teamKey(brawlhallaIdOne, brawlhallaIdTwo),
    ),
  )

  return teams.map((team) => {
    const isListedValhallan = valhallanTeams.has(teamKey(team.brawlhallaIdOne, team.brawlhallaIdTwo))

    return { ...team, tier: officialTier(team.tier, isListedValhallan) }
  })
}

function withSoloQueueTiers(
  teams: RankedSnapshot['soloQueue'],
  evidence: PlayerValhallanEvidence,
): RankedSnapshot['soloQueue'] {
  return teams.map((team) => ({ ...team, tier: officialTier(team.tier, evidence.soloTwoVsTwo) }))
}

function withOneVsOneTier(
  oneVsOne: RankedSnapshot['oneVsOne'],
  evidence: PlayerValhallanEvidence,
): RankedSnapshot['oneVsOne'] {
  return { ...oneVsOne, tier: officialTier(oneVsOne.tier, evidence.oneVsOne) }
}

// the game's API stops at Diamond, so Valhallan comes from the official boards
export function withOfficialValhallanTier(
  profile: PlayerRankedProfileContract | null,
  evidence: PlayerValhallanEvidence | null,
): PlayerRankedProfileContract | null {
  if (!profile?.snapshot || !evidence) {
    return profile
  }

  return {
    ...profile,
    snapshot: {
      ...profile.snapshot,
      oneVsOne: withOneVsOneTier(profile.snapshot.oneVsOne, evidence),
      fixedTeams: withFixedTeamTiers(profile.snapshot.fixedTeams, evidence),
      soloQueue: withSoloQueueTiers(profile.snapshot.soloQueue, evidence),
    },
  }
}
