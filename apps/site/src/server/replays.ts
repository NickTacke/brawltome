import { MAX_SEARCH_LENGTH, matchIdSchema, matchListQueues } from '@brawltome/contracts'
import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import { z } from 'zod'
import type { ListFilter } from '../components/matches/matches-model'
import { readReplayForm } from '../components/matches/upload/replay-form'
import { loadMatchesPage } from './load-matches-page'
import { loadMyMatches, loadOlderMatches, loadRecentMatches } from './match-lists'
import { loadMatch, uploadForVisitor } from './replay-data'
import { currentSession } from './session-cookie'
import { currentWriteRequest } from './write-request'

const filterShape = {
  queue: z.enum(matchListQueues).optional(),
  q: z.string().max(MAX_SEARCH_LENGTH).optional(),
} satisfies Record<keyof ListFilter, z.ZodType>

const listOptionsSchema = z.object(filterShape)

export const getMatchesPage = createServerFn({ method: 'GET' })
  .validator((data: unknown) => listOptionsSchema.parse(data ?? {}))
  .handler(({ data }) => {
    // one visitor's uploads, so no cache between the browser and the site may keep them
    setResponseHeader('cache-control', 'private, no-store')

    return loadMatchesPage(currentSession().token, data)
  })

export const uploadReplays = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    if (!(data instanceof FormData)) {
      throw new Error('upload replays: expected form data')
    }

    return data
  })
  .handler(({ data }) => uploadForVisitor(readReplayForm(data), currentWriteRequest()))

export const getMatch = createServerFn({ method: 'GET' })
  .validator((id: unknown) => matchIdSchema.parse(id))
  .handler(({ data: id }) => {
    // the visitor's session decides whether they may see replays yet
    setResponseHeader('cache-control', 'private, no-store')

    return loadMatch(id, currentSession().token)
  })

const morePageInputSchema = listOptionsSchema.extend({ list: z.enum(['yours', 'everyone']), cursor: z.string() })

export const getMoreMatches = createServerFn({ method: 'GET' })
  .validator((data: unknown) => {
    const parsed = morePageInputSchema.safeParse(data)

    if (!parsed.success) {
      throw new Error('load more matches: expected a list and a cursor')
    }

    return parsed.data
  })
  .handler(async ({ data }) => {
    setResponseHeader('cache-control', 'private, no-store')

    const token = currentSession().token

    const { list, ...options } = data

    if (list === 'everyone') {
      return loadRecentMatches(token, options)
    }

    if (!token) {
      return { matches: [], nextCursor: null }
    }

    const page = await loadMyMatches(token, options)

    return { matches: page.matches, nextCursor: page.nextCursor }
  })

const moreOlderInputSchema = listOptionsSchema.extend({ cursor: z.string() })

export const getMoreOlderMatches = createServerFn({ method: 'GET' })
  .validator((data: unknown) => {
    const parsed = moreOlderInputSchema.safeParse(data)

    if (!parsed.success) {
      throw new Error('load more older replays: expected a cursor')
    }

    return parsed.data
  })
  .handler(({ data }) => {
    setResponseHeader('cache-control', 'private, no-store')

    const token = currentSession().token

    return token ? loadOlderMatches(token, data) : { matches: [], nextCursor: null }
  })
