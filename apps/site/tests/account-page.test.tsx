import { describe, expect, test } from 'bun:test'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { AccountPage, PinnedPlayerRow, SignedInPcs, Verification } from '../src/components/account/account-model'
import { SignedInPage } from '../src/components/account/SignedInPage'
import { SignedOutPanel } from '../src/components/account/SignedOutPanel'

const detail = 'Get an API key.'
const signInUrl = 'https://api.brawltome.app/auth/discord/login'
const verifySteamUrl = 'https://api.brawltome.app/auth/steam/link'

function row(brawlhallaId: number, name: string): PinnedPlayerRow {
  return {
    brawlhallaId,
    name,
    legendNameKey: 'bodvar',
    lastSkinId: null,
    region: 'EU',
    tier: 'Diamond',
    rating: 2010,
    peakRating: 2100,
    games: 20,
    topLegends: [{ key: 'orion', tier: 'Platinum', rating: 1850, games: 31 }],
    seasonRatings: [
      { time: Date.parse('2026-12-16T10:00:00.000Z'), rating: 1900 },
      { time: Date.parse('2026-12-20T10:00:00.000Z'), rating: 2010 },
    ],
  }
}

type SignedIn = Extract<AccountPage, { kind: 'signedIn' }>

const verifiedSeven: Verification = { status: 'verified', player: row(7, 'Seven'), standing: null }

const noKeys = {
  keys: [],
  usage: [{ area: 'replays' as const, dailyLimit: 100, recentDays: [{ day: '2026-12-23', used: 0 }] }],
}

type PageParts = { pins?: PinnedPlayerRow[]; pinOrder?: number[]; signedInPcs?: SignedInPcs }

function signedInPage(verification: Verification, parts: PageParts): SignedIn {
  const { pins = [row(8, 'Eight'), row(9, 'Nine')], pinOrder = pins.map(({ brawlhallaId }) => brawlhallaId) } = parts
  const { signedInPcs = { status: 'loaded', pcs: [] } } = parts

  return {
    kind: 'signedIn',
    account: { displayName: 'Ada', avatarUrl: null },
    verification,
    pins,
    pinOrder,
    verifySteamUrl,
    apiState: { status: 'loaded', api: noKeys },
    signedInPcs,
  }
}

// the page uses the router for links and reloads, so it renders inside a small one
async function renderInRouter(element: ReactNode): Promise<string> {
  const rootRoute = createRootRoute({ component: () => element })
  const history = createMemoryHistory({ initialEntries: ['/account'] })
  const router = createRouter({ routeTree: rootRoute, history })

  await router.load()

  return renderToStaticMarkup(<RouterProvider router={router} />)
}

function renderSignedIn(verification: Verification, parts: PageParts = {}, errorMessage: string | null = null) {
  return renderInRouter(<SignedInPage page={signedInPage(verification, parts)} errorMessage={errorMessage} />)
}

function buttonFor(html: string, label: string): string {
  return html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0] ?? ''
}

test("links to the windows app's page", async () => {
  const html = await renderSignedIn(verifiedSeven)

  expect(html).toMatch(/<a [^>]*href="\/app"[^>]*>Download<\/a>/)
})

test("says so when the signed-in PCs can't be read, since an empty list would look safe", async () => {
  const failed = await renderSignedIn(verifiedSeven, { signedInPcs: { status: 'failed' } })

  expect(failed).toContain('load your PCs')
  expect(await renderSignedIn(verifiedSeven)).not.toContain('load your PCs')
})

describe('signed out', () => {
  test('offers discord sign-in through the api', () => {
    const html = renderToStaticMarkup(<SignedOutPanel detail={detail} signInUrl={signInUrl} errorMessage={null} />)

    expect(html).toContain('Sign in to BrawlTome')
    expect(html).toContain(`href="${signInUrl}"`)
    expect(html).toContain('Continue with Discord')
    expect(html).not.toContain('role="alert"')
  })

  test('says why the last sign-in failed', () => {
    const html = renderToStaticMarkup(
      <SignedOutPanel detail={detail} signInUrl={signInUrl} errorMessage="Please try again." />,
    )

    expect(html).toContain('role="alert"')
    expect(html).toContain('Please try again.')
  })
})

describe('signed in', () => {
  test('shows the discord name and sign out', async () => {
    const html = await renderSignedIn({ status: 'unverified' })

    expect(html).toContain('Ada')
    expect(html).toContain('Sign out</span>')
  })

  test('puts the verified account first, without actions', async () => {
    const html = await renderSignedIn(verifiedSeven)

    expect(html.indexOf('Seven')).toBeLessThan(html.indexOf('Eight'))
    expect(buttonFor(html, 'Unpin Seven')).toBe('')
    expect(buttonFor(html, 'Unpin Eight')).not.toBe('')
  })

  test('shows the crossover each player wore last', async () => {
    const kingKnight = { lastSkinId: 351 }
    const verification = { ...verifiedSeven, player: { ...row(7, 'Seven'), ...kingKnight } }
    const pins = [{ ...row(8, 'Eight'), ...kingKnight }]
    const html = await renderSignedIn(verification, { pins })

    expect(html).toContain('/crossovers/king-knight-')
    expect(html).not.toContain('bodvar')
  })

  test('lets a pin move only where it can go', async () => {
    const html = await renderSignedIn(verifiedSeven)

    expect(buttonFor(html, 'Move Eight up')).toContain('disabled=""')
    expect(buttonFor(html, 'Move Eight down')).not.toContain('disabled=""')
    expect(buttonFor(html, 'Move Nine up')).not.toContain('disabled=""')
    expect(buttonFor(html, 'Move Nine down')).toContain('disabled=""')
  })

  test('shows how the season went beside each pin', async () => {
    expect(await renderSignedIn(verifiedSeven)).toContain('+110')
  })

  test('offers a search to pin a player, with and without pins', async () => {
    expect(await renderSignedIn({ status: 'unverified' }, { pins: [] })).toContain('Pin a player by name or ID...')
    expect(await renderSignedIn(verifiedSeven)).toContain('Pin a player by name or ID...')
  })

  test('says the list is full instead of offering the search', async () => {
    const pins = Array.from({ length: 20 }, (_, index) => row(index + 100, `Pin ${index}`))
    const html = await renderSignedIn({ status: 'unverified' }, { pins })

    expect(html).toContain('of 20 pinned')
    expect(html).not.toContain('Pin a player by name or ID...')
  })

  test('leaves the linked player out of the limit', async () => {
    const pins = Array.from({ length: 19 }, (_, index) => row(index + 100, `Pin ${index}`))
    const pinOrder = [7, ...pins.map(({ brawlhallaId }) => brawlhallaId)]

    expect(await renderSignedIn(verifiedSeven, { pins, pinOrder })).toContain('Pin a player by name or ID...')
  })

  test('draws no chart while nobody has a line', async () => {
    const html = await renderSignedIn({ status: 'unverified' }, { pins: [] })

    expect(html).not.toContain('<path d="M 0')
    expect(html).toContain('Pinned players')
  })

  test('draws the linked player alone when nothing is pinned', async () => {
    const html = await renderSignedIn(verifiedSeven, { pins: [] })

    expect(html).toContain('stroke="var(--color-strong)"')
    expect(html).not.toContain('stroke="#3987e5"')
  })

  test('tells pins past the sixteenth apart by dots', async () => {
    const pins = Array.from({ length: 17 }, (_, index) => row(index + 100, `Pin ${index}`))

    expect(await renderSignedIn({ status: 'unverified' }, { pins })).toContain('dotted #3987e5')
  })

  test('names a player the site has never stored by id', async () => {
    const pins = [{ ...row(5, 'x'), name: null }]

    expect(await renderSignedIn({ status: 'unverified' }, { pins })).toContain('Player 5')
  })

  test('shows the call that sends a replay while there is no key', async () => {
    const html = await renderSignedIn({ status: 'unverified' })

    expect(html).toContain('/v1/replays')
    expect(html).toContain('Authorization: Bearer')
    expect(html).toContain('file=@match.replay')
  })

  test('gives each pin its own line colour and the account the strong one', async () => {
    const html = await renderSignedIn(verifiedSeven)

    expect(html).toContain('stroke="var(--color-strong)"')
    expect(html).toContain('stroke="#3987e5"')
    expect(html).toContain('stroke="#d95926"')
  })

  test('shows the legends a pin plays', async () => {
    expect(await renderSignedIn({ status: 'unverified' })).toContain('orion, 31 games')
  })

  test('counts what the keys used today against the limit', async () => {
    const html = await renderSignedIn({ status: 'unverified' })

    expect(html).toContain('Replays')
    expect(html).toContain('/ 100 today')
  })

  test('shows the themes', async () => {
    const html = await renderSignedIn({ status: 'unverified' })

    expect(html).toContain('New theme')
    expect(html).toContain('Vesper')
  })
})

describe('your player', () => {
  test('links the verified player to its page', async () => {
    const html = await renderSignedIn(verifiedSeven)

    expect(html).toContain('href="/player/7"')
    expect(html).not.toContain(verifySteamUrl)
  })

  test('offers the steam link through the api when unverified', async () => {
    const html = await renderSignedIn({ status: 'unverified' })

    expect(html).toContain(`href="${verifySteamUrl}"`)
    expect(html).toContain('Link with Steam')
  })

  test('says a check is running while pending, with nothing to click', async () => {
    const html = await renderSignedIn({ status: 'pending' })

    expect(html).toContain('Checking with Steam…')
    expect(html).not.toContain(verifySteamUrl)
  })

  test.each([
    ['stalled', 'Steam didn&#x27;t answer'],
    ['failed', 'No Brawlhalla on that Steam account'],
    ['conflict', 'Already linked to another BrawlTome account'],
  ] as const)('explains a %s check and offers another try', async (status, text) => {
    const html = await renderSignedIn({ status })

    expect(html).toContain(text)
    expect(html).toContain(`href="${verifySteamUrl}"`)
    expect(html).toContain('Try again</a>')
  })

  test('says why the last steam check failed', async () => {
    const html = await renderSignedIn({ status: 'unverified' }, {}, "Steam couldn't confirm your account.")

    expect(html).toContain('role="alert"')
    expect(html).toContain('Steam couldn&#x27;t confirm your account.')
  })
})
