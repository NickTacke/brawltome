import type { MyMatchesContract } from '@brawltome/contracts'
import type { ListMatch, MatchList } from '../matches-model'

// the visitor's own first page says how many matches they have in all
export type FirstPage = MatchList & Partial<Pick<MyMatchesContract, 'record'>>

// the pages opened after the first, and the version of the first page they follow
export type LaterPages = { version: string; pages: MatchList[] }

// changes whenever a match came in or moved on the first page. an older one lands on a later page: the visitor's own
// still change their record, but everyone's show it only after a reload
export function versionOf({ matches, nextCursor, record }: FirstPage): string {
  const ids = matches.map((match) => match.id)

  return [...ids, nextCursor, record?.games, record?.lastParsedAt].join(' ')
}

function hasMatch({ matches }: MatchList, id: string | undefined): boolean {
  return matches.some((match) => match.id === id)
}

type LoadPage = (cursor: string) => Promise<MatchList>

// a match that left the list is never found, so the search for it ends
const mostPagesPastWanted = 5

type Wanted = {
  // how many pages after the first
  pageCount: number
  // the match to read on to, as new ones before it push it to a later page
  lastId: string | undefined
}

// reads on after the first page until what is wanted is there, or the list ends
export async function openPages(
  first: FirstPage,
  opened: MatchList[],
  { pageCount, lastId }: Wanted,
  loadPage: LoadPage,
): Promise<LaterPages> {
  const pages = [...opened]
  let isMissing = lastId !== undefined && ![first, ...pages].some((page) => hasMatch(page, lastId))
  let cursor = (pages.at(-1) ?? first).nextCursor

  while (cursor && pages.length < (isMissing ? pageCount + mostPagesPastWanted : pageCount)) {
    const page = await loadPage(cursor)

    pages.push(page)
    isMissing = isMissing && !hasMatch(page, lastId)
    cursor = page.nextCursor
  }

  return { version: versionOf(first), pages }
}

// a match that moved between two loads is on both pages, and stays where it came first
export function joinPages(first: MatchList, pages: MatchList[]): MatchList {
  const matches = new Map<string, ListMatch>()

  for (const match of [first, ...pages].flatMap((page) => page.matches)) {
    if (!matches.has(match.id)) {
      matches.set(match.id, match)
    }
  }

  return { matches: [...matches.values()], nextCursor: (pages.at(-1) ?? first).nextCursor }
}
