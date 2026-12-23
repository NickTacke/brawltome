import type { KnockoutBanner } from '../hud'
import type { Match } from '../match'
import type { Face } from './Portrait'
import { Portrait } from './Portrait'

type KnockoutLineProps = { match: Match; banner: KnockoutBanner }

// who knocked out whom, over the middle of the stage
export function KnockoutLine({ match, banner: { killer, victim } }: KnockoutLineProps) {
  const faceOf = (slot: number): Face => ({
    color: match.colors.get(slot) ?? '#888888',
    portraitUrl: match.portraits.get(slot),
  })

  return (
    <div className="btv-ko">
      <span className="btv-said">{`${match.names.get(killer)} knocked out ${match.names.get(victim)}`}</span>
      <Portrait {...faceOf(killer)} />
      <span className="btv-ko-name" aria-hidden="true">
        {match.names.get(killer)}
      </span>
      <span className="btv-ko-arrow" />
      <Portrait {...faceOf(victim)} />
    </div>
  )
}
