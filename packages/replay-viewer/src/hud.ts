// what the corner of the stage and the line over it say at a step: each player's damage and stocks, a stock just lost,
// and who knocked out whom. shown when the game's own replay shows it, measured on its frames
import { playerStateAt, stepMsOf } from '@brawltome/replay-core'
import type { Knockout } from './knockouts'
import type { Match } from './match'

// from a KO, in ms
const TIMES = {
  bannerFrom: 160,
  bannerTo: 3040,
  // the -1 comes up onto the portrait, stays there and fades
  lossFrom: 208,
  lossLanded: 336,
  lossFades: 1824,
  lossTo: 2064,
}

export type HudPlayer = {
  slot: number
  name: string
  color: string
  portraitUrl: string | undefined
  damage: number
  stocks: number
  isOut: boolean
  // the -1 of a stock just lost, while it shows
  loss: StockLoss | undefined
}

// how far it has come onto the portrait and how much of it is left, each 0 to 1
export type StockLoss = { landed: number; alpha: number }

export type KnockoutBanner = { step: number; killer: number; victim: number }

function msSince(match: Match, knockout: Knockout, step: number): number {
  return (step - knockout.step) * stepMsOf(match.timeline)
}

function lossAt(match: Match, knockouts: Knockout[], slot: number, step: number): StockLoss | undefined {
  const last = knockouts.filter((knockout) => knockout.slot === slot && knockout.step <= step).at(-1)
  const sinceMs = last ? msSince(match, last, step) : Infinity

  if (sinceMs < TIMES.lossFrom || sinceMs >= TIMES.lossTo) {
    return undefined
  }

  const landed = Math.min(1, (sinceMs - TIMES.lossFrom) / (TIMES.lossLanded - TIMES.lossFrom))
  const left = Math.min(1, (TIMES.lossTo - sinceMs) / (TIMES.lossTo - TIMES.lossFades))

  return { landed, alpha: Math.min(landed, left) }
}

// hudPlayersAt lists the players as the HUD stands them, teammates next to each other
export function hudPlayersAt(match: Match, knockouts: Knockout[], step: number): HudPlayer[] {
  return match.teamOrder.flatMap((slot) => {
    const state = playerStateAt(match.timeline, slot, step)

    if (!state) {
      return []
    }

    return [
      {
        slot,
        name: match.names.get(slot) ?? `P${slot}`,
        color: match.colors.get(slot) ?? '#888888',
        portraitUrl: match.portraits.get(slot),
        // the game empties the damage with the KO, and the timeline when the next stock starts
        damage: state.isInPlay ? state.damage : 0,
        stocks: state.stocks,
        isOut: state.stocks === 0,
        loss: lossAt(match, knockouts, slot, step),
      },
    ]
  })
}

function killerOf(match: Match, { step, slot }: Knockout): number | undefined {
  const event = match.source.events?.find(
    (candidate) => candidate.type === 'ko' && candidate.step === step && candidate.player === slot,
  )

  return event?.killer === slot ? undefined : (event?.killer ?? undefined)
}

// bannerAt is the last KO while the banner over the stage still tells it. the game tells of none who fell out alone
export function bannerAt(match: Match, knockouts: Knockout[], step: number): KnockoutBanner | undefined {
  const banners = knockouts.flatMap((knockout) => {
    const sinceMs = msSince(match, knockout, step)
    const isTold = sinceMs >= TIMES.bannerFrom && sinceMs < TIMES.bannerTo
    const killer = isTold ? killerOf(match, knockout) : undefined

    return killer === undefined ? [] : [{ step: knockout.step, killer, victim: knockout.slot }]
  })

  return banners.at(-1)
}
