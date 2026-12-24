import type { Match } from '@brawltome/replay-drawing'
import { shortNameOf } from '@brawltome/replay-drawing'
import type { KnockoutBanner } from '../hud'
import type { FaceName } from '../portraits'
import { picturesOf } from '../portraits'
import { Portrait } from './Portrait'

type KnockoutPlayerProps = { match: Match; slot: number; face: FaceName }

function KnockoutPlayer({ match, slot, face }: KnockoutPlayerProps) {
  return (
    <span className="btv-hud-player" data-face={face} aria-hidden="true">
      <span className="btv-hud-name">{shortNameOf(match.names.get(slot) ?? '')}</span>
      <Portrait color={match.colors.get(slot) ?? '#888888'} pictures={picturesOf(match, slot, face)} />
    </span>
  )
}

type KnockoutLineProps = { match: Match; banner: KnockoutBanner }

// who knocked out whom, over the middle of the stage, each as they stand in the corner
export function KnockoutLine({ match, banner: { killer, victim, landed, alpha } }: KnockoutLineProps) {
  // the word comes down onto the line from a third larger
  const wordScale = 1 + (1 - landed) / 3

  return (
    <div className="btv-ko" style={{ opacity: alpha }}>
      <span className="btv-said">{`${match.names.get(killer)} knocked out ${match.names.get(victim)}`}</span>
      <KnockoutPlayer match={match} slot={killer} face="victory" />
      <span className="btv-ko-word" style={{ scale: String(wordScale) }} aria-hidden="true">
        KO
      </span>
      <KnockoutPlayer match={match} slot={victim} face="ko" />
    </div>
  )
}
