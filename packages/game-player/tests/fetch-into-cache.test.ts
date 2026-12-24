import { afterEach, expect, test } from 'bun:test'
import { fetchIntoCache } from '../src/picture/fetch-into-cache'

const nativeFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = nativeFetch
})

test('takes in every file, and stops at one that is not there', async () => {
  const asked: string[] = []
  const signal = new AbortController().signal

  Object.assign(globalThis, {
    fetch: async (url: string) => {
      asked.push(url)

      return new Response(null, { status: url === 'gone' ? 404 : 200 })
    },
  })

  await fetchIntoCache(['one', 'two'], signal)
  expect(asked).toEqual(['one', 'two'])

  await expect(fetchIntoCache(['gone', 'three'], signal)).rejects.toThrow('load gone: 404')
  expect(asked).toEqual(['one', 'two', 'gone'])
})
