import { describe, expect, test } from 'bun:test'
import { serveSitemap, sitemapXml } from '../src/server/sitemap'

describe('sitemap', () => {
  test('lists the home page with the full address', () => {
    expect(sitemapXml()).toContain('<url><loc>https://brawltome.app/</loc></url>')
  })

  test.each(['/stats', '/matches', '/learn', '/app'])('lists %s', (path) => {
    expect(sitemapXml()).toContain(`<loc>https://brawltome.app${path}</loc>`)
  })

  test('leaves out pages that are only placeholders or need a sign-in', () => {
    const xml = sitemapXml()

    for (const path of ['/tournaments', '/account']) {
      expect(xml).not.toContain(`https://brawltome.app${path}<`)
    }
  })

  test('answers as xml', async () => {
    const response = serveSitemap()

    expect(response.headers.get('content-type')).toBe('application/xml; charset=utf-8')
    expect(await response.text()).toStartWith('<?xml version="1.0" encoding="UTF-8"?>')
  })
})
