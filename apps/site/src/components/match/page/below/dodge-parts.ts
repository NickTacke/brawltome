import type { DodgeWay } from './dodge-ways'
import type { Dodge } from './dodges'

// the two sides the section asks about, told from the enemy a dodge was about
export type DodgeSide = 'towards' | 'away'

// a dodge up and towards the enemy went towards them first of all, so a diagonal belongs to its side. up, down and
// on the spot belong to neither
export function sideOf(way: DodgeWay): DodgeSide | null {
  if (way.endsWith('in')) {
    return 'towards'
  }

  return way.endsWith('out') ? 'away' : null
}

// what the ring can be asked about: one way, or a side with its three ways together
export type DodgeGroup = DodgeWay | DodgeSide

export const dodgeSides: DodgeSide[] = ['away', 'towards']

export function isInGroup(group: DodgeGroup, way: DodgeWay): boolean {
  return group === way || sideOf(way) === group
}

// the dodges of one way or one side, with what they cost
export type PartCount = {
  group: DodgeGroup
  // the ones that cost something first, as a press plays them
  dodges: Dodge[]
  punished: number
  lost: number
}

function isCostly({ end }: Dodge): boolean {
  return end === 'hit' || end === 'lost'
}

export function countPart(group: DodgeGroup, dodges: Dodge[]): PartCount {
  const own = dodges.filter((dodge) => isInGroup(group, dodge.way))

  return {
    group,
    dodges: [...own.filter(isCostly), ...own.filter((dodge) => !isCostly(dodge))],
    punished: own.filter(({ end }) => end === 'hit').length,
    lost: own.filter(({ end }) => end === 'lost').length,
  }
}

const stayNames: Partial<Record<DodgeWay, string>> = { up: 'up', down: 'down', spot: 'on the spot' }

// a side in whole words, in lower case: who is the enemy by name, or as "the enemy"
export function sideWords(side: DodgeSide, who: string): string {
  return side === 'towards' ? `towards ${who}` : `away from ${who}`
}

function riseOf(way: DodgeWay): string | null {
  if (way.startsWith('up-')) {
    return 'up'
  }

  return way.startsWith('down-') ? 'down' : null
}

// the way one dodge went, in the words the ring has for its sides. a dodge made with no enemy in play went away
// from nobody
export function wayWords(way: DodgeWay, who: string | null): string {
  const stay = stayNames[way]

  if (stay !== undefined) {
    return stay
  }

  const side = sideOf(way) ?? 'away'
  const rise = riseOf(way)
  const said = who === null ? side : sideWords(side, who)

  return rise ? `${rise}, ${said}` : said
}

// a way or a side in the same words
export function groupWords(group: DodgeGroup, who: string): string {
  return group === 'towards' || group === 'away' ? sideWords(group, who) : wayWords(group, who)
}

export function capitalised(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1)
}
