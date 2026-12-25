import { describe, expect, test } from 'bun:test'
import { createMemoryHistory, createRouter, RouterContextProvider } from '@tanstack/react-router'
import { renderToStaticMarkup } from 'react-dom/server'
import type { LookupStatus } from '../src/components/lookup/lookup-run'
import { PlayerLookup } from '../src/components/lookup/PlayerLookup'
import { routeTree } from '../src/routeTree.gen'

function renderLookup(status: LookupStatus): string {
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/player/1234'] }) })

  return renderToStaticMarkup(
    <RouterContextProvider router={router}>
      <PlayerLookup playerId={1234} status={status} onRetry={() => {}} />
    </RouterContextProvider>,
  )
}

describe('player lookup', () => {
  test('a running lookup is a heading and one quiet line, with no spinner', () => {
    const html = renderLookup('looking')

    expect(html).toContain('Looking up player 1234…')
    expect(html).not.toContain('animate-spin')
    expect(html).not.toContain('<button')
  })

  test('a found player says the profile is on its way', () => {
    expect(renderLookup('found')).toContain('Loading the profile…')
  })

  test('a player that never turns up reads as not found, with the search to find another', () => {
    const html = renderLookup('missing')

    expect(html).toContain('Player not found')
    expect(html).toContain('placeholder="Search players or guilds..."')
    expect(html).not.toContain('Try again')
  })

  test.each([
    ['refused', 'Too many lookups'],
    ['unverified', 'verify your browser'],
    ['failed', 'Something went wrong on our side'],
  ] as const)('a %p lookup explains itself and offers a retry', (status, explanation) => {
    const html = renderLookup(status)

    expect(html).toContain('Couldn&#x27;t look up player 1234')
    expect(html).toContain(explanation)
    expect(html).toContain('Try again</button>')
  })

  test.each([
    ['looking', 'telescope'],
    ['found', 'telescope'],
    ['missing', 'telescope'],
    ['refused', 'rip'],
    ['unverified', 'rip'],
    ['failed', 'rip'],
  ] as const)('a %p lookup shows the legend with the %s', (status, emote) => {
    expect(renderLookup(status)).toMatch(new RegExp(`/site/ulgrim-${emote}-[0-9a-f]{16}\\.webp`))
  })

  // the picture changes when a lookup fails, and a room of its own height would move the words under it
  test('every state keeps the room of the tallest picture, so a change of state moves no words', () => {
    const roomOf = (status: LookupStatus) => /--picture-room:([\d.]+)/.exec(renderLookup(status))?.[1]
    const statuses: LookupStatus[] = ['looking', 'found', 'missing', 'refused', 'unverified', 'failed']

    const telescopeHeight = /height:([\d.]+)em/.exec(renderLookup('looking'))?.[1]

    expect(telescopeHeight).toBeDefined()
    expect(statuses.map(roomOf)).toEqual(statuses.map(() => telescopeHeight))
  })

  test('the status line is announced as it changes', () => {
    expect(renderLookup('looking')).toContain('aria-live="polite"')
  })
})
