import { useMemo, useState } from 'react'
import { formatDamage } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import { weaponLabel } from '../../weapon-label'
import type { MatchStory } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import { MoreButton } from '../stats/MoreButton'
import { AllStrings } from './AllStrings'
import { leadWords } from './lead-words'
import type { ReviewEntry } from './ReviewSection'
import { ReviewSection } from './ReviewSection'
import type { PerOpening, Tool } from './tools'
import { perOpeningOf, readTools } from './tools'

function kosNote(kos: number): string | null {
  if (kos === 0) {
    return null
  }

  return kos > 1 ? `${kos} KOs` : 'KO'
}

function entryOf({ key, opener, count, damage, kos, moments }: Tool, slot: number): ReviewEntry {
  const ko = kosNote(kos)

  const detail = (
    <span className="mt-1 block text-soft">
      {formatDamage(damage)} damage
      {ko ? <span className="font-bold text-strong">, {ko}</span> : null}
    </span>
  )

  return {
    key,
    count,
    title: <MoveChips hits={[opener]} attacker={slot} look="large" />,
    spoken: `${weaponLabel(opener.weapon)} ${opener.code} got in`,
    detail,
    aside: formatDamage(damage),
    moments,
    captionOf: ({ lead }) => leadWords(lead, 'theirs'),
  }
}

// the punish game in one line: what an opening gave, both ways
function PerOpeningLine({ own, theirs }: PerOpening) {
  return (
    <p className="mt-5 pl-[5.5rem] text-soft tabular-nums max-lg:pl-[4.5rem]">
      <span className="font-bold text-strong">{formatDamage(own)}</span> damage an opening, theirs gave{' '}
      <span className="font-bold text-strong">{formatDamage(theirs)}</span>
    </p>
  )
}

type WorkedSectionProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

// the moves that got the picked player their openings, the best open with the strings that came of it
export function WorkedSection({ story, replay, picked }: WorkedSectionProps) {
  const [isWhole, setIsWhole] = useState(false)
  const { slot } = picked
  const entries = useMemo(() => readTools(story, slot).map((tool) => entryOf(tool, slot)), [story, slot])
  const perOpening = useMemo(() => perOpeningOf(story, slot), [story, slot])
  const swings = replay?.swings ?? null

  return (
    <ReviewSection
      id="worked"
      title="What worked"
      entries={entries}
      empty="Nothing landed"
      under={perOpening ? <PerOpeningLine {...perOpening} /> : null}
      action={
        swings ? (
          <MoreButton isWhole={isWhole} label="All strings" onPress={() => setIsWhole(!isWhole)} place="title" />
        ) : null
      }
      story={story}
      replay={replay}
    >
      {replay && swings && isWhole ? <AllStrings story={story} replay={replay} swings={swings} slot={slot} /> : null}
    </ReviewSection>
  )
}
