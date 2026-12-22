import type { MatchListQueue, MatchSummaryContract, MyMatchesContract, MyReplayContract } from '@brawltome/contracts'

export type ListName = 'yours' | 'everyone'

export type Queue = MatchListQueue

// listed here again for the route: importing the contracts' list would put every contract in the site's main script
export const listQueues = ['1v1', '2v2', 'ffa'] as const satisfies readonly Queue[]

export const queueNames: Record<Queue, string> = { '1v1': '1v1', '2v2': '2v2', ffa: 'FFA' }

export type ListMatch = MatchSummaryContract

export type MatchList = { matches: ListMatch[]; nextCursor: string | null }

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
      loadedAt: string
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
export function hiddenInList(ready: ReadyMatch[], list: ListMatch[]): ReadyMatch[] {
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
