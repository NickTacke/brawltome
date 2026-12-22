import type { MatchStory, StoryMoment } from '../match-story'

function sideOf({ players }: MatchStory, slot: number | null): number | null {
  return players.find((player) => player.slot === slot)?.side ?? null
}

function isBetweenEnemies(story: MatchStory, { attacker, victim }: StoryMoment): boolean {
  return attacker !== null && sideOf(story, attacker) !== sideOf(story, victim)
}

// the openings an enemy won on a player, in the order they happened
export function momentsLostBy(story: MatchStory, slot: number): StoryMoment[] {
  return story.moments.filter(
    (moment) => moment.victim === slot && moment.hits.length > 0 && isBetweenEnemies(story, moment),
  )
}

// the openings a player won on an enemy
export function momentsWonBy(story: MatchStory, slot: number): StoryMoment[] {
  return story.moments.filter(
    (moment) => moment.attacker === slot && moment.hits.length > 0 && isBetweenEnemies(story, moment),
  )
}

export function damageOf(moments: StoryMoment[]): number {
  return moments.reduce((total, moment) => total + moment.damage, 0)
}

export function countOpenings(count: number): string {
  return `${count} ${count === 1 ? 'opening' : 'openings'}`
}

export function hardestFirst(moments: StoryMoment[]): StoryMoment[] {
  return moments.toSorted((left, right) => right.damage - left.damage)
}
