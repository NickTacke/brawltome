import type { HabitMoment, PlayerInsight } from '@brawltome/contracts'

// what a player kept doing and got hit for

const timing: Record<string, string> = {
  'after-hit': 'dodges right after a hit',
  threat: 'dodges against an attack',
  chase: 'dodges while chasing',
  neutral: 'dodges with no attack coming',
}

const direction: Record<string, string> = {
  'up-in': 'dodges up and in',
  'up-none': 'dodges up',
  'up-away': 'dodges up and away',
  'mid-in': 'dodges in',
  'mid-none': 'spot dodges',
  'mid-away': 'dodges away',
  'down-in': 'dodges down and in',
  'down-none': 'dodges down',
  'down-away': 'dodges down and away',
}

const reaction: Record<string, string> = {
  attack: 'attacks',
  dodge: 'dodges',
  jump: 'jumps',
  dash: 'dashes',
  none: 'waits',
}

// by habit, what an option is called after `got hit on 9 of 35`
const phrases: Record<string, (option: string) => string> = {
  'dodge-timing': (option) => timing[option] ?? 'dodges',
  'dodge-direction': (option) => direction[option] ?? 'dodges',
  'after-hit': (option) => `${reaction[option] ?? 'moves'} out of stun`,
  'after-dodge': (option) => `${reaction[option] ?? 'moves'} after a dodge`,
  signatures: (option) => (option === 'missed' ? 'missed sigs' : 'landed sigs'),
}

export type CostlyHabit = {
  phrase: string
  count: number
  punished: number
  costDamage: number
  // the times it was punished, the worst first
  moments: HabitMoment[]
}

function habitsOf({ habits }: PlayerInsight): CostlyHabit[] {
  return habits.flatMap((habit) => {
    const phraseOf = phrases[habit.key]

    if (!phraseOf) {
      return []
    }

    return habit.options.map(({ key, count, punished, costDamage }) => ({
      phrase: phraseOf(key),
      count,
      punished,
      costDamage,
      moments: habit.moments
        .filter((moment) => moment.option === key && moment.costDamage > 0)
        .toSorted((left, right) => right.costDamage - left.costDamage),
    }))
  })
}

// what cost the player the most damage in the whole match
export function costliestHabitOf(insight: PlayerInsight): CostlyHabit | null {
  const [top] = habitsOf(insight).toSorted((left, right) => right.costDamage - left.costDamage)

  return top && top.punished > 0 ? top : null
}

export function habitAnswer(name: string, costly: CostlyHabit | null): string {
  if (!costly) {
    return `${name} never got hit for a habit`
  }

  return `${name} got hit on ${costly.punished} of ${costly.count} ${costly.phrase}`
}
