import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { formatDamage } from '../../match-format'
import { walkMarks } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { pageSides } from '../stats/page-sides'
import { useIsWide } from '../use-is-wide'
import { CountedMoves, FindingCount, FindingHead, GroupTitle, KoAt, spokenFinding } from './FindingHead'
import type { Finding } from './finding'
import { holdPlace, isPushedUp, showStart } from './hold-place'
import { MomentCard } from './MomentCard'
import { captionOf } from './moment-caption'
import { useMomentClips } from './use-moment-clips'

export type FindingGroup = { id: string; title: string; summary: string | null; findings: Finding[]; empty: string }

type TimesProps = {
  finding: Finding
  group: FindingGroup
  // false under the finding's own line
  isTitled: boolean
  slot: number
  story: MatchStory
  replay: MatchReplay | null
}

// every time the picked finding happened, large
function FindingTimes({ finding, group, isTitled, slot, story, replay }: TimesProps) {
  const { shown, clips } = useMomentClips(story, finding.moments)

  return (
    <section
      aria-label={spokenFinding(finding)}
      data-title={group.title}
      className="min-w-0 rounded-md bg-raised p-6 lg:sticky lg:top-16 max-lg:mt-2 max-lg:mb-4 max-lg:bg-transparent max-lg:p-0"
    >
      <div role="toolbar" tabIndex={-1} aria-label={finding.title} onKeyDown={walkMarks} className="outline-none">
        <FindingHead finding={finding} slot={slot} clips={clips} isTitled={isTitled} />
        <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 max-lg:-mx-4 max-lg:mt-1.5 max-lg:-mb-1.5 max-lg:flex max-lg:snap-x max-lg:scroll-px-4 max-lg:gap-3 max-lg:overflow-x-auto max-lg:px-4 max-lg:py-1.5 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map(({ moment }, index) => (
            <MomentCard
              key={moment.key}
              moment={moment}
              clips={clips}
              index={index}
              caption={captionOf(finding.caption, story, moment)}
              replay={replay}
              isAlone={shown.length === 1}
            />
          ))}
        </div>
      </div>
    </section>
  )
}

type LineProps = { finding: Finding; slot: number; isPicked: boolean; onPick: (line: HTMLElement) => void }

// one finding on a line: how often, what, with which moves and what it came to
function FindingLine({ finding, slot, isPicked, onPick }: LineProps) {
  const { title, damage, koDamage, moves, isCountedElsewhere } = finding
  const look = isPicked ? 'bg-raised text-strong' : 'text-text hover:bg-white/[0.05]'

  return (
    <button
      type="button"
      aria-pressed={isPicked}
      aria-label={spokenFinding(finding)}
      onClick={(event) => onPick(event.currentTarget)}
      className={`flex h-12 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-left transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-primary ${look}`}
    >
      <span
        className={`w-12 shrink-0 text-right text-2xl font-bold tracking-tight tabular-nums ${isPicked ? '' : 'text-soft'}`}
      >
        <FindingCount count={finding.count} />
      </span>
      <span className="min-w-0 flex-1 truncate text-lg font-bold">{title}</span>
      <CountedMoves moves={moves.slice(0, 2)} slot={slot} className="shrink-0 flex-nowrap max-2xl:hidden" />
      {koDamage === null ? (
        <span className="w-10 shrink-0 text-right text-soft tabular-nums">
          {isCountedElsewhere ? null : formatDamage(damage)}
        </span>
      ) : (
        <KoAt damage={koDamage} />
      )}
    </button>
  )
}

type FindingBoardProps = { groups: FindingGroup[]; slot: number; story: MatchStory; replay: MatchReplay | null }

// every finding on one line each, what to fix over what worked, and beside them the times of the one that is picked
export function FindingBoard({ groups, slot, story, replay }: FindingBoardProps) {
  const [pickedKey, setPickedKey] = useState<string | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const linesRef = useRef<HTMLDivElement>(null)
  const isWide = useIsWide()
  const all = groups.flatMap((group) => group.findings.map((finding) => ({ finding, group })))
  const picked = all.find(({ finding }) => finding.key === pickedKey) ?? all[0]

  // the times are taller or shorter than the ones before, which would move the line from under the pointer
  const pick = (key: string, line: HTMLElement) => {
    const show = () => setPickedKey(key)
    const board = boardRef.current
    const lines = linesRef.current

    if (!isWide || !board || !lines) {
      holdPlace(() => line.getBoundingClientRect().top, show)

      return
    }

    if (isPushedUp(lines)) {
      holdPlace(() => board.getBoundingClientRect().bottom, show)

      return
    }

    flushSync(show)
    showStart(board, lines)
  }

  const times = picked ? (
    <FindingTimes
      key={picked.finding.key}
      finding={picked.finding}
      group={picked.group}
      isTitled={isWide}
      slot={slot}
      story={story}
      replay={replay}
    />
  ) : null

  return (
    <div
      ref={boardRef}
      className={`grid items-start gap-x-8 pt-8 pb-9 max-lg:pt-6 max-lg:pb-7 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] ${pageSides}`}
    >
      <div ref={linesRef} className="grid min-w-0 gap-y-8 lg:sticky lg:top-16">
        {groups.map(({ id, title, summary, findings, empty }) => (
          <section key={id} aria-labelledby={id} data-title={title} className="min-w-0">
            <GroupTitle id={id} title={title} summary={summary} />
            {findings.length === 0 ? <p className="text-soft">{empty}</p> : null}
            <div className="-mx-3 grid min-w-0 gap-y-0.5">
              {findings.map((finding) => (
                <div key={finding.key} className="min-w-0">
                  <FindingLine
                    finding={finding}
                    slot={slot}
                    isPicked={finding === picked?.finding}
                    onPick={(line) => pick(finding.key, line)}
                  />
                  {/* a narrow page has no room beside the lines, so the times open under theirs */}
                  {!isWide && finding === picked?.finding ? <div className="mx-3">{times}</div> : null}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      {isWide ? times : null}
    </div>
  )
}
