import { use, useMemo, useState } from 'react'
import { statLabel } from '../../../player/player-styles'
import { formatDamage } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import type { Clip } from '../clips/clip'
import { clipOfString } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { MatchStory, StoryHit } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import { StillsContext } from '../replay/stills'
import type { Swings } from '../replay/swings'
import { landedStartersOf, readStarters } from '../strings/follow-up-tree'
import type { TopString } from '../strings/top-strings'
import { topStringsOf } from '../strings/top-strings'
import { MoreButton } from './MoreButton'
import { cardPress } from './mark-look'
import { StatSection } from './StatSection'
import { isWideTree, ribbonColour, ribbonWidthOf, StringTree } from './StringTree'

const startersShown = 6

type ClipsAt = (startsMs: number[]) => Clip[]

function hitsOf({ codes, weapon }: TopString): StoryHit[] {
  return codes.map((code, index) => ({
    code,
    weapon: index === 0 ? weapon : '',
    damage: 0,
    offsetMs: index,
    isTrue: false,
  }))
}

type CalloutProps = { label: string; figure: string; note?: string; string: TopString; slot: number; clipsAt: ClipsAt }

function Callout({ label, figure, note, string, slot, clipsAt }: CalloutProps) {
  const mark = useClipMarks()
  const { count, kos, codes, startsMs } = string
  const koText = kos > 1 ? `${kos} KOs` : 'KO'

  return (
    <button
      type="button"
      aria-label={`${label}: ${codes.join(' then ')}, landed ${count} times`}
      className={`group min-w-0 text-left ${cardPress}`}
      {...mark(clipsAt(startsMs))}
    >
      <span className={`block ${statLabel}`}>{label}</span>
      <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 transition-[filter] duration-100 group-hover:brightness-125">
        <span className="text-2xl leading-none font-bold tracking-tight text-strong tabular-nums">{figure}</span>
        <MoveChips hits={hitsOf(string)} attacker={slot} />
        <span className="text-[0.8125rem] text-soft tabular-nums">
          {note}
          {kos > 0 ? <span className="font-bold text-strong"> {koText}</span> : null}
        </span>
      </span>
    </button>
  )
}

const ribbons = [
  { kind: 'whole', label: 'true' },
  { kind: 'broken', label: 'not true' },
  { kind: 'missed', label: 'missed' },
] as const

function RibbonKey({ slot }: { slot: number }) {
  return (
    <span className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.8125rem] text-soft">
      {ribbons.map(({ kind, label }) => (
        <span key={kind} className="flex items-center gap-2">
          <span className="w-5" style={{ background: ribbonColour(kind, slot), height: ribbonWidthOf(kind) }} />
          {label}
        </span>
      ))}
      <span>
        <span className="font-bold text-strong">25</span> string damage, on average
      </span>
    </span>
  )
}

function moreText(count: number): string {
  return count === 1 ? '1 more starter' : `${count} more starters`
}

type StringsProps = { story: MatchStory; swings: Swings; slot: number }

function Strings({ story, swings, slot }: StringsProps) {
  const [isWhole, setIsWhole] = useState(false)
  const starters = useMemo(() => landedStartersOf(readStarters(swings, slot)), [swings, slot])

  const { mostUsed, mostDamage } = topStringsOf(starters)

  const clipsAt: ClipsAt = (startsMs) =>
    startsMs.map((startMs) => clipOfString(story, slot, startMs)).filter((clip) => clip !== null)

  if (starters.length === 0) {
    return <p className="text-soft">Nothing landed</p>
  }

  return (
    <>
      <div className="mb-9 flex flex-wrap gap-x-14 gap-y-5">
        {mostUsed ? (
          <Callout
            label="Most used"
            figure={`${mostUsed.count}×`}
            note={`${formatDamage(mostUsed.damage)} damage each`}
            string={mostUsed}
            slot={slot}
            clipsAt={clipsAt}
          />
        ) : null}
        {mostDamage ? (
          <Callout
            label="Most damage"
            figure={formatDamage(mostDamage.damage)}
            string={mostDamage}
            slot={slot}
            clipsAt={clipsAt}
          />
        ) : null}
      </div>
      <div className="mb-6 grid grid-flow-dense grid-cols-1 gap-x-12 gap-y-9 md:grid-cols-2 xl:grid-cols-3">
        {(isWhole ? starters : starters.slice(0, startersShown)).map((starter) => (
          <div key={starter.key} className={isWideTree(starter) ? 'min-w-0 md:col-span-2' : 'min-w-0'}>
            <StringTree starter={starter} slot={slot} clipsAt={clipsAt} />
          </div>
        ))}
      </div>
      {starters.length > startersShown ? (
        <MoreButton
          isWhole={isWhole}
          label={moreText(starters.length - startersShown)}
          onPress={() => setIsWhole(!isWhole)}
        />
      ) : null}
    </>
  )
}

type StringsSectionProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

// what followed each starter. it is read from the replay, so its place is kept while that loads, and it is left out when
// there is none or one that recorded no casts
export function StringsSection({ story, replay, picked }: StringsSectionProps) {
  const { canDraw } = use(StillsContext)
  const { slot } = picked
  const swings = replay?.swings ?? null
  const isComing = replay === null && canDraw

  if (!swings && !isComing) {
    return null
  }

  return (
    <StatSection id="string-tree" title="Strings" side={<RibbonKey slot={slot} />}>
      {swings ? <Strings key={slot} story={story} swings={swings} slot={slot} /> : <div className="h-96" />}
    </StatSection>
  )
}
