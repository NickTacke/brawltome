import { useEffect, useMemo, useRef } from 'react'
import { momentClock } from '../../match-format'
import { clipOfDrop, clipOfRun } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import type { Swings } from '../replay/swings'
import { isWideTree, StringTree } from '../stats/StringTree'
import type { DroppedFollowUp } from '../strings/dropped-follow-ups'
import { readDroppedFollowUps } from '../strings/dropped-follow-ups'
import { landedStartersOf, readStarters } from '../strings/follow-up-tree'

function DroppedList({ story, dropped }: { story: MatchStory; dropped: DroppedFollowUp[] }) {
  const mark = useClipMarks()

  return (
    <div className="mt-8">
      <h3 className="font-semibold text-strong">Dropped</h3>
      <div className="mt-2 -ml-2.5 flex flex-wrap gap-x-2 gap-y-1">
        {dropped.map((drop) => (
          <button
            key={drop.run.startMs}
            type="button"
            className="flex h-8 items-center gap-2 rounded-md px-2.5 text-sm transition-colors enabled:cursor-pointer enabled:hover:bg-white/[0.06] max-lg:h-11"
            {...mark([clipOfDrop(story, drop)])}
          >
            <span className="text-soft tabular-nums">{momentClock(drop.run.startMs)}</span>
            <span className="font-semibold text-strong">
              {drop.after} <span className="font-normal text-soft">&gt;</span> {drop.code}
            </span>
            <span className="text-soft">{drop.lateSteps > 0 ? `${drop.lateSteps}f late` : 'missed'}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

type AllStringsProps = { story: MatchStory; replay: MatchReplay; swings: Swings; slot: number }

// what only the replay knows: every try after every starter, and the follow-ups that should have landed
export function AllStrings({ story, replay, swings, slot }: AllStringsProps) {
  const rootRef = useRef<HTMLDivElement>(null)

  // it opens under the moves, which often end where the window does
  useEffect(() => {
    rootRef.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  const starters = useMemo(
    () => landedStartersOf(readStarters(swings, slot)).filter(({ children }) => children.length > 0),
    [swings, slot],
  )

  const dropped = useMemo(
    () => readDroppedFollowUps({ swings, hurtboxes: replay.timeline.hurtboxes }, slot),
    [swings, replay, slot],
  )

  return (
    <div ref={rootRef} className="mt-8 scroll-mt-20 scroll-mb-9">
      <div className="grid grid-flow-dense grid-cols-1 gap-x-12 gap-y-9 md:grid-cols-2 xl:grid-cols-3">
        {starters.map((starter) => (
          <div key={starter.key} className={isWideTree(starter) ? 'min-w-0 md:col-span-2' : 'min-w-0'}>
            <StringTree starter={starter} slot={slot} clipsOf={(runs) => runs.map((run) => clipOfRun(story, run))} />
          </div>
        ))}
      </div>
      {starters.length + dropped.length === 0 ? <p className="text-soft">No follow-ups</p> : null}
      {dropped.length > 0 ? <DroppedList story={story} dropped={dropped} /> : null}
    </div>
  )
}
