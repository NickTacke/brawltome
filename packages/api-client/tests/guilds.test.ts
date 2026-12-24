import { describe, expect, test } from 'bun:test'
import type { BrawltomeClient } from '../src'
import { createClient } from '../src'
import { createFetchMock, jsonResponse } from './fetch-mock'

const key = 'bt_0123456789abcdefghijklmnopqrstuv'
const baseUrl = 'https://api.brawltome.app/v1'

async function sentUrl(call: (client: BrawltomeClient) => Promise<unknown>) {
  const mock = createFetchMock([jsonResponse({ answer: true })])

  expect(await call(createClient({ key, fetch: mock.fetch }))).toEqual({ answer: true })

  return mock.requests[0]?.url
}

describe('getGuild', () => {
  test('asks for a guild by its id', async () => {
    expect(await sentUrl((client) => client.getGuild(1083041))).toBe(`${baseUrl}/guilds/1083041`)
  })
})

describe('getGuilds', () => {
  test('sends the order and the page, and nothing that is left out', async () => {
    expect(await sentUrl((client) => client.getGuilds())).toBe(`${baseUrl}/guilds`)

    expect(await sentUrl((client) => client.getGuilds({ order: 'xp', page: undefined }))).toBe(
      `${baseUrl}/guilds?order=xp`,
    )

    expect(await sentUrl((client) => client.getGuilds({ order: 'averageElo', page: 2, perPage: 50 }))).toBe(
      `${baseUrl}/guilds?order=averageElo&page=2&perPage=50`,
    )
  })
})
