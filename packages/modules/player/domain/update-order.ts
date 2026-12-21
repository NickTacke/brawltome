// createdAt is a UTC timestamp in one fixed-width format, so comparing the text compares the times
export type UpdateOrder = { createdAt: string | null; operationId: string | null }

export function isNewerUpdate(left: UpdateOrder, right: UpdateOrder): boolean {
  if (!left.createdAt) {
    return false
  }

  if (!right.createdAt) {
    return true
  }

  if (left.createdAt !== right.createdAt) {
    return left.createdAt > right.createdAt
  }

  return (left.operationId ?? '') > (right.operationId ?? '')
}
