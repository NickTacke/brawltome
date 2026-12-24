import { useState } from 'react'
import type { LearnPageData } from '../../server/load-learn'
import { WipBadge } from '../page-stage'
import { Choices, StatsSection } from '../stats/StatsSection'
import { ComboPlayer } from './ComboPlayer'
import { TrainingRoom } from './TrainingRoom'
import { weaponsOf } from './weapons-of'

const upOptions = [
  { value: 'neutral', label: 'Neutral' },
  { value: 'side', label: 'Side' },
] as const

type UpChoice = (typeof upOptions)[number]['value']

export function LearnPage({ gameUrl, combos }: LearnPageData) {
  const weapons = weaponsOf(combos)
  const [upWith, setUpWith] = useState<UpChoice>('neutral')
  const isNeutralFirst = upWith === 'neutral'

  return (
    <>
      <div className="flex items-center gap-2.5 pr-11 sm:gap-4 md:pr-0">
        <h1 className="text-3xl font-bold tracking-tight text-strong sm:text-5xl">Learn</h1>
        <WipBadge />
      </div>
      <div className="mt-3 mb-3 flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
        <p className="text-soft">
          True combos.
          <span className="pointer-coarse:hidden"> Click one and try it yourself, in the real game.</span>
          <span className="hidden pointer-coarse:inline"> On a computer you can try them yourself.</span>
        </p>
        <div className="flex items-center gap-4 pointer-coarse:hidden">
          <span className="text-sm text-soft">Holding up and a side:</span>
          <Choices label="Holding up and a side" value={upWith} options={upOptions} onChange={setUpWith} />
        </div>
      </div>
      {weapons.map((weapon) => (
        <StatsSection key={weapon} id={`combos-${weapon}`} title={weapon}>
          <div className="grid gap-x-8 gap-y-8 md:grid-cols-2">
            {combos
              .filter((combo) => combo.weapon === weapon)
              .map(({ id }) => (
                <ComboPlayer key={id} gameUrl={gameUrl} combo={id} isNeutralFirst={isNeutralFirst} />
              ))}
          </div>
        </StatsSection>
      ))}
      <TrainingRoom gameUrl={gameUrl} weapons={weapons} isNeutralFirst={isNeutralFirst} />
    </>
  )
}
