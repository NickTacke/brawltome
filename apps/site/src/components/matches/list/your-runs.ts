import type { ListMatch } from '../matches-model'
import { entryOf } from './match-row-model'
import type { Session } from './sessions'
import { sessionsOf } from './sessions'
import type { Sitting } from './sittings'
import { mayGoOn, sittingsOf } from './sittings'

// false while a match behind Show more may still belong to it
export type SessionRun = Session & { kind: 'session'; isWhole: boolean }

export type YourRun = SessionRun | (Sitting & { kind: 'sitting' })

type Split = { own: ListMatch[]; others: ListMatch[] }

// those the visitor's linked player is in, and those they only uploaded
export function splitByPlayer(matches: ListMatch[], yourId: number): Split {
  const isOwn = (match: ListMatch) => entryOf(match, yourId) !== null

  return { own: matches.filter(isOwn), others: matches.filter((match) => !isOwn(match)) }
}

// matches come newest first, and each run stands where its newest match does
export function yourRunsOf(matches: ListMatch[], yourId: number, isCut: boolean): YourRun[] {
  const { own, others } = splitByPlayer(matches, yourId)

  const sessions = sessionsOf(own).map((session, index, all) => ({
    ...session,
    kind: 'session' as const,
    isWhole: !isCut || index < all.length - 1 || !mayGoOn(session, matches),
  }))

  const sittings = sittingsOf(others, isCut, matches).map((sitting) => ({ ...sitting, kind: 'sitting' as const }))
  const places = new Map(matches.map((match, place) => [match.id, place]))
  const placeOf = ({ matches: [newest] }: YourRun) => (newest && places.get(newest.id)) ?? matches.length

  return [...sessions, ...sittings].toSorted((left, right) => placeOf(left) - placeOf(right))
}
