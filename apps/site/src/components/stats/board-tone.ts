import type { RankedRegion } from './regions'
import type { EloBand, LegendStats, SamplePlayer } from './stats-data'
import { elsewhereShare, isEdgeClear, percent, points } from './stats-data'

export type Metric = 'picks' | 'wins'
export type BoardFilter = {
  metric: Metric
  region: RankedRegion | 'all'
  band: EloBand | null
  player: SamplePlayer | null
}
export type Tone = { value: string; frame: string; brightness: number }

const highestShare = 0.05
const strongestEdge = 0.03

function frame(colour: string, strength: number): string {
  return `color-mix(in oklab, ${colour} ${Math.round(strength * 100)}%, var(--color-raised))`
}

export function shareFor(legend: LegendStats, { region, band }: BoardFilter): number {
  if (region !== 'all') {
    return legend.regionShare[region]
  }

  return band === null ? legend.pickShare : legend.eloShare[band]
}

function playerTone(legend: LegendStats, player: SamplePlayer): Tone {
  const [games] = player.legends[legend.key] ?? [0]
  const share = games / player.games

  if (games === 0) {
    return { value: '', frame: frame('var(--color-primary)', 0), brightness: 0.22 }
  }

  const strength = Math.min(1, 0.25 + share * 2)

  return { value: percent(share), frame: frame('var(--color-primary)', strength), brightness: 1 }
}

function winTone(legend: LegendStats): Tone {
  if (!isEdgeClear(legend)) {
    return { value: points(legend.winEdge), frame: frame('var(--color-soft)', 0.08), brightness: 0.4 }
  }

  const colour = legend.winEdge > 0 ? 'var(--color-emerald-500)' : 'var(--color-red-500)'
  const strength = 0.3 + 0.55 * Math.min(1, Math.abs(legend.winEdge) / strongestEdge)

  return { value: points(legend.winEdge), frame: frame(colour, strength), brightness: 1 }
}

export function boardTone(legend: LegendStats, filter: BoardFilter): Tone {
  if (filter.player) {
    return playerTone(legend, filter.player)
  }

  if (filter.metric === 'wins') {
    return winTone(legend)
  }

  const share = shareFor(legend, filter)

  // in a region the question is what it plays more than the others do, not what is popular everywhere
  if (filter.region !== 'all') {
    const lead = share - elsewhereShare(legend, filter.region)
    const isMore = lead > legend.regionMargin[filter.region] && share >= 0.01
    const strength = isMore ? Math.min(0.9, 0.45 + lead * 18) : 0.04

    return { value: percent(share), frame: frame('var(--color-primary)', strength), brightness: isMore ? 1 : 0.42 }
  }

  const strength = Math.sqrt(Math.min(1, share / highestShare))

  return {
    value: percent(share),
    frame: frame('var(--color-primary)', strength ** 2 * 0.85),
    brightness: 0.4 + 0.65 * strength,
  }
}
