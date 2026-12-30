import type { DesktopLobbyContract, DesktopLobbyInputContract, DesktopStandingContract } from '@brawltome/contracts'
import { parseDesktopLobbyOutput } from '@brawltome/contracts'
import { officialTier } from '@brawltome/player'
import type { StoredLobby, ValhallanEvidence } from './read-lobby'
import { playersByTeam } from './read-lobby'
import type { StoredPlayer } from './stored-player'
import { desktopStanding, fixedTeamOf } from './stored-player'

type LobbyCard = DesktopLobbyContract['cards'][number]
type LobbyPlayer = LobbyCard['players'][number]

// the game's API stops at Diamond, so a freshly refreshed Valhallan is Diamond until the boards say otherwise
function withOfficialTier(
  standing: DesktopStandingContract | null,
  isListedValhallan: boolean,
): DesktopStandingContract | null {
  return standing && { ...standing, tier: officialTier(standing.tier, isListedValhallan) }
}

function isValhallanTeam([first, second]: StoredPlayer[], valhallans: ValhallanEvidence): boolean {
  const teams = valhallans.get(first.brawlhallaId)?.fixedTwoVsTwoTeams ?? []

  return teams.some((team) => [team.brawlhallaIdOne, team.brawlhallaIdTwo].includes(second.brawlhallaId))
}

function lobbyPlayer(player: StoredPlayer, regionRank: number | null, valhallans: ValhallanEvidence): LobbyPlayer {
  const isValhallan = valhallans.get(player.brawlhallaId)?.oneVsOne ?? false

  return {
    brawlhallaId: player.brawlhallaId,
    name: player.name,
    known: player.oneVsOne !== null,
    oneVsOne: withOfficialTier(player.oneVsOne, isValhallan),
    region: player.region,
    regionRank,
    refreshedAt: player.refreshedAt?.toISOString() ?? null,
    // the route sets it for players whose refresh it queued
    isRefreshing: false,
  }
}

function oneVsOneCards(input: DesktopLobbyInputContract, stored: StoredLobby): LobbyCard[] {
  return input.players.map((sent, index) => {
    const player = stored.players[index]
    const regionRank = stored.regionRanks.get(player.brawlhallaId) ?? null

    return { team: sent.team, players: [lobbyPlayer(player, regionRank, stored.valhallans)], teamStanding: null }
  })
}

function lastSuccessMs(player: StoredPlayer): number {
  return player.lastSuccessAt?.getTime() ?? 0
}

// the newest V0 profile of the pair decides, so an older profile can't bring back a team the newer one dropped
function teamStandingOf(
  members: StoredPlayer[],
  observedTeam: DesktopStandingContract | null,
  valhallans: ValhallanEvidence,
): DesktopStandingContract | null {
  if (members.length !== 2) {
    return null
  }

  const [first, second] = members
  const isSecondNewer = lastSuccessMs(second) > lastSuccessMs(first)
  const latest = isSecondNewer ? second : first
  const teammate = isSecondNewer ? first : second
  const fixedTeam = fixedTeamOf(latest, teammate.brawlhallaId)

  const standing = fixedTeam ? desktopStanding(fixedTeam) : observedTeam

  return withOfficialTier(standing, isValhallanTeam(members, valhallans))
}

function teamCards(input: DesktopLobbyInputContract, stored: StoredLobby): LobbyCard[] {
  const membersByTeam = playersByTeam(stored.players, input)

  return [...membersByTeam].map(([team, members]) => ({
    team,
    players: members.map((member) => lobbyPlayer(member, null, stored.valhallans)),
    teamStanding: teamStandingOf(members, stored.observedTeams.get(team) ?? null, stored.valhallans),
  }))
}

export function buildLobbyCards(input: DesktopLobbyInputContract, stored: StoredLobby): DesktopLobbyContract {
  const cards = input.matchType === '1v1' ? oneVsOneCards(input, stored) : teamCards(input, stored)

  return parseDesktopLobbyOutput({ cards })
}
