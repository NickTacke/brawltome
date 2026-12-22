import type { ReactNode } from 'react'
import { useState } from 'react'
import type { MatchStory, StoryMoment } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { StatSection } from '../stats/StatSection'
import { MomentCards } from './MomentCards'
import type { ReviewRow } from './ReviewRows'
import { ReviewRows } from './ReviewRows'

export type ReviewEntry = ReviewRow & {
  moments: StoryMoment[]
  // what led to one of them, in a few words
  captionOf: (moment: StoryMoment) => string
}

type ReviewSectionProps = {
  id: string
  title: string
  entries: ReviewEntry[]
  // said when there is nothing to list
  empty: string
  action?: ReactNode
  // under the rows, in their column
  under?: ReactNode
  // under all of it, across the section
  children?: ReactNode
  story: MatchStory
  replay: MatchReplay | null
}

// a ranked answer about one player: the rows on the left, and on the right every time the open one happened
export function ReviewSection(props: ReviewSectionProps) {
  const { id, title, entries, empty, action, under, children, story, replay } = props
  const [pickedKey, setPickedKey] = useState<string | null>(null)
  const open = entries.find(({ key }) => key === pickedKey) ?? entries[0]

  return (
    <StatSection id={id} title={title} action={action}>
      {open ? (
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
          <div className="min-w-0">
            <ReviewRows rows={entries} openKey={open.key} onOpen={setPickedKey} />
            {under}
          </div>
          <MomentCards
            key={open.key}
            label={open.spoken}
            moments={open.moments}
            captionOf={open.captionOf}
            story={story}
            replay={replay}
          />
        </div>
      ) : (
        <p className="text-soft">{empty}</p>
      )}
      {children}
    </StatSection>
  )
}
