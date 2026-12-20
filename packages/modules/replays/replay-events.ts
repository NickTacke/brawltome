import type { ReplayEventContract } from '@brawltome/contracts'
import { replayEventSchema } from '@brawltome/contracts'
import type { PlayedLine } from './line'

// the events the data and the timeline both send, read from the line's. the line names a hit on a teammate only when
// it is one, and a KO by a teammate never, so both flags are filled in here. an event the contract can't read is left
// out, whether its type is one a newer bh-native added or a field is missing, so one odd event never costs a replay
// its events

export function readEvents(events: unknown[], line: PlayedLine): ReplayEventContract[] {
  const isTeamKo = teamKoCheck(line)

  return events.flatMap((event) => {
    const read = replayEventSchema.safeParse(withTeamFlags(event, isTeamKo))

    return read.success ? [read.data] : []
  })
}

function withTeamFlags(event: unknown, isTeamKo: (killer: unknown, player: unknown) => boolean): unknown {
  if (typeof event !== 'object' || event === null || !('type' in event)) {
    return event
  }

  if (event.type === 'hit') {
    return { teamDamage: false, ...event }
  }

  if (event.type === 'ko' && 'killer' in event && 'player' in event) {
    return { ...event, teamKo: isTeamKo(event.killer, event.player) }
  }

  return event
}

function teamKoCheck(line: PlayedLine): (killer: unknown, player: unknown) => boolean {
  const teamBySlot = new Map(line.players.map((player) => [player.slot, player.team]))

  return (killer, player) => {
    if (!line.match.hasTeams || typeof killer !== 'number' || typeof player !== 'number' || killer === player) {
      return false
    }

    const killerTeam = teamBySlot.get(killer)

    return killerTeam !== undefined && killerTeam === teamBySlot.get(player)
  }
}
