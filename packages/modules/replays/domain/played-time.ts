// a replay doesn't say when it was played, but the game writes its file as the match ends, so the time the uploader's
// computer last changed the file does. a copy or a download carries a later time than the match, never an earlier one

// nobody played brawlhalla before 2014; an earlier time is a broken clock or none at all. once the file is parsed its
// patch narrows this down (`match-times.ts`)
const earliestPlayedAtMs = Date.UTC(2014, 0, 1)
// a computer's clock may run a little ahead of ours
const clockSlackMs = 5 * 60 * 1000

// null for a time that can't be right
export function believedPlayedAt(lastModifiedMs: number | undefined, now: Date): Date | null {
  if (lastModifiedMs === undefined || !Number.isFinite(lastModifiedMs)) {
    return null
  }

  if (lastModifiedMs < earliestPlayedAtMs || lastModifiedMs > now.getTime() + clockSlackMs) {
    return null
  }

  return new Date(Math.min(lastModifiedMs, now.getTime()))
}
