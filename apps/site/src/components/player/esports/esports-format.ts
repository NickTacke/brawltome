import type { EsportsProfile } from '../../../server/load-player'

export type EsportsResult = EsportsProfile['results'][number]
export type EsportsSet = EsportsResult['sets'][number]
export type EsportsMode = EsportsResult['mode']
export type SetRecord = NonNullable<EsportsResult['setRecord']>

const medalColours = ['text-gold', 'text-silver', 'text-bronze']
const medalInks = ['var(--color-gold)', 'var(--color-silver)', 'var(--color-bronze)']

export function ordinal(placement: number): string {
  const lastTwo = placement % 100
  const last = placement % 10

  if (lastTwo >= 11 && lastTwo <= 13) {
    return `${placement}th`
  }

  if (last === 1) {
    return `${placement}st`
  }

  if (last === 2) {
    return `${placement}nd`
  }

  return last === 3 ? `${placement}rd` : `${placement}th`
}

export function placementColour(placement: number): string {
  return medalColours[placement - 1] ?? (placement <= 8 ? 'text-strong' : 'text-soft')
}

// what a place stands on, a hint of its medal or the grey of any other
export function placementGround(placement: number): string {
  const medal = medalInks[placement - 1]

  return medal
    ? `color-mix(in oklab, ${medal} 16%, var(--color-ink))`
    : 'color-mix(in oklab, var(--color-raised) 55%, var(--color-ink))'
}

export function formatEarnings(earnings: number): string {
  if (earnings >= 1000) {
    return `$${Number((earnings / 1000).toFixed(1))}K`
  }

  return `$${Math.round(earnings)}`
}

// region and year. the api only adds the mode after them when a player has both
export function eventWhen({ meta }: EsportsResult): string {
  return meta.split(' · ')[0] ?? meta
}

// signed up and never played a set
export function isNoShow({ sets }: EsportsResult): boolean {
  return sets.length > 0 && sets.every(({ isForfeit, isWin }) => isForfeit && !isWin)
}

export function formatSetRecord(record: SetRecord): string {
  return `${record.wins}–${record.losses}`
}

// without the year, which stands beside the event's name already
export function eventDay(startTime: number): string {
  const options = { day: 'numeric', month: 'short', timeZone: 'UTC' } as const

  // en-GB writes September as "Sept", the rest of the page uses three letters
  return new Date(startTime * 1000).toLocaleDateString('en-GB', options).replace('Sept', 'Sep')
}
