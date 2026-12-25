import type { RawMatch } from '../source/response-schemas'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-([0-9a-f]{4})-([0-9a-f]{12})$/i

function isWin({ scores }: RawMatch): boolean {
  return scores[0] > scores[1]
}

// a team's players can swap places between two sets
function namesOf({ opponent }: RawMatch): string {
  return opponent
    .map(({ name }) => name)
    .sort()
    .join('\n')
}

function isSameOpponent(left: RawMatch, right: RawMatch): boolean {
  return namesOf(left) === namesOf(right)
}

// these ids start random and count up in their last two parts, though only within sets that were made together
function countedPart(matchId: string): string | null {
  const parts = uuid.exec(matchId)

  return parts ? `${parts[2]}${parts[1]}`.toLowerCase() : null
}

// oldest id first
function byId(matches: RawMatch[]): RawMatch[] {
  const counted = matches.map((match) => ({ match, part: countedPart(match.matchId) }))

  if (counted.some(({ part }) => part === null)) {
    // the other ids are numbers, and brawltools lists those latest first
    return [...matches].reverse()
  }

  return counted.sort((left, right) => (left.part ?? '').localeCompare(right.part ?? '')).map(({ match }) => match)
}

type FinalSets = { start: number; end: number }

// a winner out of the losers bracket beat the same opponent twice, in the final and its reset
function wonFinal(matches: RawMatch[]): FinalSets | null {
  const lastLoss = matches.findLastIndex((match) => !isWin(match))

  if (lastLoss === -1) {
    return null
  }

  const start = matches.findLastIndex((match, index) => {
    const reset = matches[index + 1]

    return index > lastLoss && reset !== undefined && isSameOpponent(match, reset)
  })

  return start === -1 ? null : { start, end: start + 2 }
}

// second place ends on a loss, and may have won the first set of the final right before it
function lostFinal(matches: RawMatch[]): FinalSets | null {
  const loss = matches.findLastIndex((match) => !isWin(match))
  const lost = matches[loss]
  const before = matches[loss - 1]

  if (!lost) {
    return null
  }

  const hasReset = before !== undefined && isWin(before) && isSameOpponent(before, lost)

  return { start: hasReset ? loss - 1 : loss, end: loss + 1 }
}

// a bracket numbers its final before the sets of the losers bracket, but the final was played last
function withFinalLast(matches: RawMatch[], placement: number): RawMatch[] {
  if (placement > 2) {
    return matches
  }

  const final = placement === 1 ? wonFinal(matches) : lostFinal(matches)

  if (!final) {
    return matches
  }

  return [...matches.slice(0, final.start), ...matches.slice(final.end), ...matches.slice(final.start, final.end)]
}

// the order the sets were played in. only some events have start times, for the others it follows from the ids and
// from how the player finished
export function inRunOrder(matches: RawMatch[], placement: number): RawMatch[] {
  const isTimed = matches.every((match) => typeof match.startTime === 'number')

  if (isTimed) {
    return [...matches].sort((left, right) => (left.startTime ?? 0) - (right.startTime ?? 0))
  }

  return withFinalLast(byId(matches), placement)
}
