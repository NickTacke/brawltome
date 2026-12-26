import { Fragment, use, useMemo, useRef, useState } from 'react'
import type { MatchPlayer } from '../../match-players'
import type { Clip } from '../clips/clip'
import { ClipMarksContext } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { pageSides } from '../stats/page-sides'
import { readBoard } from './board'
import { BoardPressContext } from './board-press'
import { Film } from './Film'
import { FilmUnder } from './FilmUnder'
import { cellsOf, readFilms } from './films'
import { PlayerPanel } from './PlayerPanel'
import { panelSizeOf } from './panel-look'
import { useFilm } from './use-film'
import { useFloats } from './use-floats'
import { useSeen } from './use-seen'

type MatchOverviewProps = { story: MatchStory; players: MatchPlayer[]; replay: MatchReplay | null }

// who did what, a panel a player: the sides beside each other, the winners first. every part of a panel that has more
// to tell opens the film of it
export function MatchOverview({ story, players, replay }: MatchOverviewProps) {
  const board = useMemo(() => readBoard(players, story, replay?.teamHits), [players, story, replay])
  const films = useMemo(() => readFilms(board, story), [board, story])
  const sectionRef = useRef<HTMLElement>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const floats = useFloats()
  const { shown, control, panelRef: filmRef } = useFilm(sectionRef, floats)
  const marks = use(ClipMarksContext)
  const seen = useSeen(boardRef)
  // the floating film is only made once one was asked for, which is never on the server
  const [hasFloated, setHasFloated] = useState(false)
  const size = panelSizeOf(players.length)
  const press = useMemo(() => ({ control, films, shown, floats }), [control, films, shown, floats])

  if (shown && floats && !hasFloated) {
    setHasFloated(true)
  }

  const playFrom = (clips: Clip[], index: number) => {
    if (marks && shown) {
      control.close()
      marks.play(clips, index, shown.mark, false)
    }
  }

  return (
    <section
      ref={sectionRef}
      aria-labelledby="overview"
      data-title="Scoreboard"
      className={`pt-11 pb-10 max-lg:pt-7 max-lg:pb-7 ${pageSides}`}
      onPointerMove={(event) => control.moved({ x: event.clientX, y: event.clientY })}
    >
      <h2 id="overview" className="sr-only">
        Scoreboard
      </h2>
      <BoardPressContext value={press}>
        <div ref={boardRef} data-seen={seen} className="group/board grid gap-3 xl:grid-cols-2 xl:gap-x-6 xl:gap-y-3.5">
          {board.sides.map(({ side, players: sidePlayers }) => (
            <div key={side.side} data-side className="grid min-w-0 content-start gap-3 xl:gap-3.5">
              {sidePlayers.map((player) => {
                const { slot } = player.matchPlayer
                const isUnder = shown?.slot === slot && !floats

                return (
                  <Fragment key={slot}>
                    <PlayerPanel
                      player={player}
                      mostDamage={board.mostDamage}
                      size={size}
                      teamSize={sidePlayers.length}
                    />
                    {isUnder ? (
                      <FilmUnder
                        key={shown.topic}
                        slot={slot}
                        part={shown}
                        cells={cellsOf(films.get(slot), shown)}
                        replay={replay}
                        onPress={playFrom}
                      />
                    ) : null}
                  </Fragment>
                )
              })}
            </div>
          ))}
        </div>
      </BoardPressContext>
      {hasFloated && floats ? (
        <Film
          shown={shown}
          films={films}
          replay={replay}
          control={control}
          filmRef={filmRef}
          boardRef={boardRef}
          onPress={playFrom}
        />
      ) : null}
    </section>
  )
}
