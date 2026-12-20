export function isOneOf<T extends string>(allowed: readonly T[], value: string | null): value is T {
  return allowed.some((candidate) => candidate === value)
}
