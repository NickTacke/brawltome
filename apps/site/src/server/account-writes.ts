import '@tanstack/react-start/server-only'
import type { AccountPinnedPlayersContract } from '@brawltome/contracts'
import {
  accountApiSchema,
  accountPinnedPlayersSchema,
  accountSignOutSchema,
  createdApiKeySchema,
} from '@brawltome/contracts'
import type { ApiKeyWriteAnswer, PinWriteAnswer, SignOutAnswer } from '../components/account/account-model'
import { ApiAnswerError, writeApi } from './api'
import type { VisitorSession } from './session-cookie'
import { logFailure, siteTelemetry } from './telemetry'

export type AccountWriteRequest = {
  session: Pick<VisitorSession, 'token' | 'drop'>
  isSameOrigin: boolean
}

// a failure for the visitor to retry, unless the session ended elsewhere or ran out
export function failedWrite(event: string, error: unknown): { kind: 'signedOut' } | { kind: 'failed' } {
  if (error instanceof ApiAnswerError && error.status === 401) {
    return { kind: 'signedOut' }
  }

  logFailure(event, error)

  return { kind: 'failed' }
}

type PinWrite = (sessionHeaders: { headers: Record<string, string> }) => Promise<AccountPinnedPlayersContract>

// with the session cookie a write from another site would act as the visitor, so it never reaches the api
export function refusesRequest(request: AccountWriteRequest, description: string): boolean {
  if (request.isSameOrigin) {
    return false
  }

  siteTelemetry.logger.error('site.account.write_refused', undefined, { action: description })

  return true
}

async function writePins(request: AccountWriteRequest, description: string, write: PinWrite): Promise<PinWriteAnswer> {
  if (refusesRequest(request, description)) {
    return { kind: 'failed' }
  }

  if (!request.session.token) {
    return { kind: 'signedOut' }
  }

  try {
    const pins = await write({ headers: { 'x-visitor-session': request.session.token } })

    return { kind: 'saved', pinOrder: pins.map(({ brawlhallaId }) => brawlhallaId) }
  } catch (error) {
    return failedWrite('site.account.pins_write_failed', error)
  }
}

// the api refuses a pin past the limit, which reads as failed here; the button already knows the count
export function pinForVisitor(brawlhallaId: number, request: AccountWriteRequest): Promise<PinWriteAnswer> {
  const description = `pin player ${brawlhallaId}`
  const body = { brawlhallaId }

  return writePins(request, description, (options) =>
    writeApi('POST', '/account/pinned-players', body, accountPinnedPlayersSchema, description, options),
  )
}

export function unpinForVisitor(brawlhallaId: number, request: AccountWriteRequest): Promise<PinWriteAnswer> {
  const description = `unpin player ${brawlhallaId}`
  const path = `/account/pinned-players/${brawlhallaId}`

  return writePins(request, description, (options) =>
    writeApi('DELETE', path, undefined, accountPinnedPlayersSchema, description, options),
  )
}

export function reorderPinsForVisitor(brawlhallaIds: number[], request: AccountWriteRequest): Promise<PinWriteAnswer> {
  const description = 'reorder pinned players'
  const body = { brawlhallaIds }

  return writePins(request, description, (options) =>
    writeApi('PUT', '/account/pinned-players', body, accountPinnedPlayersSchema, description, options),
  )
}

async function writeApiKey(
  request: AccountWriteRequest,
  description: string,
  write: (sessionHeaders: { headers: Record<string, string> }) => Promise<ApiKeyWriteAnswer>,
): Promise<ApiKeyWriteAnswer> {
  if (refusesRequest(request, description)) {
    return { kind: 'failed' }
  }

  if (!request.session.token) {
    return { kind: 'signedOut' }
  }

  try {
    return await write({ headers: { 'x-visitor-session': request.session.token } })
  } catch (error) {
    return failedWrite('site.account.api_key_write_failed', error)
  }
}

export function createApiKeyForVisitor(name: string, request: AccountWriteRequest): Promise<ApiKeyWriteAnswer> {
  const description = 'create api key'

  return writeApiKey(request, description, async (options) => {
    const body = { name }
    const created = await writeApi('POST', '/account/api/keys', body, createdApiKeySchema, description, options)

    return { kind: 'created', ...created }
  })
}

export function deleteApiKeyForVisitor(id: string, request: AccountWriteRequest): Promise<ApiKeyWriteAnswer> {
  const description = `delete api key ${id}`

  return writeApiKey(request, description, async (options) => {
    const path = `/account/api/keys/${id}`

    return { kind: 'deleted', api: await writeApi('DELETE', path, undefined, accountApiSchema, description, options) }
  })
}

// the cookie is cleared only after the api ends the session
export async function signOutVisitor(request: AccountWriteRequest): Promise<SignOutAnswer> {
  const description = 'sign out'

  if (refusesRequest(request, description)) {
    return { kind: 'failed' }
  }

  if (!request.session.token) {
    return { kind: 'signedOut' }
  }

  try {
    const options = { headers: { 'x-visitor-session': request.session.token } }

    await writeApi('POST', '/account/sign-out', {}, accountSignOutSchema, description, options)
  } catch (error) {
    logFailure('site.account.sign_out_failed', error)

    return { kind: 'failed' }
  }

  request.session.drop()

  return { kind: 'signedOut' }
}
