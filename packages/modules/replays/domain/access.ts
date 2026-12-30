export type ReplayAccess = {
  operatorAccountIds: readonly string[]
  isOpen: boolean
}

// until replays open to everyone, only operators see them or upload any
export function canUseReplays({ operatorAccountIds, isOpen }: ReplayAccess, accountId: string): boolean {
  return isOpen || operatorAccountIds.includes(accountId)
}
