import type { StringSoFar } from '@brawltome/game-core'
import type { CSSProperties, ReactNode } from 'react'
import type { Verdict } from '../combo/attempt'
import type { Opponent } from '../game/opponent'
import type { Keys } from '../input/buttons'

export type GamePlayerProps = {
  // the address of the game's files, one for each patch
  gameUrl: string
  // loads the game's files, about 21 MB, once the page has something to show. otherwise the first click does
  isPreloaded?: boolean
  // the combo to show and try. without one it is free play
  combo?: string
  // the exercise to show and try, in place of a combo
  exercise?: string
  // a picture to show until its own is there, 16 by 9
  poster?: string
  // plays as soon as it shows something new, for a page where a click elsewhere picked it
  startsPlaying?: boolean
  keys?: Keys
  // the game's "Prioritize neutral over side": up, side and light is a neutral light
  isNeutralFirst?: boolean
  // 1 is the game's own speed
  speed?: number
  // these three are for free play; a combo has its own. weapon is one the game's files have
  weapon?: string
  damage?: number
  opponent?: Opponent
  // every hit of the player's, with the string it is part of
  onString?: (string: StringSoFar) => void
  // how a try at the combo or the exercise went
  onVerdict?: (verdict: Verdict) => void
  onError?: (error: Error) => void
  // what goes at the end of the line of its keys, such as how the last tries went
  aside?: ReactNode
  className?: string
  style?: CSSProperties
  // a page's own controls for the player. a click on them keeps the game going, and one elsewhere stops it
  children?: ReactNode
}
