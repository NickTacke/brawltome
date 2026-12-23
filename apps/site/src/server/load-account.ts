import '@tanstack/react-start/server-only'
import type { AccountPinnedPlayersContract, PrimaryPlayerVerificationStateContract } from '@brawltome/contracts'
import {
  accountApiSchema,
  accountPinnedPlayersSchema,
  accountSessionSchema,
  nullablePlayerRankedProfileSchema,
  nullablePlayerReferenceSchema,
  primaryPlayerVerificationStateSchema,
} from '@brawltome/contracts'
import type { AccountPage, ApiState, PinnedPlayerRow, PlayerFacts } from '../components/account/account-model'
import { toPinnedPlayerRow, toVerification } from '../components/account/account-model'
import { accountLinks } from './account-links'
import { readApi } from './api'
import { loadTopPlayers } from './load-top-players'
import { optionalRead, readOptional } from './optional-read'
import { readSeasonStarts } from './season-starts'
import type { VisitorSession } from './session-cookie'
import { logFailure } from './telemetry'

const playerReadsAtOnce = 5

export type AccountSession = Pick<VisitorSession, 'token' | 'keepUntil'>

function sessionHeaders(sessionToken: string) {
  return { headers: { 'x-visitor-session': sessionToken } }
}

function readAccountParts(
  sessionToken: string,
): Promise<[AccountPinnedPlayersContract, PrimaryPlayerVerificationStateContract]> {
  const description = 'load account'

  return Promise.all([
    readApi('/account/pinned-players', accountPinnedPlayersSchema, description, sessionHeaders(sessionToken)),
    readApi('/account/primary-player', primaryPlayerVerificationStateSchema, description, sessionHeaders(sessionToken)),
  ])
}

async function readApiState(sessionToken: string): Promise<ApiState> {
  const options = { ...optionalRead, ...sessionHeaders(sessionToken) }

  const readKeys = async (): Promise<ApiState> => {
    const api = await readApi('/account/api', accountApiSchema, 'load api keys', options)

    return { status: 'loaded', api }
  }

  return readOptional(readKeys, { status: 'failed' })
}

// the facts only decorate a row, so a pin whose player can't be read still shows
async function readPlayerFacts(brawlhallaId: number): Promise<PlayerFacts> {
  const description = `load pinned player ${brawlhallaId}`
  const referencePath = `/players/${brawlhallaId}/reference`
  const rankedPath = `/players/${brawlhallaId}/ranked`
  const readReference = () => readApi(referencePath, nullablePlayerReferenceSchema, description, optionalRead)
  const readRanked = () => readApi(rankedPath, nullablePlayerRankedProfileSchema, description, optionalRead)

  const [reference, ranked] = await Promise.all([readOptional(readReference, null), readOptional(readRanked, null)])

  return { reference, ranked }
}

async function readFactsById(brawlhallaIds: number[]): Promise<Map<number, PlayerFacts>> {
  const factsById = new Map<number, PlayerFacts>()

  for (let start = 0; start < brawlhallaIds.length; start += playerReadsAtOnce) {
    const batch = brawlhallaIds.slice(start, start + playerReadsAtOnce)
    const batchFacts = await Promise.all(batch.map(readPlayerFacts))

    for (const [index, brawlhallaId] of batch.entries()) {
      factsById.set(brawlhallaId, batchFacts[index])
    }
  }

  return factsById
}

async function loadSignedInParts(sessionToken: string) {
  const [pins, verificationState] = await readAccountParts(sessionToken)
  const primaryId = verificationState.primaryPlayer?.brawlhallaId ?? null
  const pinOrder = pins.map(({ brawlhallaId }) => brawlhallaId)
  const playerIds = [...new Set(primaryId === null ? pinOrder : [primaryId, ...pinOrder])]
  const [factsById, seasonStarts] = await Promise.all([readFactsById(playerIds), readSeasonStarts()])

  const otherPins = pinOrder
    .filter((brawlhallaId) => brawlhallaId !== primaryId)
    .map((brawlhallaId) => toPinnedPlayerRow(brawlhallaId, factsById.get(brawlhallaId), seasonStarts))

  const verification = toVerification(verificationState, factsById, seasonStarts, new Date())

  return { verification, pins: otherPins, pinOrder }
}

type SignedInPage = Extract<AccountPage, { kind: 'signedIn' }>

export type SignedInParts = Omit<SignedInPage, 'kind' | 'verifySteamUrl' | 'apiState' | 'suggestions'>

// null without a session the api accepts
export async function readSignedInAccount(session: AccountSession): Promise<SignedInParts | null> {
  if (!session.token) {
    return null
  }

  const current = await readApi('/account', accountSessionSchema, 'load account', sessionHeaders(session.token))

  if (current.status === 'anonymous') {
    return null
  }

  session.keepUntil(new Date(current.sessionExpiresAt))

  const { displayName, avatarUrl, createdAt } = current.account
  const parts = await loadSignedInParts(session.token)

  return { account: { displayName, avatarUrl, createdAt }, ...parts }
}

// the top of the ladder for an account that follows nobody yet, only the account page asks for them
async function readSuggestions({ verification, pins }: SignedInParts): Promise<PinnedPlayerRow[]> {
  if (pins.length > 0) {
    return []
  }

  const ownId = verification.status === 'verified' ? verification.player.brawlhallaId : null
  const entries = (await loadTopPlayers('1v1', 'all')) ?? []

  const suggestedIds = entries
    .flatMap(({ identity }) => (identity.type === 'one-vs-one-player' ? identity.player.brawlhallaId : []))
    .filter((brawlhallaId) => brawlhallaId !== ownId)

  const [factsById, seasonStarts] = await Promise.all([readFactsById(suggestedIds), readSeasonStarts()])

  return suggestedIds.map((brawlhallaId) => toPinnedPlayerRow(brawlhallaId, factsById.get(brawlhallaId), seasonStarts))
}

async function loadAccountOrThrow(session: AccountSession): Promise<AccountPage> {
  const links = accountLinks(process.env.PUBLIC_API_URL)
  const signedIn = await readSignedInAccount(session)

  if (!signedIn || !session.token) {
    return { kind: 'signedOut', signInUrl: links.signIn }
  }

  const [apiState, suggestions] = await Promise.all([readApiState(session.token), readSuggestions(signedIn)])

  return { kind: 'signedIn', ...signedIn, suggestions, verifySteamUrl: links.verifySteam, apiState }
}

export async function loadAccount(session: AccountSession): Promise<AccountPage> {
  try {
    return await loadAccountOrThrow(session)
  } catch (error) {
    logFailure('site.account.load_failed', error)

    // thrown messages reach the page's html, so the detail only goes to the server log
    throw new Error('load account: the account could not be read')
  }
}
