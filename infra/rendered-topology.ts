export function checkExactKeys(
  violations: string[],
  subject: string,
  value: Record<string, unknown>,
  expected: string[],
): void {
  if (!sameValues(Object.keys(value), expected)) {
    violations.push(`${subject} must be exactly: ${[...expected].sort().join(', ')}`)
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function sameValues(left: string[], right: string[]): boolean {
  const sortedLeft = [...left].sort()
  const sortedRight = [...right].sort()

  return sortedLeft.length === sortedRight.length && sortedLeft.every((value, index) => value === sortedRight[index])
}
