// when the viewer asks the partner's route again while a replay is parsed or drawn. a parse takes about 8 s and
// drawing about a minute, and every ask costs the partner's key a request, so the first asks cover the parse, then
// it settles to every 10 s and later every 30 s
const firstAsksMs = [3000, 8000, 13_000]
const tenSecondsUntilMs = 2 * 60_000
const giveUpAfterMs = 10 * 60_000

// askAgainInMs is how long to wait before the next ask, given how long the viewer has waited; null once it gives up
export function askAgainInMs(waitedMs: number): number | null {
  const nextFirstAsk = firstAsksMs.find((askMs) => askMs > waitedMs)

  if (nextFirstAsk !== undefined) {
    return nextFirstAsk - waitedMs
  }

  if (waitedMs >= giveUpAfterMs) {
    return null
  }

  return waitedMs < tenSecondsUntilMs ? 10_000 : 30_000
}
