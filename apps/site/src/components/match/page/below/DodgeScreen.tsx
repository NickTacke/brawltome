import type { SummaryPlayer } from '@brawltome/contracts'
import { useMemo, useRef } from 'react'
import { useClipMarks } from '../clips/clip-marks'
import { FilmCanvases } from '../film/FilmCanvases'
import { Pieces } from '../film/Pieces'
import { panelGround } from '../overview/panel-look'
import type { MatchReplay } from '../replay/match-replay'
import { DodgeLine } from './DodgeLine'
import { DodgeStill } from './DodgeStill'
import type { DodgeClips } from './dodge-clips'
import { dodgeViewOf, shotOf } from './dodge-picture'
import type { ToldSet } from './dodge-rows'
import { toldLabel } from './ReasonWords'
import { useDodgeFilm } from './use-dodge-film'
import { useOnLeftScreen } from './use-on-screen'
import type { RestProps } from './use-rested'

// what every part of the section needs to show dodges
export type DodgeShared = {
  replay: MatchReplay
  clips: DodgeClips
  players: SummaryPlayer[]
  // everybody in the match
  slots: number[]
  // whose dodges they are
  slot: number
}

type DodgeScreenProps = DodgeShared & {
  // what the picture is about: the chosen row, or a way of the graph within it
  shown: ToldSet
  // all dodges are chosen, so each has to say why it was made
  saysReason: boolean
  // somebody asked for the film
  isAsked: boolean
  pointProps: RestProps
  // the picture left the screen
  onLeft: () => void
}

// more dodges than this make a progress line of crumbs, so they have the count alone
const mostPieces = 24

// the section's one picture. it stands on the worst dodge of what is chosen and plays its dodges when that is asked
// for, with a camera that follows the two of each, and the line under it tells the dodge it is at. a press plays them
// in the replay at the top, from that one
export function DodgeScreen({ shown, saysReason, isAsked, pointProps, onLeft, ...shared }: DodgeScreenProps) {
  const { replay, clips, players, slots, slot } = shared
  const mark = useClipMarks('page')
  const pictureRef = useRef<HTMLSpanElement>(null)
  const view = useMemo(() => dodgeViewOf(replay), [replay])
  const set = useMemo(() => shown.dodges.map((dodge) => clips.clipOf(dodge)), [shown, clips])
  const film = useDodgeFilm(set, isAsked, replay, view)
  const dodge = shown.dodges[film.index]
  const clip = set[film.index]
  const shot = useMemo(() => (dodge && clip ? shotOf(dodge, clip, view) : null), [dodge, clip, view])

  useOnLeftScreen(pictureRef, onLeft)

  if (!shot || !clip || !dodge) {
    return null
  }

  return (
    <button
      type="button"
      data-set={shown.name}
      data-shows={shown.key}
      data-at={film.index}
      aria-label={`${toldLabel(shown)}. Watch in the replay`}
      className={`group flex min-h-0 min-w-0 cursor-pointer flex-col rounded-xl p-2.5 text-left focus-visible:outline-2 focus-visible:outline-strong ${panelGround}`}
      {...mark(set, { clips: set, index: film.index })}
      {...pointProps}
    >
      <span
        ref={pictureRef}
        className="relative block min-h-0 w-full flex-1 overflow-hidden rounded-lg bg-raised max-xl:aspect-[16/10] max-xl:flex-none"
      >
        <DodgeStill shot={shot} slots={slots} />
        <span data-open={film.isWhole} className="invisible absolute inset-0 data-[open=true]:visible">
          <FilmCanvases shownRef={film.shownRef} draftRef={film.draftRef} className="size-full" />
        </span>
        {set.length <= mostPieces ? (
          <Pieces
            count={set.length}
            active={isAsked ? film.index : null}
            pieceRef={film.pieceRef}
            className="absolute inset-x-0 bottom-0"
          />
        ) : null}
      </span>
      {/* the line's most rows are four on a narrow screen, three from xl and two from 2xl. it always has the room for
          them, so nothing around it moves with the dodge it tells */}
      <span className="flex min-w-0 items-center gap-x-5 px-2 pt-2.5 pb-0.5 max-xl:min-h-[6.75rem] xl:h-21 xl:flex-none 2xl:h-16">
        <DodgeLine
          dodge={dodge}
          place={film.index + 1}
          count={set.length}
          saysReason={saysReason}
          punish={clips.punishOf(dodge)}
          players={players}
          slot={slot}
        />
        <span className="flex h-9 flex-none items-center rounded-md bg-white/10 px-3.5 text-sm font-bold text-strong transition-colors group-hover:bg-white/[0.18]">
          Watch
        </span>
      </span>
    </button>
  )
}
