import type { KnockoutBanner } from '../hud'
import type { Match } from '../match'
import type { FaceName } from '../portraits'
import { picturesOf } from '../portraits'
import { shortNameOf } from '../short-name'
import { Portrait } from './Portrait'

type KnockoutPlayerProps = { match: Match; slot: number; face: FaceName }

function KnockoutPlayer({ match, slot, face }: KnockoutPlayerProps) {
  return (
    <span className="btv-hud-player" aria-hidden="true">
      <span className="btv-hud-name">{shortNameOf(match.names.get(slot) ?? '')}</span>
      <Portrait color={match.colors.get(slot) ?? '#888888'} pictures={picturesOf(match, slot, face)} />
    </span>
  )
}

type KnockoutLineProps = { match: Match; banner: KnockoutBanner }

// who knocked out whom, over the middle of the stage, each as they stand in the corner
export function KnockoutLine({ match, banner: { killer, victim } }: KnockoutLineProps) {
  return (
    <div className="btv-ko">
      <span className="btv-said">{`${match.names.get(killer)} knocked out ${match.names.get(victim)}`}</span>
      <KnockoutPlayer match={match} slot={killer} face="victory" />
      <span className="btv-ko-word" aria-hidden="true">
        KO
      </span>
      <KnockoutPlayer match={match} slot={victim} face="ko" />
    </div>
  )
}
