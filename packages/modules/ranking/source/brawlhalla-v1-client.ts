import { decodeLeaderboardPage } from '../domain/decode-leaderboard-page'
import type { LeaderboardMode, RegionalLeaderboardScope, SourceLeaderboardPage } from '../domain/leaderboard-source'
import {
  LeaderboardSourceError,
  leaderboardModes,
  leaderboardSourcePageSize,
  regionalLeaderboardScopes,
} from '../domain/leaderboard-source'

const sourceBase = 'https://api.brawlhalla.com/v1/leaderboard/ranked'

const sourceModes: Record<LeaderboardMode, string> = {
  '1v1': '1v1',
  '2v2': '2v2',
  solo2v2: 'solo_2v2',
  '3v3': '3v3',
}

type PageRequest = { mode: LeaderboardMode; region: RegionalLeaderboardScope; page: number }

function retryAfterSeconds(response: Response): number {
  const value = response.headers.get('retry-after') ?? ''
  const seconds = Number.parseInt(value, 10)

  if (Number.isFinite(seconds) && seconds > 0) {
    return seconds + 1
  }

  const dateMs = Date.parse(value)

  if (Number.isFinite(dateMs) && dateMs > Date.now()) {
    return Math.ceil((dateMs - Date.now()) / 1_000) + 1
  }

  return 6
}

function requireSupportedRequest(input: PageRequest): void {
  if (!leaderboardModes.includes(input.mode)) {
    throw new LeaderboardSourceError('source_contract_invalid', `unsupported source mode ${input.mode}`, false)
  }

  if (!regionalLeaderboardScopes.includes(input.region)) {
    throw new LeaderboardSourceError('source_contract_invalid', `unsupported source region ${input.region}`, false)
  }

  if (!Number.isSafeInteger(input.page) || input.page < 1) {
    throw new LeaderboardSourceError('source_contract_invalid', 'source page must be a positive integer', false)
  }
}

function responseError(status: number, input: PageRequest): LeaderboardSourceError {
  const board = `${input.mode}/${input.region}`

  if (status === 429) {
    return new LeaderboardSourceError('source_rate_limited', `V1 leaderboard returned 429 for ${board}`, true)
  }

  if (status === 404) {
    return new LeaderboardSourceError('source_not_found', `V1 leaderboard returned 404 for ${board}`, false)
  }

  return new LeaderboardSourceError(
    'source_unavailable',
    `V1 leaderboard returned ${status} for ${board}`,
    status >= 500,
  )
}

export async function fetchLeaderboardPage(
  input: PageRequest,
  dependencies: {
    fetcher?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    timeoutMs?: number
    onRateLimited?: (retryAfterSeconds: number) => Promise<void>
  } = {},
): Promise<SourceLeaderboardPage> {
  requireSupportedRequest(input)

  const query = `region=${input.region}&game_mode=${sourceModes[input.mode]}&page=${input.page}`
  const url = `${sourceBase}?${query}&max_results=${leaderboardSourcePageSize}&leaderboard=prod`
  let response: Response

  try {
    response = await (dependencies.fetcher ?? fetch)(url, {
      signal: AbortSignal.timeout(dependencies.timeoutMs ?? 15_000),
    })
  } catch (error) {
    throw new LeaderboardSourceError(
      'source_transport_failed',
      `V1 leaderboard request failed for ${input.mode}/${input.region}`,
      true,
      { cause: error },
    )
  }

  if (response.status === 429) {
    await dependencies.onRateLimited?.(retryAfterSeconds(response))
  }

  if (!response.ok) {
    throw responseError(response.status, input)
  }

  let body: unknown

  try {
    body = await response.json()
  } catch (error) {
    throw new LeaderboardSourceError('source_contract_invalid', 'V1 leaderboard returned invalid JSON', false, {
      cause: error,
    })
  }

  return decodeLeaderboardPage(body, input)
}
