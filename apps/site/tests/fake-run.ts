import type { RefreshAnswer } from '../src/components/refresh/refresh-answer'

type FakeOptions = {
  answers: RefreshAnswer[]
  challengeToken?: string | null
  refreshedAfterLoads?: number
  failingLoads?: boolean
}

// answers come in order, the last one repeats; time only moves when the run waits
export function fakeRun<Status>({
  answers,
  challengeToken = 'token',
  refreshedAfterLoads = 1,
  failingLoads,
}: FakeOptions) {
  const statuses: Status[] = []
  const tokens: Array<string | undefined> = []
  const waitsMs: number[] = []
  let loads = 0

  const run = {
    request: async (turnstileToken?: string) => {
      tokens.push(turnstileToken)

      return answers[Math.min(tokens.length - 1, answers.length - 1)]
    },
    solveChallenge: async () => challengeToken,
    reload: async () => {
      loads += 1

      if (failingLoads) {
        throw new Error('load player 7: the player could not be read')
      }
    },
    isRefreshed: () => loads >= refreshedAfterLoads,
    wait: async (milliseconds: number) => {
      waitsMs.push(milliseconds)
    },
    isCancelled: () => false,
    setStatus: (status: Status) => statuses.push(status),
  }

  return { run, statuses, tokens, waitsMs, loads: () => loads }
}
