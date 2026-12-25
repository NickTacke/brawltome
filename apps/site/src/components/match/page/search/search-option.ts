import type { StoryHit, StoryMoment } from '../match-story'

// one pick of a group at a time, and the picks of different groups narrow the list together
export type SearchGroup = 'by' | 'on' | 'result' | 'began' | 'move'

// something the openings can be narrowed to
export type SearchOption = {
  group: SearchGroup
  // told apart by this within a match
  key: string
  label: string
  // what else it can be found by, beside its label
  words: string[]
  weapon?: string
  slot?: number
  isMatch: (moment: StoryMoment) => boolean
  // which hits of a moment it is about, for a move
  isHit?: (hit: StoryHit) => boolean
}

// a moment that is shown, and where in it the hit is that was searched for
export type FoundMoment = { moment: StoryMoment; foundMs: number }

export function isShown(moment: StoryMoment, picks: SearchOption[]): boolean {
  return picks.every((pick) => pick.isMatch(moment))
}

export function isPicked(picks: SearchOption[], { key }: Pick<SearchOption, 'key'>): boolean {
  return picks.some((pick) => pick.key === key)
}

// in the place of what was picked of its group
export function withPick(picks: SearchOption[], option: SearchOption): SearchOption[] {
  return [...withoutGroup(picks, option.group), option]
}

export function withoutGroup(picks: SearchOption[], group: SearchGroup): SearchOption[] {
  return picks.filter((pick) => pick.group !== group)
}

// a second press takes it off again
export function toggled(picks: SearchOption[], option: SearchOption): SearchOption[] {
  return isPicked(picks, option) ? withoutGroup(picks, option.group) : withPick(picks, option)
}

// the faces and the KOs button show what they are on themselves
export function hasToken({ group, key }: SearchOption): boolean {
  return group !== 'by' && key !== 'ko'
}

// the hits the list is narrowed to, or null while no move is picked
export function hitTestOf(picks: SearchOption[]): ((hit: StoryHit) => boolean) | null {
  return picks.find((pick) => pick.isHit)?.isHit ?? null
}

// where in a moment the first hit is that was searched for, which can come later in the string. the moment's own start
// while no move is picked
export function foundAtMs({ startMs, hits }: StoryMoment, picks: SearchOption[]): number {
  const isHit = hitTestOf(picks)
  const hit = isHit ? hits.find(isHit) : undefined

  return startMs + (hit?.offsetMs ?? 0)
}

// null while everything is shown
export function foundIn(moments: StoryMoment[], picks: SearchOption[]): FoundMoment[] | null {
  if (picks.length === 0) {
    return null
  }

  return moments
    .filter((moment) => isShown(moment, picks))
    .map((moment) => ({ moment, foundMs: foundAtMs(moment, picks) }))
}

// how many openings the list would hold with an option picked
export function countOf(moments: StoryMoment[], picks: SearchOption[], option: SearchOption): number {
  const wouldBe = withPick(picks, option)

  return moments.filter((moment) => isShown(moment, wouldBe)).length
}

const wordsOf = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean)

// what is named as it was typed comes before what is only known by it
export function closestFirst(options: SearchOption[], typed: string): SearchOption[] {
  const start = typed.trim().toLowerCase()
  const distance = ({ label }: SearchOption) => (label.toLowerCase().startsWith(start) ? 0 : 1)

  return options.toSorted((left, right) => distance(left) - distance(right))
}

// every word that is typed has to begin one of the option's
export function isFound({ label, words }: SearchOption, typed: string): boolean {
  const known = [...wordsOf(label), ...words.flatMap(wordsOf)]

  return wordsOf(typed).every((word) => known.some((each) => each.startsWith(word)))
}
