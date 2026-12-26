import { Link } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import type { MatchPlayer } from '../../match-players'
import type { MatchStory, StoryMoment } from '../match-story'
import { MomentRow } from '../moments/MomentRow'
import { useFocusRelease } from '../moments/use-focus-release'
import { LessonTitle } from '../player/LessonTitle'
import type { MatchReplay } from '../replay/match-replay'
import { ownScroll } from '../replay/use-near-view'
import { PlayerSwitch } from '../stats/PlayerSwitch'
import type { StopGroup } from './review-stops'

type ReviewPanelProps = {
  story: MatchStory
  replay: MatchReplay | null
  players: MatchPlayer[]
  picked: MatchPlayer
  onPick: (slot: number) => void
  groups: StopGroup[]
  current: StoryMoment | null
  // starts the review, and goes on from the stop it is on, in the same place
  advance: PanelStep
  // null while the replay can't play
  onPlay: ((moment: StoryMoment) => void) | null
}

export type PanelStep = { label: string; keyName: string | null; isLit: boolean; go: () => void }

const lit = 'bg-strong text-ink hover:bg-white'
const quiet = 'bg-white/10 text-strong hover:bg-white/[0.16]'

// one button for the whole way through, so the pointer that started it can stay where it is
function Advance({ advance, isOff }: { advance: PanelStep; isOff: boolean }) {
  const { label, keyName, isLit, go } = advance

  return (
    <button
      type="button"
      disabled={isOff}
      onClick={go}
      className={`mt-2 flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-lg text-base font-bold transition-colors disabled:cursor-default disabled:opacity-40 max-lg:hidden ${isLit ? lit : quiet}`}
    >
      {label}
      {keyName ? <kbd className="font-sans text-[0.8em] font-bold opacity-40">{keyName}</kbd> : null}
    </button>
  )
}

function GroupHead({ group }: { group: StopGroup }) {
  const { lesson, title, note } = group

  return (
    <div className="mb-1 flex items-baseline justify-between gap-3 px-2">
      <h3 className="text-lg font-bold text-strong">{lesson ? <LessonTitle lesson={lesson} /> : title}</h3>
      <span className="text-sm whitespace-nowrap text-soft tabular-nums">{note}</span>
    </div>
  )
}

// what decided the match for one player, for the replay to go through one after the other
export function ReviewPanel({
  story,
  replay,
  players,
  picked,
  onPick,
  groups,
  current,
  advance,
  onPlay,
}: ReviewPanelProps) {
  const panelRef = useRef<HTMLElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useFocusRelease(panelRef)

  useEffect(() => {
    const list = listRef.current
    const row = list?.querySelector<HTMLElement>('[aria-current="true"]')

    if (list && row) {
      list.scrollTo({ top: row.offsetTop - list.clientHeight * 0.3, behavior: 'smooth' })
    }
  }, [current])

  return (
    <section aria-label="Review" ref={panelRef} className="flex min-h-0 flex-1 flex-col">
      <div className="px-2 pt-2 pb-1 max-lg:px-4">
        <PlayerSwitch players={players} picked={picked} onPick={onPick} />
        {groups.length > 0 ? <Advance advance={advance} isOff={onPlay === null} /> : null}
      </div>
      <div
        {...ownScroll}
        ref={listRef}
        className="relative grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain px-2 pt-3 pb-4 [scrollbar-width:thin]"
      >
        {groups.map((group) => (
          <div key={group.key}>
            <GroupHead group={group} />
            {group.stops.map((moment) => (
              <MomentRow
                key={moment.key}
                moment={moment}
                players={story.players}
                replay={replay}
                isCurrent={moment === current}
                landed={null}
                hasPicture={false}
                hasBeginning
                isHit={null}
                onPlay={onPlay}
              />
            ))}
            {group.lesson?.practice ? (
              <Link
                to="/learn"
                search={{ do: group.lesson.practice }}
                className="mt-1 ml-2 inline-block text-sm font-semibold text-soft underline decoration-white/25 underline-offset-4 hover:text-strong"
              >
                Practice getting back
              </Link>
            ) : null}
          </div>
        ))}
        {groups.length === 0 ? <p className="px-2 text-soft">Nothing to fix</p> : null}
      </div>
    </section>
  )
}
