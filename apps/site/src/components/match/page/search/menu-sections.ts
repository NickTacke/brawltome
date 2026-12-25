import type { StoryMoment } from '../match-story'
import type { MatchOptions } from './match-options'
import type { SearchOption } from './search-option'
import { closestFirst, countOf, isFound, isPicked } from './search-option'

export type MenuOption = { option: SearchOption; count: number; isOn: boolean }

// what the menu shows. at rest that is the match at a glance, and with something typed one list of what it finds
export type MenuSections = {
  weapons: MenuOption[]
  // of the weapon that is picked, in the place of the rest
  moves: MenuOption[]
  result: MenuOption[]
  began: MenuOption[]
  on: MenuOption[]
  found: MenuOption[]
}

const nothing: MenuSections = { weapons: [], moves: [], result: [], began: [], on: [], found: [] }

const mostFound = 9

export function menuSectionsOf(
  options: MatchOptions,
  moments: StoryMoment[],
  picks: SearchOption[],
  typed: string,
): MenuSections {
  const thatShow = (list: SearchOption[]): MenuOption[] =>
    list
      .map((option) => ({ option, count: countOf(moments, picks, option), isOn: isPicked(picks, option) }))
      .filter(({ count }) => count > 0)

  const { by, on, result, began, kinds, weapons, gadgets, anywhere } = options

  if (typed.trim() !== '') {
    const moves = weapons.flatMap((each) => each.moves)
    const named = [...weapons.map(({ weapon }) => weapon), ...gadgets]

    const found = [...result, ...began, ...named, ...kinds, ...anywhere, ...moves, ...by, ...on].filter((option) =>
      isFound(option, typed),
    )

    return { ...nothing, found: thatShow(closestFirst(found, typed)).slice(0, mostFound) }
  }

  const inHand = picks.find(({ group }) => group === 'move')?.weapon
  const moves = weapons.find(({ weapon }) => weapon.weapon === inHand)?.moves
  const tiles = thatShow(weapons.map(({ weapon }) => weapon))

  if (moves) {
    return { ...nothing, weapons: tiles, moves: thatShow(moves) }
  }

  return {
    ...nothing,
    weapons: tiles,
    // the panel has its own button for all KOs
    result: thatShow([...result.filter(({ key }) => key !== 'ko'), ...gadgets.slice(0, 1)]),
    began: thatShow(began),
    on: thatShow(on),
  }
}

// the options in reading order, for the keys to go through
export function inReadingOrder({ weapons, moves, result, began, on, found }: MenuSections): SearchOption[] {
  return [weapons, moves, result, began, on, found].flat().map(({ option }) => option)
}
