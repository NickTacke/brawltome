import '@tanstack/react-start/server-only'
import type {
  AccountPinnedPlayersContract,
  PlayerRankedProfileContract,
  PrimaryPlayerVerificationStateContract,
} from '@brawltome/contracts'
import {
  accountApiSchema,
  accountPinnedPlayersSchema,
  accountSessionSchema,
  mainLegendKey,
  nullablePlayerRankedProfileSchema,
  primaryPlayerVerificationStateSchema,
} from '@brawltome/contracts'
import type { AccountPage, ApiState, PlayerFacts } from '../components/account/account-model'
import { toPinnedPlayerRow, toVerification } from '../components/account/account-model'
import { accountLinks } from './account-links'
import { readApi } from './api'
import { readSignedInPcs } from './desktop-link-writes'
import { readLastSkins } from './last-skins'
import { optionalRead, readOptional } from './optional-read'
import { readManyPlayers } from './read-players'
import { readSeasonStarts } from './season-starts'
import type { VisitorSession } from './session-cookie'
import { sessionHeaders } from './session-headers'
import { logFailure } from './telemetry'

const rankedReadsAtOnce = 5

export type AccountSession = Pick<VisitorSession, 'token' | 'keepUntil'>

function readAccountParts(
  sessionToken: string,
): Promise<[AccountPinnedPlayersContract, PrimaryPlayerVerificationStateContract]> {
  const description = 'load account'

  return Promise.all([
    readApi('/account/pinned-players', accountPinnedPlayersSchema, description, sessionHeaders(sessionToken)),
    readApi('/account/primary-player', primaryPlayerVerificationStateSchema, description, sessionHeaders(sessionToken)),
  ])
}

export async function readApiState(sessionToken: string | undefined): Promise<ApiState> {
  if (!sessionToken) {
    return { status: 'failed' }
  }

  const options = { ...optionalRead, ...sessionHeaders(sessionToken) }

  const readKeys = async (): Promise<ApiState> => {
    const api = await readApi('/account/api', accountApiSchema, 'load api keys', options)

    return { status: 'loaded', api }
  }

  return readOptional(readKeys, { status: 'failed' })
}

type RankedById = Map<number, PlayerRankedProfileContract | null>

function readRanked(brawlhallaId: number): Promise<PlayerRankedProfileContract | null> {
  const path = `/players/${brawlhallaId}/ranked`
  const description = `load pinned player ${brawlhallaId}`

  return readOptional(() => readApi(path, nullablePlayerRankedProfileSchema, description, optionalRead), null)
}

async function readRankedProfiles(brawlhallaIds: number[]): Promise<RankedById> {
  const rankedById: RankedById = new Map()

  for (let start = 0; start < brawlhallaIds.length; start += rankedReadsAtOnce) {
    const batch = brawlhallaIds.slice(start, start + rankedReadsAtOnce)
    const profiles = await Promise.all(batch.map(readRanked))

    for (const [index, brawlhallaId] of batch.entries()) {
      rankedById.set(brawlhallaId, profiles[index])
    }
  }

  return rankedById
}

// the facts only decorate a row, so a pin whose player can't be read still shows
async function readFactsById(brawlhallaIds: number[]): Promise<Map<number, PlayerFacts>> {
  const [{ players }, rankedById, lastSkinOf] = await Promise.all([
    readManyPlayers(brawlhallaIds, 'load pinned players'),
    readRankedProfiles(brawlhallaIds),
    readLastSkins(brawlhallaIds),
  ])

  const playerById = new Map(players.map((player) => [player.brawlhallaId, player]))

  return new Map(
    brawlhallaIds.map((brawlhallaId) => {
      const player = playerById.get(brawlhallaId)

      const facts = {
        name: player?.name ?? null,
        mainLegendKey: player ? mainLegendKey(player) : null,
        lastSkinOf: (legendKey: string | null) => lastSkinOf(brawlhallaId, legendKey),
        ranked: rankedById.get(brawlhallaId) ?? null,
      }

      return [brawlhallaId, facts]
    }),
  )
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

export type SignedInParts = Omit<SignedInPage, 'kind' | 'verifySteamUrl' | 'apiState' | 'signedInPcs'>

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

  const { displayName, avatarUrl } = current.account
  const parts = await loadSignedInParts(session.token)

  return { account: { displayName, avatarUrl }, ...parts }
}

async function loadAccountOrThrow(session: AccountSession): Promise<AccountPage> {
  const links = accountLinks(process.env.PUBLIC_API_URL, 'account')
  const signedIn = await readSignedInAccount(session)

  if (!signedIn || !session.token) {
    return { kind: 'signedOut', signInUrl: links.signIn }
  }

  const [apiState, signedInPcs] = await Promise.all([readApiState(session.token), readSignedInPcs(session.token)])

  return { kind: 'signedIn', ...signedIn, verifySteamUrl: links.verifySteam, apiState, signedInPcs }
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
