import { useMemo, useState } from 'react'
import { formatDamage, momentClock } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import { clipOfDrop, clipOfRun, clipOfString, kosOfString } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import type { Swings } from '../replay/swings'
import type { DroppedFollowUp } from '../strings/dropped-follow-ups'
import { mostDroppedOf, readDroppedFollowUps } from '../strings/dropped-follow-ups'
import { landedStartersOf, readStarters } from '../strings/follow-up-tree'
import { readStrings } from '../strings/landed-strings'
import type { TopString } from '../strings/top-strings'
import { topStringsOf } from '../strings/top-strings'
import { MoreButton } from './MoreButton'
import { cardPress, missColour } from './mark-look'
import { StatSection } from './StatSection'
import { isWideTree, StringTree } from './StringTree'

const stringsShown = 4

// said only of what happened more than once
function Times({ count }: { count: number }) {
  return count > 1 ? <span>{count} times</span> : null
}

function StringCard({ string, slot, story }: { string: TopString; slot: number; story: MatchStory }) {
  const mark = useClipMarks()
  const { hits, damage, times } = string
  const kos = times.flatMap((time) => kosOfString(story, time)).length

  return (
    <button
      type="button"
      className={`group flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 self-start text-left md:flex-col md:items-start md:gap-y-3 ${cardPress}`}
      {...mark(times.flatMap((time) => clipOfString(story, time) ?? []))}
    >
      <span className="block transition-[filter] duration-100 group-hover:brightness-125">
        <MoveChips hits={hits} attacker={slot} look="large" />
      </span>
      <span className="flex items-baseline gap-2 text-sm text-soft tabular-nums">
        <span className="text-2xl leading-none font-bold tracking-tight text-strong">{formatDamage(damage)}</span>
        <span>damage</span>
        {times.length > 1 ? <span>best of {times.length}</span> : null}
        {kos > 0 ? <span className="font-bold text-strong">{kos > 1 ? `${kos} KOs` : 'KO'}</span> : null}
      </span>
    </button>
  )
}

// the follow-up the player should have landed and dropped most
function DroppedLine({ story, drops, slot }: { story: MatchStory; drops: DroppedFollowUp[]; slot: number }) {
  const mark = useClipMarks()
  const [drop] = drops
  const last = drop?.run.hits.at(-1)

  if (!drop || !last) {
    return null
  }

  return (
    <button
      type="button"
      className={`mt-6 flex items-center gap-2.5 text-sm text-soft hover:text-text max-lg:min-h-11 ${cardPress}`}
      {...mark(drops.map((each) => clipOfDrop(story, each)))}
    >
      Dropped
      <span className="flex gap-1">
        <MoveChips hits={[last]} attacker={slot} look="plain" />
        <span className="flex h-7 items-center px-2 font-semibold text-text" style={{ background: missColour }}>
          {drop.code}
        </span>
      </span>
      <Times count={drops.length} />
    </button>
  )
}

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
            className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm transition-colors hover:bg-white/[0.06] max-lg:h-11"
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

type ReplayStringsProps = { story: MatchStory; replay: MatchReplay; swings: Swings; slot: number; isWhole: boolean }

// what only the replay knows: the follow-up dropped most, and with the rest open every try after every starter
function ReplayStrings({ story, replay, swings, slot, isWhole }: ReplayStringsProps) {
  const starters = useMemo(() => landedStartersOf(readStarters(swings, slot)), [swings, slot])

  const dropped = useMemo(
    () => readDroppedFollowUps({ swings, hurtboxes: replay.timeline.hurtboxes }, slot),
    [swings, replay, slot],
  )

  if (!isWhole) {
    return <DroppedLine story={story} drops={mostDroppedOf(dropped)} slot={slot} />
  }

  return (
    <div className="mt-8">
      <div className="grid grid-flow-dense grid-cols-1 gap-x-12 gap-y-9 md:grid-cols-2 xl:grid-cols-3">
        {starters.map((starter) => (
          <div key={starter.key} className={isWideTree(starter) ? 'min-w-0 md:col-span-2' : 'min-w-0'}>
            <StringTree starter={starter} slot={slot} clipsOf={(runs) => runs.map((run) => clipOfRun(story, run))} />
          </div>
        ))}
      </div>
      {dropped.length > 0 ? <DroppedList story={story} dropped={dropped} /> : null}
    </div>
  )
}

type StringsSectionProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

// the best strings a player landed
export function StringsSection({ story, replay, picked }: StringsSectionProps) {
  const [isWhole, setIsWhole] = useState(false)
  const { slot } = picked
  const top = useMemo(() => topStringsOf(readStrings(story, slot), stringsShown), [story, slot])
  const swings = replay?.swings ?? null

  return (
    <StatSection
      id="string-tree"
      title="Strings"
      action={
        swings ? (
          <MoreButton isWhole={isWhole} label="All strings" onPress={() => setIsWhole(!isWhole)} place="title" />
        ) : null
      }
    >
      {top.length === 0 ? <p className="text-soft">Nothing past one hit</p> : null}
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-2 xl:grid-cols-4">
        {top.map((string) => (
          <StringCard key={string.key} string={string} slot={slot} story={story} />
        ))}
      </div>
      {replay && swings ? (
        <ReplayStrings story={story} replay={replay} swings={swings} slot={slot} isWhole={isWhole} />
      ) : null}
    </StatSection>
  )
}
