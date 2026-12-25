export function formatHours(totalSeconds: number): string {
  return `${formatGrouped(Math.round(totalSeconds / 3600))}h`
}

export function formatGrouped(value: number): string {
  return value.toLocaleString('en-GB')
}

export function formatCompact(value: number): string {
  // from here on, rounding to thousands would give 1000.0K
  if (value >= 999_950) {
    return `${(value / 1_000_000).toFixed(2)}M`
  }

  if (value >= 10_000) {
    return `${(value / 1_000).toFixed(1)}K`
  }

  return formatGrouped(value)
}

export function winPercent(wins: number, games: number): number {
  return games > 0 ? (wins / games) * 100 : 0
}

export function winRateColour(percent: number): string {
  if (percent >= 60) {
    return 'text-emerald-400'
  }

  return percent >= 50 ? 'text-win' : 'text-soft'
}

export function rankBanner(tier: string | null | undefined): string {
  if (!tier || tier === 'none') {
    return '/images/banners/Unranked.png'
  }

  const [base, subdivision] = tier.split(' ')

  if (base === 'Diamond' || base === 'Valhallan') {
    return `/images/banners/${base}.png`
  }

  return subdivision === undefined ? `/images/banners/${base}.png` : `/images/banners/${base}%20${subdivision}.png`
}

// the game reports a player with no ranked games as the tier "none"
export function tierName(tier: string | null | undefined): string {
  return !tier || tier === 'none' ? 'Unranked' : tier
}

export function eloReset(rating: number): number {
  return rating < 1400 ? rating : Math.floor(1400 + (rating - 1400) / (3 - (3000 - rating) / 800))
}

const lowestBand = { name: 'Tin', rating: 0, colour: '#4f9d69' }

// matched to the banner art, so the graph and the tier names agree with the banner beside them
export const ratingBands = [
  { name: 'Diamond', rating: 2000, colour: '#a78bfa' },
  { name: 'Platinum', rating: 1680, colour: '#38bdf8' },
  { name: 'Gold', rating: 1390, colour: '#eab308' },
  { name: 'Silver', rating: 1130, colour: '#b6c2d1' },
  { name: 'Bronze', rating: 910, colour: '#d97706' },
  lowestBand,
]

export function bandAt(rating: number): (typeof ratingBands)[number] {
  return ratingBands.find((band) => rating >= band.rating) ?? lowestBand
}

// some of the oldest ratings were saved without their tier. the division isn't known then
export function tierOrBand(tier: string | null, rating: number): string {
  return tier ?? bandAt(rating).name
}

const valhallanColour = '#e9a8f5'
const unrankedColour = '#3b4252'

function tierBase(tier: string | null | undefined): string | undefined {
  return tier?.split(' ')[0]
}

// a rank won in a season stays for all of it, so a rating may be under this
export function tierFloor(tier: string | null): number {
  if (isValhallan(tier)) {
    return ratingBands[0].rating
  }

  return ratingBands.find(({ name }) => name === tierBase(tier))?.rating ?? 0
}

export function isValhallan(tier: string | null | undefined): boolean {
  return tierBase(tier) === 'Valhallan'
}

export function tierColour(tier: string | null | undefined): string {
  if (isValhallan(tier)) {
    return valhallanColour
  }

  const base = tierBase(tier)

  return ratingBands.find(({ name }) => name === base)?.colour ?? unrankedColour
}

function xpForLevel(target: number): number {
  return 127.62 * target ** 2 - 2164.2 * target + 14553
}

export function virtualLevel(xp: number): { level: number; progressPercent: number } {
  const discriminant = 2164.2 ** 2 - 4 * 127.62 * (14553 - xp)
  const level = Math.floor((2164.2 + Math.sqrt(Math.max(discriminant, 0))) / (2 * 127.62))
  const progressPercent = Math.floor(((xp - xpForLevel(level)) / (xpForLevel(level + 1) - xpForLevel(level))) * 100)

  return { level, progressPercent }
}

export function legendName(key: string): string {
  return key.replace(/^redraptor$/i, 'Red Raptor')
}

// keeps every value short enough for a legend tile, whatever the size of the number
export function formatShort(value: number): string {
  if (value >= 999_500) {
    return `${Number((value / 1_000_000).toFixed(1))}M`
  }

  if (value >= 100_000) {
    return `${Math.round(value / 1000)}K`
  }

  if (value >= 1000) {
    return `${Number((value / 1000).toFixed(1))}K`
  }

  return String(value)
}

export const excludeUnarmedCookie = 'exclude_unarmed'

// stored peaks can lag behind the rating, and a peak below the rating would read as a mistake
export function bestRating(rating: number, peakRating: number): number {
  return Math.max(rating, peakRating)
}
