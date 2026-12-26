// what the corner of the stage and the line over it say at a step: each player's damage and stocks, a stock just lost,
// and who knocked out whom. shown when the game's own replay shows it, measured on its frames

import type { Match } from '@brawltome/match-drawing'
import { isByAnother } from '@brawltome/match-drawing'
import { playerStateAt, stepMsOf } from '@brawltome/replay-core'
import type { Knockout } from './knockouts'
import { pointsAt } from './points'
import type { PortraitPicture } from './portraits'
import { picturesOf } from './portraits'

// from a KO, in ms
const TIMES = {
  bannerFrom: 160,
  // the line is all there, starts to go and is gone
  bannerLanded: 288,
  bannerFades: 2800,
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
  // what the portrait can show, the first that loads
  pictures: PortraitPicture[]
  damage: number
  // none in a match without stocks
  stocks: number | undefined
  // none in a match without points
  points: number | undefined
  // the -1 of a stock just lost, while it shows
  loss: StockLoss | undefined
}

// how far it has come onto the portrait and how much of it is left, each 0 to 1
export type StockLoss = { landed: number; alpha: number }

// landed and alpha as a stock loss has them: how far the line has come in and how much of it is left
export type KnockoutBanner = { step: number; killer: number; victim: number } & StockLoss

function msSince({ timeline }: Match, knockout: Knockout, step: number): number {
  const sinceMs = (step - knockout.step) * stepMsOf(timeline)

  // a timeline ends with the last KO. the game plays on for two seconds and tells it there, so the last step does
  return step >= timeline.endStep ? Math.max(sinceMs, TIMES.lossLanded) : sinceMs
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

// as many as a phone's width holds
const longestRow = 4

function rowsOf(slots: number[]): number[][] {
  const count = Math.ceil(slots.length / longestRow)

  return Array.from({ length: count }, (_, row) => slots.slice(row * longestRow, (row + 1) * longestRow))
}

// hudRowsAt lists the players as the corner stands them: a row for each team, and for every four without teams
export function hudRowsAt(match: Match, knockouts: Knockout[], step: number): HudPlayer[][] {
  return match.teams.flatMap(rowsOf).map((slots) => hudPlayersAt(match, knockouts, slots, step))
}

function hudPlayersAt(match: Match, knockouts: Knockout[], slots: number[], step: number): HudPlayer[] {
  return slots.flatMap((slot) => {
    const state = playerStateAt(match.timeline, slot, step)
    const hasStocks = match.timeline.state[String(slot)]?.stocks?.some(([, stocks]) => stocks > 0) ?? false

    if (!state) {
      return []
    }

    return [
      {
        slot,
        name: match.names.get(slot) ?? `P${slot}`,
        color: match.colors.get(slot) ?? '#888888',
        // damage never changes the face, only being out of the match does, as in the game
        pictures: picturesOf(match, slot, state.status === 'eliminated' ? 'ko' : 'idle'),
        // the game empties it with the KO
        damage: state.isInPlay ? state.damage : 0,
        stocks: hasStocks ? state.stocks : undefined,
        points: hasStocks ? undefined : pointsAt(match, slot, step),
        loss: hasStocks ? lossAt(match, knockouts, slot, step) : undefined,
      },
    ]
  })
}

function killerOf(match: Match, { step, slot }: Knockout): number | undefined {
  const event = match.source.events?.find(
    (candidate) => candidate.step === step && candidate.player === slot && isByAnother(candidate),
  )

  return event?.killer ?? undefined
}

function bannerOf(match: Match, knockout: Knockout, step: number): Array<Omit<KnockoutBanner, keyof StockLoss>> {
  const sinceMs = msSince(match, knockout, step)
  const isTold = sinceMs >= TIMES.bannerFrom && sinceMs < TIMES.bannerTo
  const killer = isTold ? killerOf(match, knockout) : undefined

  return killer === undefined ? [] : [{ step: knockout.step, killer, victim: knockout.slot }]
}

// bannerAt is the KO the line over the stage tells: the newest only, and none of a player who fell out alone, as in
// the game. it comes in and goes in a moment, but takes the place of a line still there at once
export function bannerAt(match: Match, knockouts: Knockout[], step: number): KnockoutBanner | undefined {
  const told = knockouts.flatMap((knockout) => bannerOf(match, knockout, step))
  const newest = told.at(-1)

  if (!newest) {
    return undefined
  }

  const sinceMs = msSince(match, { step: newest.step, slot: newest.victim }, step)
  const landed = Math.min(1, (sinceMs - TIMES.bannerFrom) / (TIMES.bannerLanded - TIMES.bannerFrom))
  const left = Math.min(1, (TIMES.bannerTo - sinceMs) / (TIMES.bannerTo - TIMES.bannerFades))
  const isInPlace = told.length > 1

  return { ...newest, landed, alpha: Math.min(isInPlace ? 1 : landed, left) }
}
