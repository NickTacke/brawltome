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
      'Signing in',
      'Verifying your Brawlhalla account',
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
