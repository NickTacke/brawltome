import { describe, expect, test } from 'bun:test'
import { accountLinks, desktopLinkSignIn } from '../src/server/account-links'

describe('accountLinks', () => {
  test('points at the api’s routes, sign-in with the page to come back to', () => {
    expect(accountLinks('https://api.brawltome.app', 'account')).toEqual({
      signIn: 'https://api.brawltome.app/auth/discord/login?from=account',
      verifySteam: 'https://api.brawltome.app/auth/steam/link',
    })
  })

  test('signs in to the approve page with its code', () => {
    expect(desktopLinkSignIn('https://api.brawltome.app', 'ABCD-2345')).toBe(
      'https://api.brawltome.app/auth/discord/login?from=desktop-link&code=ABCD-2345',
    )
  })

  test('accepts a trailing slash', () => {
    expect(accountLinks('http://localhost:3000/', 'matches').signIn).toBe(
      'http://localhost:3000/auth/discord/login?from=matches',
    )
  })

  test.each([
    ['unset', undefined],
    ['empty', ''],
    ['not a url', 'api.brawltome.app'],
    ['another scheme', 'javascript:alert(1)'],
    ['credentials', 'https://user:pass@api.brawltome.app'],
    ['a path', 'https://api.brawltome.app/v1'],
  ])('refuses a PUBLIC_API_URL that is %s', (_, value) => {
    expect(() => accountLinks(value, 'account')).toThrow('account links: PUBLIC_API_URL')
  })
})
