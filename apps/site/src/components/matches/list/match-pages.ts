import type { MyMatchesContract } from '@brawltome/contracts'
import type { ListMatch, MatchList } from '../matches-model'

type Listed = { id: string }

// the visitor's own first page says how many matches they have in all, and how many a search found
export type FirstPage<Match = ListMatch> = MatchList<Match> &
  Partial<Pick<MyMatchesContract, 'record' | 'others' | 'found'>>

// the pages opened after the first, and the version of the first page they follow
export type LaterPages<Match = ListMatch> = { version: string; pages: Array<MatchList<Match>> }

// changes whenever a match came in or moved on the first page. an older one lands on a later page: the visitor's own
// still change their counts, but everyone's show it only after a reload
export function versionOf({ matches, nextCursor, record, others }: FirstPage<Listed>): string {
  const ids = matches.map((match) => match.id)

  return [...ids, nextCursor, record?.games, record?.lastParsedAt, others].join(' ')
}

function withoutThoseOn(ids: string[], { matches }: MatchList<Listed>): string[] {
  return ids.filter((id) => matches.every((match) => match.id !== id))
}

export type LoadPage<Match = ListMatch> = (cursor: string) => Promise<MatchList<Match>>

// a match that left the list is never found, so the search for it ends
const mostPagesToFind = 5

type Wanted = {
  // how many pages after the first
  pageCount: number
  // matches to read on to, as new ones push them to later pages
  ids: string[]
}

// reads on after the first page until what is wanted is there, or the list ends
export async function openPages<Match extends Listed>(
  first: FirstPage<Match>,
  opened: Array<MatchList<Match>>,
  { pageCount, ids }: Wanted,
  loadPage: LoadPage<Match>,
): Promise<LaterPages<Match>> {
  const pages = [...opened]
  let missing = [first, ...pages].reduce(withoutThoseOn, ids)
  let cursor = (pages.at(-1) ?? first).nextCursor

  while (cursor && pages.length < (missing.length > 0 ? pageCount + mostPagesToFind : pageCount)) {
    const page = await loadPage(cursor)

    pages.push(page)
    missing = withoutThoseOn(missing, page)
    cursor = page.nextCursor
  }

  return { version: versionOf(first), pages }
}

// a match that moved between two loads is on both pages, and stays where it came first
export function joinPages<Match extends Listed>(
  first: MatchList<Match>,
  pages: Array<MatchList<Match>>,
): MatchList<Match> {
  const matches = new Map<string, Match>()

  for (const match of [first, ...pages].flatMap((page) => page.matches)) {
    if (!matches.has(match.id)) {
      matches.set(match.id, match)
    }
  }

  return { matches: [...matches.values()], nextCursor: (pages.at(-1) ?? first).nextCursor }
}
