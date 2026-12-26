import type { Look } from '@brawltome/game-core'
import { fetchJson } from '../fetch-json'
import { GAME_FILES, gameFileUrl } from '../game/game-files'
import type { Windows } from './timing'

export type Press = {
  // the steps its button is held from and until
  at: number
  until: number
}

// something the game played once, which a player shows until someone tries it themselves
export type Recorded = {
  id: string
  weapon: string
  // what the other player starts at, in percent
  damage: number
  // what to press, in order: `dlight`, `jump`, `sair`
  inputs: string[]
  // one for each input
  presses: Press[]
  // one a step
  looks: Look[]
}

export type Combo = Recorded & {
  // what has to hit, in order
  moves: string[]
  // the damages it was found true at, from lowest to highest
  trueAt: number[]
  // when each press after the first may fall. files from before these had been measured have none
  windows?: Windows
}

export type ComboSummary = Pick<Combo, 'id' | 'weapon' | 'inputs' | 'trueAt'>

function isCombo(value: unknown): value is Combo {
  return typeof value === 'object' && value !== null && 'looks' in value && 'moves' in value && 'weapon' in value
}

function isSummary(value: unknown): value is ComboSummary {
  return typeof value === 'object' && value !== null && 'id' in value && 'inputs' in value && 'weapon' in value
}

export async function loadCombo(gameUrl: string, id: string): Promise<Combo> {
  const url = gameFileUrl(gameUrl, `${GAME_FILES.combos}${id}.json`)
  const combo = await fetchJson(url)

  if (!isCombo(combo)) {
    throw new Error(`${url} holds no combo`)
  }

  return combo
}

// every combo a game's address has, without what they look like
export async function loadCombos(gameUrl: string, signal?: AbortSignal): Promise<ComboSummary[]> {
  const url = gameFileUrl(gameUrl, `${GAME_FILES.combos}list.json`)
  const combos = await fetchJson(url, signal)

  if (!Array.isArray(combos) || !combos.every(isSummary)) {
    throw new Error(`${url} holds no list of combos`)
  }

  return combos
}
