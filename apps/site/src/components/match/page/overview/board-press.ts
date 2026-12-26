import { createContext } from 'react'
import type { FilmControl, Shown } from './film-control'
import type { PlayerFilms } from './films'

// what every part of the board needs to open the film
export type BoardPress = {
  control: FilmControl
  // by slot
  films: Map<number, PlayerFilms>
  shown: Shown | null
  // true where the film floats under the board; below that it opens under the player's panel, on a press
  floats: boolean
}

export const BoardPressContext = createContext<BoardPress | null>(null)
