import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { privacySections } from '../src/components/legal/privacy-sections'
import { termsSections } from '../src/components/legal/terms-sections'
import { discordInviteUrl } from '../src/components/social-links'
import { Route as PrivacyRoute } from '../src/routes/privacy'
import { Route as TermsRoute } from '../src/routes/terms'

type HeadHook = () => { meta: Array<{ title: string }> }

function titleOf(head: unknown): string {
  return (head as HeadHook)().meta[0]?.title ?? ''
}

describe('legal pages', () => {
  test('have their own titles', () => {
    expect(titleOf(PrivacyRoute.options.head)).toBe('Privacy | BrawlTome')
    expect(titleOf(TermsRoute.options.head)).toBe('Terms | BrawlTome')
  })

  // the privacy page promises these, so removing one should be a deliberate change
  test('privacy covers every kind of data the site keeps', () => {
    expect(privacySections.map(({ title }) => title)).toEqual([
      'Player statistics',
      'Match replays',
      'Signing in',
      'Verifying your Brawlhalla account',
      'The Windows app',
      'Measuring how the site is used',
      'Cookies and browser storage',
      'Abuse protection',
      'What we never do',
      'Your rights',
    ])
  })

  test('signing in lists what the account keeps', () => {
    const signingIn = privacySections.find(({ title }) => title === 'Signing in')
    const text = renderToStaticMarkup(signingIn?.body)

    expect(text).toContain('the players you pin')
    expect(text).toContain('any themes you make')
    expect(text).toContain('the names of your API keys')
    expect(text).toContain('the name of each PC')
  })

  test('cookies and storage name everything the site leaves in the browser', () => {
    const stored = privacySections.find(({ title }) => title === 'Cookies and browser storage')
    const text = renderToStaticMarkup(stored?.body)

    expect(text).toContain('a login cookie')
    expect(text).toContain('sign in or verify through Steam')
    expect(text).toContain('once you pass a bot check')
    expect(text).toContain('the region you last picked')
    expect(text).toContain('exclude unarmed')
    expect(text).toContain('any themes you make')
    expect(text).toContain('folded the timeline')
    expect(text).toContain('which code example you last picked in the docs')
    expect(text).toContain('how far you scrolled')
    expect(text).toContain('when it last reloaded after an update')
  })

  // only the visitor who made a theme ever sees it, so the terms have no say over their names
  test('the terms set no rules for themes', () => {
    const text = termsSections
      .map(({ body }) => renderToStaticMarkup(body))
      .join(' ')
      .toLowerCase()

    expect(text).not.toContain('theme')
  })

  test('the terms send bulk use to the public api, which has its own terms', () => {
    const usingTheSite = termsSections.find(({ title }) => title === 'Using the site')

    expect(renderToStaticMarkup(usingTheSite?.body)).toContain('href="https://api.brawltome.app/docs#terms"')
  })

  test('the contact link is the community discord', () => {
    expect(discordInviteUrl).toBe('https://discord.gg/ft5CJyjkkS')
  })
})
