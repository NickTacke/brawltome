import type {
  MatchListQueue,
  MatchSummaryContract,
  MyMatchesContract,
  MyReplayContract,
  OlderMatchContract,
} from '@brawltome/contracts'

export type ListName = 'yours' | 'everyone'

// what the visitor can pick: one of the lists, or their replays from before patch 10.09
export type ViewName = ListName | 'older'

export type Queue = MatchListQueue

// what the visitor narrowed the lists to: a queue, and the text they searched for
export type ListFilter = { queue?: Queue | undefined; q?: string | undefined }

// listed here again for the route: importing the contracts' list would put every contract in the site's main script
export const listQueues = ['1v1', '2v2', 'ffa'] as const satisfies readonly Queue[]

export const queueNames: Record<Queue, string> = { '1v1': '1v1', '2v2': '2v2', ffa: 'FFA' }

export type ListMatch = MatchSummaryContract

// a match whose players may have no id, so nobody can be linked to or marked in it
export type OlderMatch = OlderMatchContract

export type MatchList<Match = ListMatch> = { matches: Match[]; nextCursor: string | null }

export type FoundTally = NonNullable<MyMatchesContract['found']>

export type MatchesPage =
  | { kind: 'comingSoon' }
  | { kind: 'signedOut'; signInUrl: string; recent: MatchList; loadedAt: string }
  | {
      kind: 'signedIn'
      canUpload: boolean
      verifySteamUrl: string
      replays: MyReplayContract[]
      mine: MyMatchesContract
      recent: MatchList
      // null for a visitor who has none, and with an older api
      older: MatchList<OlderMatch> | null
      loadedAt: string
    }

// what asking for a queue or a search brought: the page, or nothing
export type LoadedPage = MatchesPage | { kind: 'failed'; error: unknown }

// the lists there is something in for the visitor, the one the page opens with first. everyone's is always there
export function viewsOf({ mine, older }: Extract<MatchesPage, { kind: 'signedIn' }>): ViewName[] {
  const hasOwn = (mine.record?.games ?? 0) > 0 && mine.player !== null

  return [...(hasOwn ? (['yours'] as const) : []), 'everyone', ...(older ? (['older'] as const) : [])]
}

// a failed upload stays in view for a day, long enough to be seen and not so long it clutters the page
const failedUploadShownMs = 24 * 60 * 60 * 1000

export function uploadsInView(replays: MyReplayContract[], now: Date): MyReplayContract[] {
  return replays.filter((replay) => {
    if (isUnfinished(replay)) {
      return true
    }

    const isRecent = now.getTime() - new Date(replay.createdAt).getTime() < failedUploadShownMs

    return replay.status === 'rejected' && isRecent
  })
}

// long enough to look at a batch that just came in
const readyUploadShownMs = 60 * 60 * 1000

// an upload that became a match, or was one already
export type ReadyMatch = { matchId: string; fileName: string | null }

export function readyMatchesOf(replays: MyReplayContract[], now: Date): ReadyMatch[] {
  return replays.flatMap(({ matchId, fileName, createdAt }) => {
    const isRecent = now.getTime() - new Date(createdAt).getTime() < readyUploadShownMs

    return matchId && isRecent ? [{ matchId, fileName }] : []
  })
}

// each once, without those that lead the list: only a match further down is hard to find
export function hiddenInList(ready: ReadyMatch[], list: Array<{ id: string }>): ReadyMatch[] {
  const byId = new Map(ready.map((match) => [match.matchId, match]))

  for (const { id } of list) {
    if (!byId.delete(id)) {
      break
    }
  }

  return [...byId.values()]
}

// short enough to sit beside a file name on a phone
const rejectionTexts: Partial<Record<NonNullable<MyReplayContract['rejection']>, string>> = {
  'not-your-match': 'Not your match',
  'patch-not-supported': 'Patch too old',
  'not-a-replay': 'Not a replay',
  'too-large': 'Too large',
  'too-many-pending': 'Too many waiting',
  'daily-limit': 'Daily limit reached',
  'never-ended': 'Not a full match',
}

export function rejectionText(rejection: MyReplayContract['rejection']): string {
  return (rejection && rejectionTexts[rejection]) ?? 'Couldn’t read it'
}

export function replayStatusText(replay: MyReplayContract): string {
  if (replay.status === 'waiting') {
    return 'Waiting'
  }

  if (replay.status === 'parsing') {
    return 'Reading…'
  }

  if (replay.status === 'done') {
    return 'Ready'
  }

  return rejectionText(replay.rejection)
}

// 187000 → "3:07"
export function formatDuration(durationMs: number): string {
  const totalSeconds = Math.round(durationMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function isUnfinished(replay: MyReplayContract): boolean {
  return replay.status === 'waiting' || replay.status === 'parsing'
}
