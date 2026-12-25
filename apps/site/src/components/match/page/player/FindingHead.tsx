import { use } from 'react'
import { formatDamage } from '../../match-format'
import { damageTextColour } from '../../match-styles'
import type { Clip } from '../clips/clip'
import { ClipMarksContext, useClipMarks } from '../clips/clip-marks'
import { MoveChips } from '../moments/MoveChips'
import type { CountedMove, Finding } from './finding'

// the moves it happened with, each with how often
export function CountedMoves({
  moves,
  slot,
  className = '',
}: {
  moves: CountedMove[]
  slot: number
  className?: string
}) {
  return (
    <span className={`flex flex-wrap gap-x-2.5 gap-y-1.5 ${className}`}>
      {moves.map(({ hit, count }) => (
        <span key={`${hit.weapon}.${hit.code}`} className="flex items-center gap-1.5">
          <MoveChips hits={[hit]} attacker={slot} look="plain" />
          <span className="text-sm font-semibold text-soft tabular-nums">{count}</span>
        </span>
      ))}
    </span>
  )
}

// the damage a stock went at
export function KoAt({ damage }: { damage: number }) {
  return (
    <span className="whitespace-nowrap text-soft tabular-nums">
      KO at{' '}
      <span className="font-bold" style={{ color: damageTextColour(damage) }}>
        {formatDamage(damage)}
      </span>
    </span>
  )
}

export function FindingCount({ count }: { count: number }) {
  return (
    <>
      {count}
      <span className="ml-px text-[0.6em] font-semibold text-soft">×</span>
    </>
  )
}

export function spokenFinding({ title, count, damage, koDamage, isCountedElsewhere }: Finding): string {
  const often = `${title}, ${count === 1 ? 'once' : `${count} times`}`

  if (koDamage !== null) {
    return `${often}, KO at ${formatDamage(koDamage)}`
  }

  return isCountedElsewhere ? often : `${often}, ${formatDamage(damage)} damage`
}

// plays the hardest time of a finding in the replay, which steps on to the others from there
function WatchAll({ clips }: { clips: Clip[] }) {
  const mark = useClipMarks()
  const hasReplay = use(ClipMarksContext) !== null

  if (!hasReplay) {
    return null
  }

  return (
    <button
      type="button"
      className="-mx-3 flex h-9 cursor-pointer items-center rounded-md px-3 text-sm font-semibold text-soft transition-colors hover:bg-white/[0.06] hover:text-strong focus-visible:outline-2 focus-visible:outline-primary max-lg:h-11"
      {...mark(clips, { clips, index: 0 })}
    >
      Watch all {clips.length}
    </button>
  )
}

type GroupTitleProps = { id: string; title: string; summary: string | null }

// what a list of findings answers, with the openings it is about counted beside it
export function GroupTitle({ id, title, summary }: GroupTitleProps) {
  return (
    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id={id} className="text-2xl font-bold tracking-tight whitespace-nowrap text-strong">
        {title}
      </h2>
      {summary ? <p className="text-sm text-soft tabular-nums">{summary}</p> : null}
    </div>
  )
}

type FindingHeadProps = {
  finding: Finding
  slot: number
  clips: Clip[]
  // false under a line that already says what it is
  isTitled: boolean
}

// what a finding is and what it came to, over the pictures of its times
export function FindingHead({ finding, slot, clips, isTitled }: FindingHeadProps) {
  const { title, damage, note, koDamage, moves } = finding
  const said = [`${formatDamage(damage)} damage`, note].filter(Boolean).join(', ')

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-4">
        {isTitled ? (
          <h3 aria-label={spokenFinding(finding)} className="flex items-baseline gap-2.5 font-bold text-strong">
            <span className="text-4xl leading-none tracking-tight tabular-nums max-lg:text-3xl">
              <FindingCount count={finding.count} />
            </span>
            <span className="text-xl leading-9 tracking-tight max-lg:text-lg">{title}</span>
          </h3>
        ) : null}
        {koDamage === null ? (
          <p className={`text-soft tabular-nums ${isTitled ? 'max-sm:order-last max-sm:basis-full' : ''}`}>{said}</p>
        ) : null}
        {koDamage !== null && isTitled ? <KoAt damage={koDamage} /> : null}
        {clips.length > 1 ? (
          <div className="ml-auto">
            <WatchAll clips={clips} />
          </div>
        ) : null}
      </div>
      {moves.length > 0 ? <CountedMoves moves={moves} slot={slot} className="mt-1.5" /> : null}
    </div>
  )
}
