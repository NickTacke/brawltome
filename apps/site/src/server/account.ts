import { newApiKeyInputSchema } from '@brawltome/contracts'
import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import { z } from 'zod'
import { loadAccountThemes, themeWriteSchema, writeThemeForVisitor } from './account-themes'
import {
  createApiKeyForVisitor,
  deleteApiKeyForVisitor,
  pinForVisitor,
  reorderPinsForVisitor,
  signOutVisitor,
  unpinForVisitor,
} from './account-writes'
import { loadAccount, readApiState } from './load-account'
import { loadRailAccount } from './load-rail-account'
import { currentSession } from './session-cookie'
import { currentWriteRequest } from './write-request'

const brawlhallaIdSchema = z.number().int().positive().max(2_147_483_647)
// the api's own ceiling for an order, which keeps legacy accounts above the pin limit able to reorder
const pinOrderSchema = z.array(brawlhallaIdSchema).max(100)

const apiKeyNameSchema = newApiKeyInputSchema.shape.name

export const getAccount = createServerFn({ method: 'GET' }).handler(() => {
  // one visitor's account, so no cache between the browser and the site may keep it
  setResponseHeader('cache-control', 'private, no-store')

  return loadAccount(currentSession())
})

// after hydration on every page, so a visitor without the session cookie gets an answer without an api call
export const getRailAccount = createServerFn({ method: 'GET' }).handler(async () => {
  setResponseHeader('cache-control', 'private, no-store')

  const session = currentSession()
  const [account, themes] = await Promise.all([loadRailAccount(session), loadAccountThemes(session.token)])

  // beside the account, not around it: a tab from before the last deploy calls this too and reads the account from it
  return { ...account, themes }
})

export const pinAccountPlayer = createServerFn({ method: 'POST' })
  .validator(brawlhallaIdSchema)
  .handler(({ data: brawlhallaId }) => pinForVisitor(brawlhallaId, currentWriteRequest()))

export const unpinAccountPlayer = createServerFn({ method: 'POST' })
  .validator(brawlhallaIdSchema)
  .handler(({ data: brawlhallaId }) => unpinForVisitor(brawlhallaId, currentWriteRequest()))

export const reorderAccountPins = createServerFn({ method: 'POST' })
  .validator(pinOrderSchema)
  .handler(({ data: brawlhallaIds }) => reorderPinsForVisitor(brawlhallaIds, currentWriteRequest()))

export const getAccountApi = createServerFn({ method: 'GET' }).handler(() => {
  setResponseHeader('cache-control', 'private, no-store')

  return readApiState(currentSession().token)
})

export const createAccountApiKey = createServerFn({ method: 'POST' })
  .validator(apiKeyNameSchema)
  .handler(({ data: name }) => {
    setResponseHeader('cache-control', 'private, no-store')

    return createApiKeyForVisitor(name, currentWriteRequest())
  })

export const deleteAccountApiKey = createServerFn({ method: 'POST' })
  .validator(z.uuid())
  .handler(({ data: id }) => deleteApiKeyForVisitor(id, currentWriteRequest()))

export const writeAccountTheme = createServerFn({ method: 'POST' })
  .validator(themeWriteSchema)
  .handler(({ data: write }) => writeThemeForVisitor(write, currentWriteRequest()))

export const signOutAccount = createServerFn({ method: 'POST' }).handler(() => signOutVisitor(currentWriteRequest()))
