const second = 1000
const minute = 60 * second

// the longer nothing changed, the longer until the next look
const paces = [
  { untilMs: minute, everyMs: 3 * second },
  { untilMs: 5 * minute, everyMs: 10 * second },
  { untilMs: 30 * minute, everyMs: 30 * second },
]

// how long to wait before looking again whether a replay was read; null once it has taken so long that the page stops
export function nextCheckMs(waitedMs: number): number | null {
  return paces.find(({ untilMs }) => waitedMs < untilMs)?.everyMs ?? null
}
