import type { HabitMoment } from '@brawltome/contracts'
import { useState } from 'react'
import { formatDamage } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { costliestHabitOf, habitAnswer } from './costly-habits'
import { MoreButton } from './MoreButton'
import { PunishCard } from './PunishCard'
import { StatSection } from './StatSection'

const picturesShown = 4

type FixSectionProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

type PunishCardsProps = { story: MatchStory; replay: MatchReplay | null; slot: number; moments: HabitMoment[] }

function PunishCards({ story, replay, slot, moments }: PunishCardsProps) {
  const [isWhole, setIsWhole] = useState(false)
  const shown = isWhole ? moments : moments.slice(0, picturesShown)
  const columns = moments.length === 3 ? 'grid-cols-3' : 'grid-cols-4 max-xl:grid-cols-2'

  return (
    <>
      <div
        className={`grid ${columns} gap-x-5 gap-y-8 max-sm:-mx-4 max-sm:flex max-sm:snap-x max-sm:gap-3 max-sm:overflow-x-auto max-sm:px-4`}
      >
        {shown.map((moment) => (
          <PunishCard key={moment.timeMs} moment={moment} slot={slot} story={story} replay={replay} />
        ))}
      </div>
      {moments.length > picturesShown ? (
        <div className="mt-5">
          <MoreButton
            isWhole={isWhole}
            label={`${moments.length - picturesShown} more`}
            onPress={() => setIsWhole(!isWhole)}
          />
        </div>
      ) : null}
    </>
  )
}

// the habit that cost the picked player the most, and every time it did, the worst first
export function FixSection({ story, replay, picked }: FixSectionProps) {
  const costly = costliestHabitOf(picked.insight)

  return (
    <StatSection id="fix" title="What to fix">
      <p className="mb-7 max-w-[44rem] text-2xl leading-snug font-semibold tracking-tight text-strong max-lg:text-xl">
        {habitAnswer(picked.player.name, costly)}
        {costly ? <span className="text-soft">, for {formatDamage(costly.costDamage)} damage</span> : null}
      </p>
      {costly && costly.moments.length > 0 ? (
        <PunishCards key={picked.slot} story={story} replay={replay} slot={picked.slot} moments={costly.moments} />
      ) : null}
    </StatSection>
  )
}
