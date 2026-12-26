import type { Clip } from '../clips/clip'
import type { MatchStory } from '../match-story'
import type { Board, BoardPlayer, StatKind, Topic } from './board'
import { damageCellsOf } from './damage-cells'
import type { FilmCell } from './film-cell'
import { statCellsOf } from './stat-cells'
import { stockCellsOf } from './stock-cells'

// everything the film can show of one player, worked out once
export type PlayerFilms = {
  stocks: FilmCell[]
  // one list for each piece of the damage
  damage: FilmCell[][]
  stats: Record<StatKind, FilmCell[]>
}

// which part of a player the film is about. the place only counts for the stocks, where it is the one pointed at, and
// for the damage, where it is the piece
export type FilmPart = { topic: Topic; at: number }

// whether a cell is lit while the film plays: every cell whose moment is on, and in a string, which is one moment, the
// hit that landed last
export function isCellLit(
  topic: Topic,
  cells: FilmCell[],
  index: number,
  { clip, landed }: { clip: Clip | null; landed: number },
): boolean {
  if (topic === 'string') {
    return index === Math.min(landed, cells.length) - 1
  }

  return clip !== null && cells[index]?.clip === clip
}

function filmsOf(player: BoardPlayer, story: MatchStory): PlayerFilms {
  return {
    stocks: stockCellsOf(player, story),
    damage: player.pieces.map((piece) => damageCellsOf(player, piece, story)),
    stats: {
      accuracy: statCellsOf('accuracy', player, story),
      openings: statCellsOf('openings', player, story),
      string: statCellsOf('string', player, story),
      taken: statCellsOf('taken', player, story),
      team: statCellsOf('team', player, story),
    },
  }
}

export function readFilms(board: Board, story: MatchStory): Map<number, PlayerFilms> {
  const players = board.sides.flatMap((side) => side.players)

  return new Map(players.map((player) => [player.matchPlayer.slot, filmsOf(player, story)]))
}

export function cellsOf(films: PlayerFilms | undefined, { topic, at }: FilmPart): FilmCell[] {
  if (!films) {
    return []
  }

  if (topic === 'stocks') {
    return films.stocks
  }

  return topic === 'damage' ? (films.damage[at] ?? []) : films.stats[topic]
}
