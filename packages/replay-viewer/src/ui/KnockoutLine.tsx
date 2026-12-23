import type { KnockoutBanner } from '../hud'
import type { Match } from '../match'
import type { FaceName } from '../portraits'
import { picturesOf } from '../portraits'
import type { Face } from './Portrait'
import { Portrait } from './Portrait'

type KnockoutLineProps = { match: Match; banner: KnockoutBanner }

// who knocked out whom, over the middle of the stage
export function KnockoutLine({ match, banner: { killer, victim } }: KnockoutLineProps) {
  const faceOf = (slot: number, face: FaceName): Face => ({
    color: match.colors.get(slot) ?? '#888888',
    pictures: picturesOf(match, slot, face),
  })

  return (
    <div className="btv-ko">
      <span className="btv-said">{`${match.names.get(killer)} knocked out ${match.names.get(victim)}`}</span>
      <Portrait {...faceOf(killer, 'victory')} />
      <span className="btv-ko-name" aria-hidden="true">
        {match.names.get(killer)}
      </span>
      <span className="btv-ko-arrow" />
      <Portrait {...faceOf(victim, 'ko')} />
    </div>
  )
}
