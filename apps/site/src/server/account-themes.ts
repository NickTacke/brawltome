import '@tanstack/react-start/server-only'
import type { AccountThemesContract } from '@brawltome/contracts'
import {
  accountThemesSchema,
  deleteThemeInputSchema,
  saveThemeInputSchema,
  selectThemeInputSchema,
} from '@brawltome/contracts'
import { z } from 'zod'
import type { ThemeWriteAnswer } from '../components/theme/theme-account'
import type { AccountWriteRequest } from './account-writes'
import { refusesRequest } from './account-writes'
import { ApiAnswerError, readApi, writeApi } from './api'
import { optionalRead, readOptional } from './optional-read'
import { logFailure } from './telemetry'

export const themeWriteSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('save'), theme: saveThemeInputSchema }),
  z.object({ kind: z.literal('delete'), ...deleteThemeInputSchema.shape }),
  z.object({ kind: z.literal('select'), ...selectThemeInputSchema.shape }),
])

type AccountThemeWrite = z.infer<typeof themeWriteSchema>

async function readThemes(sessionToken: string): Promise<AccountThemesContract | null> {
  const options = { ...optionalRead, headers: { 'x-visitor-session': sessionToken } }

  try {
    return await readApi('/account/themes', accountThemesSchema, 'load account themes', options)
  } catch (error) {
    // a cookie of a session that ended is no failure
    if (error instanceof ApiAnswerError && error.status === 401) {
      return null
    }

    throw error
  }
}

// null without a session, and when the api can't say: the browser then keeps the themes it has
export function loadAccountThemes(sessionToken: string | undefined): Promise<AccountThemesContract | null> {
  if (!sessionToken) {
    return Promise.resolve(null)
  }

  return readOptional(() => readThemes(sessionToken), null)
}

function sendThemeWrite(write: AccountThemeWrite, sessionToken: string): Promise<AccountThemesContract> {
  const options = { headers: { 'x-visitor-session': sessionToken } }

  switch (write.kind) {
    case 'save': {
      const { id, ...theme } = write.theme

      return writeApi('PUT', `/account/themes/${id}`, theme, accountThemesSchema, `save theme ${id}`, options)
    }

    case 'delete': {
      const path = `/account/themes/${write.id}`

      return writeApi('DELETE', path, undefined, accountThemesSchema, `delete theme ${write.id}`, options)
    }

    case 'select': {
      const body = { id: write.id }

      return writeApi('PUT', '/account/theme', body, accountThemesSchema, `choose theme ${write.id}`, options)
    }
  }
}

export async function writeThemeForVisitor(
  write: AccountThemeWrite,
  request: AccountWriteRequest,
): Promise<ThemeWriteAnswer> {
  if (refusesRequest(request, `${write.kind} theme`)) {
    return { kind: 'failed' }
  }

  if (!request.session.token) {
    return { kind: 'signedOut' }
  }

  try {
    await sendThemeWrite(write, request.session.token)

    return { kind: 'saved' }
  } catch (error) {
    logFailure('site.account.theme_write_failed', error)

    return { kind: 'failed' }
  }
}
