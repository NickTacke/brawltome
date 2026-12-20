export type ClanPublicationResult = 'applied' | 'already-applied' | 'fenced' | 'superseded'

// a slow refresh must not roll the clan back
export function isOlderThanLastSuccess(checkedAt: Date, lastSuccessAt: Date | null | undefined): boolean {
  if (!lastSuccessAt) {
    return false
  }

  return lastSuccessAt > checkedAt
}
