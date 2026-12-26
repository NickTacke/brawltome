import { describe, expect, test } from 'bun:test'
import type { BrawltomeClient } from '../src'
import { createClient } from '../src'
import { createFetchMock, jsonResponse } from './fetch-mock'

const key = 'bt_0123456789abcdefghijklmnopqrstuv'
const baseUrl = 'https://api.brawltome.app/v1'

async function sentUrl(...input: Parameters<BrawltomeClient['getLegendPlayers']>) {
  const mock = createFetchMock([jsonResponse({ season: 43 })])

  expect(await createClient({ key, fetch: mock.fetch }).getLegendPlayers(...input)).toEqual({ season: 43 } as never)

  return mock.requests[0]?.url
}

test('getLegendPlaces asks for a player by id', async () => {
  const mock = createFetchMock([jsonResponse({ places: [] })])

  expect(await createClient({ key, fetch: mock.fetch }).getLegendPlaces(7)).toEqual({ places: [] } as never)
  expect(mock.requests[0]?.url).toBe(`${baseUrl}/players/7/legend-places`)
})

describe('getLegendPlayers', () => {
  test('asks for a legend by name or id', async () => {
    expect(await sentUrl('ada')).toBe(`${baseUrl}/legends/ada/players`)
    expect(await sentUrl(14)).toBe(`${baseUrl}/legends/14/players`)
    expect(await sentUrl('Qinghua & Baobao')).toBe(`${baseUrl}/legends/Qinghua%20%26%20Baobao/players`)
  })

  test('sends the region and the page, and nothing that is left out', async () => {
    expect(await sentUrl('ada', { region: 'EU', page: 2 })).toBe(`${baseUrl}/legends/ada/players?region=EU&page=2`)
    expect(await sentUrl('ada', { region: undefined, page: 3 })).toBe(`${baseUrl}/legends/ada/players?page=3`)
  })
})
