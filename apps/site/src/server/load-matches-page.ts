import '@tanstack/react-start/server-only'
import { accountSessionSchema, replayAccessSchema } from '@brawltome/contracts'
import type { MatchesPage } from '../components/matches/matches-model'
import { accountLinks } from './account-links'
import { readApi } from './api'
import type { MatchListOptions } from './match-lists'
import { loadMyMatches, loadOlderMatches, loadRecentMatches } from './match-lists'
import { loadMyReplays } from './replay-data'
import { sessionHeaders } from './session-headers'

export async function loadMatchesPage(
  sessionToken: string | undefined,
  options: MatchListOptions = {},
): Promise<MatchesPage> {
  const links = accountLinks(process.env.PUBLIC_API_URL)
  const headers = sessionHeaders(sessionToken)
  // until replays open to everyone, the page is still "coming soon" for all but the operators
  const access = await readApi('/me/replays/access', replayAccessSchema, 'load matches page', headers)
  const loadedAt = new Date().toISOString()

  if (!access.canSee) {
    return { kind: 'comingSoon' }
  }

  const current = sessionToken ? await readApi('/account', accountSessionSchema, 'load matches page', headers) : null

  if (!sessionToken || current?.status !== 'signedIn') {
    const recent = await loadRecentMatches(sessionToken, options)

    return { kind: 'signedOut', signInUrl: links.signIn, recent, loadedAt }
  }

  const [uploads, mine, recent] = await Promise.all([
    loadMyReplays(sessionToken),
    loadMyMatches(sessionToken, options),
    loadRecentMatches(sessionToken, options),
  ])

  // most visitors have none, and aren't asked about
  const older = uploads.hasOlderMatches ? await loadOlderMatches(sessionToken, options) : null

  return {
    kind: 'signedIn',
    // a verified player, or an operator, who may upload without one
    canUpload: access.canUpload,
    verifySteamUrl: links.verifySteam,
    replays: uploads.replays,
    mine,
    recent,
    older,
    loadedAt,
  }
}
