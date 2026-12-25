import type { SummaryPlayer } from '@brawltome/contracts'
import { useMemo, useState } from 'react'
import { formatDamage } from '../../match-format'
import { weaponImageUrl } from '../../modules/weapon-image'
import { weaponLabel } from '../../weapon-label'
import type { Clip } from '../clips/clip'
import { clipOfString } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { MatchStory, StoryMoment } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import { MoreButton } from '../stats/MoreButton'
import { cardPress } from '../stats/mark-look'
import { StatSection } from '../stats/StatSection'
import { readStrings } from '../strings/landed-strings'
import type { TopString } from '../strings/top-strings'
import { topStringsOf } from '../strings/top-strings'
import { AllStrings } from './AllStrings'
import { MoveMark } from './MoveMark'
import { clipOfMoment } from './moment-clip'
import type { UsedWeapon } from './used-moves'
import { readUsedWeapons } from './used-moves'

const stringsShown = 6

function clipsOf(story: MatchStory, moments: StoryMoment[]): Clip[] {
  return moments.flatMap((moment) => {
    const clip = clipOfMoment(story, moment)

    return clip ? [clip] : []
  })
}

type WeaponMovesProps = { used: UsedWeapon; slot: number; story: MatchStory }

// a weapon with the damage it did, and every move pressed with it
function WeaponMoves({ used, slot, story }: WeaponMovesProps) {
  const { weapon, isWeapon, damage, moves } = used

  return (
    <div>
      <h3 className="flex items-center gap-2.5">
        {isWeapon ? <img src={weaponImageUrl(weapon)} alt="" className="size-7 object-contain" /> : null}
        <span className="text-lg font-bold text-strong">{weaponLabel(weapon)}</span>
        {damage > 0 ? <span className="text-soft tabular-nums">{formatDamage(damage)} damage</span> : null}
      </h3>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {moves.map((move) => (
          <MoveMark key={move.hit.code} move={move} slot={slot} clips={clipsOf(story, move.moments)} />
        ))}
      </div>
    </div>
  )
}

type StringMarkProps = { string: TopString; slot: number; story: MatchStory }

// a string with the most it did and how often it landed, which plays every time
function StringMark({ string, slot, story }: StringMarkProps) {
  const mark = useClipMarks()
  const { hits, damage, times } = string
  const often = times.length === 1 ? 'once' : `${times.length} times`

  const clips = times.flatMap((time) => {
    const clip = clipOfString(story, time)

    return clip ? [clip] : []
  })

  return (
    <button
      type="button"
      aria-label={`${hits.map(({ code }) => code).join(', ')}, ${formatDamage(damage)} damage, ${often}`}
      className={`flex min-h-9 w-full items-center gap-3 text-left transition-[filter] duration-100 enabled:hover:brightness-125 ${cardPress}`}
      {...mark(clips)}
    >
      <span className="w-9 shrink-0 text-xl font-bold tracking-tight text-strong tabular-nums">
        {formatDamage(damage)}
      </span>
      <span className="min-w-0 flex-1">
        <MoveChips hits={hits} attacker={slot} look="plain" />
      </span>
      {times.length > 1 ? <span className="shrink-0 font-semibold text-soft tabular-nums">{times.length}×</span> : null}
    </button>
  )
}

type MovesSectionProps = { story: MatchStory; replay: MatchReplay | null; player: SummaryPlayer }

// what the player's hands did: every move with how it went, and the strings they made of them
export function MovesSection({ story, replay, player }: MovesSectionProps) {
  const [isWhole, setIsWhole] = useState(false)
  const { slot } = player
  const weapons = useMemo(() => readUsedWeapons(story, player), [story, player])
  const strings = useMemo(() => topStringsOf(readStrings(story, slot), stringsShown), [story, slot])
  const swings = replay?.swings ?? null

  if (weapons.length === 0) {
    return null
  }

  return (
    <StatSection
      id="moves"
      title="Moves and strings"
      shortTitle="Moves"
      action={
        swings ? <MoreButton isWhole={isWhole} label="Every follow-up" onPress={() => setIsWhole(!isWhole)} /> : null
      }
    >
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="grid content-start gap-y-7">
          {weapons.map((used) => (
            <WeaponMoves key={used.weapon} used={used} slot={slot} story={story} />
          ))}
        </div>
        {strings.length > 0 ? (
          <div className="grid content-start gap-y-2">
            <h3 className="mb-1 flex h-7 items-center text-lg font-bold text-strong">Best strings</h3>
            {strings.map((string) => (
              <StringMark key={string.key} string={string} slot={slot} story={story} />
            ))}
          </div>
        ) : null}
      </div>
      {replay && swings && isWhole ? <AllStrings story={story} replay={replay} swings={swings} slot={slot} /> : null}
    </StatSection>
  )
}
