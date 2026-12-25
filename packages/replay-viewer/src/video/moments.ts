import type { Match } from '@brawltome/match-drawing'
import { isByAnother } from '@brawltome/match-drawing'
import type { ReplayEvent } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'
import type { Knockout } from '../knockouts'

// hits on one player that belong together, and the KO they led to
export type FightMoment = {
  firstStep: number
  // the last hit, or the KO
  endStep: number
  // the hit to show it by
  shownStep: number
  slots: number[]
  isKnockout: boolean
}

// hits further apart than this are two strings
const longestGapMs = 1500
// a hit longer ago than this didn't send anyone out
const longestFlightMs = 6000
// a fall no hit led to still shows what came before it
const fallShownMs = 1500

// findLast is newer than some browsers this runs in
export function lastOf<Item>(items: Item[], isWanted: (item: Item) => boolean): Item | undefined {
  return items.filter(isWanted).at(-1)
}

type Hit = { step: number; attacker: number; target: number }

function hitsOf(events: ReplayEvent[]): Hit[] {
  return events
    .flatMap(({ type, step, attacker, target }) =>
      type === 'hit' && attacker !== undefined && target !== undefined ? [{ step, attacker, target }] : [],
    )
    .sort((left, right) => left.step - right.step)
}

function stringsOf(hits: Hit[], longestGap: number): Hit[][] {
  const strings: Hit[][] = []

  for (const hit of hits) {
    const open = lastOf(strings, (string) => string.at(-1)?.target === hit.target)
    const last = open?.at(-1)

    if (open && last && hit.step - last.step <= longestGap) {
      open.push(hit)
    } else {
      strings.push([hit])
    }
  }

  return strings
}

function knockoutMoment(match: Match, strings: Hit[][], { step, slot }: Knockout): FightMoment {
  const stepsIn = (ms: number) => ms / stepMsOf(match.timeline)
  const string = lastOf(strings, ([first]) => first?.target === slot && first.step <= step)
  const hits = string?.filter((hit) => hit.step <= step) ?? []
  const [first] = hits
  const last = hits.at(-1)

  if (!first || !last || step - last.step > stepsIn(longestFlightMs)) {
    const firstStep = step - stepsIn(fallShownMs)

    return { firstStep, endStep: step, shownStep: firstStep, slots: [slot], isKnockout: true }
  }

  const event = match.source.events?.find((each) => each.type === 'ko' && each.step === step && each.player === slot)
  const killer = event && isByAnother(event) ? (event.killer ?? last.attacker) : last.attacker

  return { firstStep: first.step, endStep: step, shownStep: last.step, slots: [killer, slot], isKnockout: true }
}

// fightMomentsOf lists the strings and KOs of a match, for a clip to start from
export function fightMomentsOf(match: Match, knockouts: Knockout[]): FightMoment[] {
  const strings = stringsOf(hitsOf(match.source.events ?? []), longestGapMs / stepMsOf(match.timeline))

  const landed = strings.flatMap((string): FightMoment[] => {
    const [first] = string
    const last = string.at(-1)

    return first && last
      ? [
          {
            firstStep: first.step,
            endStep: last.step,
            shownStep: last.step,
            slots: [last.attacker, last.target],
            isKnockout: false,
          },
        ]
      : []
  })

  return [...landed, ...knockouts.map((knockout) => knockoutMoment(match, strings, knockout))]
}
