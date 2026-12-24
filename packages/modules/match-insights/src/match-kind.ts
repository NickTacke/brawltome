import type { LineHead } from './line'
import { lineHeadSchema } from './line'

// the modes the page can tell the winner of; anything else, and a match without a timeline, stays a plain match page
const readModes = new Set(['Stock', 'Timed'])

function sideCountOf({ match }: LineHead): number {
  const { players, rules } = match

  return new Set(players.map((player) => (rules.hasTeams ? player.team : player.slot))).size
}

export function isInsightMatch(line: unknown): boolean {
  const head = lineHeadSchema.safeParse(line)

  return head.success && readModes.has(head.data.match.rules.mode.name) && sideCountOf(head.data) >= 2
}
