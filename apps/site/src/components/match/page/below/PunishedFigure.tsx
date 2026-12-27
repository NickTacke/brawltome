import type { DodgeGroup, PartCount } from './dodge-parts'
import { isInGroup } from './dodge-parts'
import { fineColour } from './ways-props'

type PunishedFigureProps = { count: PartCount; slot: number }

// how many of some dodges were punished, as a row of the list says it: white when some were, the player's colour
// when none were. a lost stock counts as punished here
export function PunishedFigure({ count: { dodges, punished, lost }, slot }: PunishedFigureProps) {
  const cost = punished + lost

  if (dodges.length === 0) {
    return <span className="numeric text-soft">0</span>
  }

  return (
    <span
      className="numeric whitespace-nowrap text-strong"
      style={cost === 0 ? { color: fineColour(slot) } : undefined}
    >
      {cost} of {dodges.length}
    </span>
  )
}

// a figure steps back while something it does not count is looked at
export function isAbout(group: DodgeGroup, lit: DodgeGroup | null): boolean {
  if (lit === null || lit === group) {
    return true
  }

  return lit !== 'towards' && lit !== 'away' && isInGroup(group, lit)
}
