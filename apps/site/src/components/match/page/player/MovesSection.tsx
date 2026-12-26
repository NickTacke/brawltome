import type { SummaryPlayer } from '@brawltome/contracts'
import { use, useMemo, useState } from 'react'
import { formatDamage } from '../../match-format'
import { WeaponIcon } from '../../WeaponIcon'
import { weaponLabel } from '../../weapon-label'
import type { Clip } from '../clips/clip'
import { clipOfString } from '../clips/clip'
import { MarkPlaceContext, useClipMarks } from '../clips/clip-marks'
import { PointedContext } from '../clips/use-pointing'
import { usePointedFilm } from '../film/use-pointed-film'
import type { MatchStory, StoryMoment } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import { StillsContext } from '../replay/stills'
import { MoreButton } from '../stats/MoreButton'
import { cardPress } from '../stats/mark-look'
import { StatSection } from '../stats/StatSection'
import { readStrings } from '../strings/landed-strings'
import type { TopString } from '../strings/top-strings'
import { topStringsOf } from '../strings/top-strings'
import { AllStrings } from './AllStrings'
import { MoveMark } from './MoveMark'
import { MovesScreen } from './MovesScreen'
import { clipOfMoment } from './moment-clip'
import type { UsedWeapon } from './used-moves'
import { readUsedWeapons } from './used-moves'

const stringsShown = 6

// the screen has half the section to itself, and the strings stand under the moves, so everything to point at is beside it
const columnsWithScreen = 'lg:grid-cols-[minmax(0,1fr)_minmax(0,48%)]'
const screenPlace = 'lg:sticky lg:top-20 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-start'

// on a narrow page it comes first and stays under the bar, where a tapped move further down still shows
const screenHold =
  'max-lg:sticky max-lg:top-[3.875rem] max-lg:z-10 max-lg:order-first max-lg:-my-2 max-lg:bg-ink max-lg:py-2'

function clipsOf(story: MatchStory, moments: StoryMoment[]): Clip[] {
  return moments.flatMap((moment) => {
    const clip = clipOfMoment(story, moment)

    return clip ? [clip] : []
  })
}

type WeaponMovesProps = { used: UsedWeapon; slot: number; story: MatchStory }

// a weapon with the damage it did, and every move pressed with it
function WeaponMoves({ used, slot, story }: WeaponMovesProps) {
  const { weapon, damage, moves } = used
  // the film starts over when a mark's clips are others
  const played = useMemo(() => moves.map((move) => ({ move, clips: clipsOf(story, move.moments) })), [story, moves])

  return (
    <div>
      <h3 className="flex items-center gap-2.5">
        <WeaponIcon weapon={weapon} className="size-7" isDecorative />
        <span className="text-lg font-bold text-strong">{weaponLabel(weapon)}</span>
        {damage > 0 ? <span className="text-soft tabular-nums">{formatDamage(damage)} damage</span> : null}
      </h3>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {played.map(({ move, clips }) => (
          <MoveMark key={move.hit.code} move={move} slot={slot} clips={clips} />
        ))}
      </div>
    </div>
  )
}

function clipsOfString(story: MatchStory, { times }: TopString): Clip[] {
  return times.flatMap((time) => {
    const clip = clipOfString(story, time)

    return clip ? [clip] : []
  })
}

type StringMarkProps = {
  string: TopString
  slot: number
  story: MatchStory
  // how many hits of the string on the screen have landed, which light up here when that string is this one
  landed: number | null
}

// a string with the most it did and how often it landed, which plays every time
function StringMark({ string, slot, story, landed }: StringMarkProps) {
  const mark = useClipMarks()
  const { pointed } = use(PointedContext)
  const [button, setButton] = useState<HTMLButtonElement | null>(null)
  const { hits, damage, times } = string
  const often = times.length === 1 ? 'once' : `${times.length} times`
  const clips = useMemo(() => clipsOfString(story, string), [story, string])
  const isOnScreen = button !== null && pointed?.mark === button

  return (
    <button
      ref={setButton}
      type="button"
      aria-label={`${hits.map(({ code }) => code).join(', ')}, ${formatDamage(damage)} damage, ${often}`}
      className={`flex min-h-9 w-full items-center gap-3 text-left transition-[filter] duration-100 enabled:hover:brightness-125 ${cardPress}`}
      {...mark(clips)}
    >
      <span className="w-9 shrink-0 text-xl font-bold tracking-tight text-strong tabular-nums">
        {formatDamage(damage)}
      </span>
      <span className="min-w-0 flex-1">
        <MoveChips hits={hits} attacker={slot} landed={isOnScreen ? landed : null} look="plain" />
      </span>
      {times.length > 1 ? <span className="shrink-0 font-semibold text-soft tabular-nums">{times.length}×</span> : null}
    </button>
  )
}

// what the screen shows while nothing is pointed at: the best string, or the first move that landed when there is none
function restOf(story: MatchStory, weapons: UsedWeapon[], strings: TopString[]): Clip | null {
  const ofStrings = strings.flatMap((string) => clipsOfString(story, string))
  const ofMoves = weapons.flatMap(({ moves }) => moves.flatMap((move) => clipsOf(story, move.moments)))

  return ofStrings[0] ?? ofMoves[0] ?? null
}

type MovesSectionProps = { story: MatchStory; replay: MatchReplay | null; player: SummaryPlayer }

// what the player's hands did: every move with how it went, and the strings they made of them
export function MovesSection({ story, replay, player }: MovesSectionProps) {
  const [isWhole, setIsWhole] = useState(false)
  const { slot } = player
  const weapons = useMemo(() => readUsedWeapons(story, player), [story, player])
  const strings = useMemo(() => topStringsOf(readStrings(story, slot), stringsShown), [story, slot])
  const swings = replay?.swings ?? null
  const { viewer, canDraw } = use(StillsContext)
  const { pointed } = use(PointedContext)
  const rest = useMemo(() => restOf(story, weapons, strings), [story, weapons, strings])
  // without a replay that can be drawn there is no screen, and pointing at a move opens nothing
  const screened = replay && viewer && canDraw && rest ? { replay, rest } : null
  // the findings have a screen too, so a mark counts when it stands in this section
  const isOurs = pointed?.place === 'screen' && pointed.mark.closest('[data-moves]') !== null
  const onScreen = screened && pointed && isOurs ? pointed.clips : null
  const film = usePointedFilm(onScreen, replay)
  // without a screen its half is the moves' again
  const columns = screened ? columnsWithScreen : ''

  if (weapons.length === 0) {
    return null
  }

  const followUps = swings ? (
    <div className="grid min-w-0 gap-y-7 lg:col-start-1 lg:row-start-3">
      {/* beside the moves it opens under, so nothing stands over the screen like a heading */}
      <div className="-ml-3 justify-self-start">
        <MoreButton isWhole={isWhole} label="Every follow-up" onPress={() => setIsWhole(!isWhole)} />
      </div>
      {replay && isWhole ? <AllStrings story={story} replay={replay} swings={swings} slot={slot} /> : null}
    </div>
  ) : null

  return (
    <StatSection id="moves" title="Moves and strings" shortTitle="Moves">
      <MarkPlaceContext value={screened ? 'screen' : 'page'}>
        {/* a column of its own on a narrow page, not a grid, so the screen can stay in view down the whole section */}
        <div data-moves className={`flex flex-col gap-y-8 lg:grid lg:gap-x-14 ${columns}`}>
          <div className="grid min-w-0 content-start gap-y-7">
            {weapons.map((used) => (
              <WeaponMoves key={used.weapon} used={used} slot={slot} story={story} />
            ))}
          </div>
          {screened ? (
            <div className={`${screenHold} ${screenPlace}`}>
              {/* no wider than a phone's, or it would fill a tablet held sideways */}
              <div className="max-lg:max-w-md">
                <MovesScreen
                  rest={screened.rest}
                  pointed={onScreen}
                  film={film}
                  story={story}
                  replay={screened.replay}
                />
              </div>
            </div>
          ) : null}
          {strings.length > 0 ? (
            <div className="grid gap-x-10 gap-y-2 max-lg:order-first max-lg:-mt-4 lg:col-start-1 lg:row-start-2 lg:content-start xl:grid-cols-2">
              <h3 className="col-span-full mb-1 flex h-7 items-center text-lg font-bold text-strong">Best strings</h3>
              {strings.map((string) => (
                <StringMark
                  key={string.key}
                  string={string}
                  slot={slot}
                  story={story}
                  landed={film.isWhole ? film.landed : null}
                />
              ))}
            </div>
          ) : null}
          {followUps}
        </div>
      </MarkPlaceContext>
    </StatSection>
  )
}
