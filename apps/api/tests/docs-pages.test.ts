import { describe, expect, test } from 'bun:test'
import { listAreas } from '../src/docs/areas'
import { renderIcon } from '../src/docs/icons'
import type { OpenApiDocument } from '../src/docs/openapi'
import { listEndpoints } from '../src/docs/openapi'
import { readPackageReadmes } from '../src/docs/package-readmes'
import { fixedPageSlugs, pathOf } from '../src/docs/paths'
import { clientCalls } from '../src/docs/reference'
import { stillAt, stills } from '../src/docs/stills'
import { createPublicApiApp } from './fixtures/public-api-app'

const app = createPublicApiApp()

async function fetchPage(path: string): Promise<{ status: number; type: string | null; html: string }> {
  const response = await app.fetch(new Request(`http://api.test${path}`))

  return { status: response.status, type: response.headers.get('content-type'), html: await response.text() }
}

async function fetchDocument(): Promise<OpenApiDocument> {
  const response = await app.fetch(new Request('http://api.test/docs/openapi.json'))

  return (await response.json()) as OpenApiDocument
}

const areaPath = '/docs/reference/replay-api'

async function listPagePaths(): Promise<string[]> {
  const areas = listAreas(await fetchDocument())

  return [...fixedPageSlugs, ...areas.map((area) => area.slug)].map(pathOf)
}

describe('docs pages', () => {
  test('serves every page as HTML', async () => {
    const paths = await listPagePaths()

    expect(paths).toContain(areaPath)

    for (const path of paths) {
      const page = await fetchPage(path)

      expect(page.status).toBe(200)
      expect(page.type).toContain('text/html')
    }
  })

  test('loads nothing from another host', async () => {
    for (const path of await listPagePaths()) {
      const { html } = await fetchPage(path)

      expect(html).not.toMatch(/<script[^>]+src="https?:/)
      expect(html).not.toMatch(/<link[^>]+href="https?:/)
      expect(html).not.toMatch(/<img[^>]+src="https?:/)
    }
  })

  test('serves every picture a page shows, and has a page or README for every still', async () => {
    const shown = new Set<string>()

    for (const path of await listPagePaths()) {
      const { html } = await fetchPage(path)

      for (const [, picture] of html.matchAll(
        /<img src="(\/docs\/stills\/[^"]+)" alt="[^"]+" width="\d+" height="\d+"/g,
      )) {
        shown.add(picture)
      }
    }

    for (const picture of shown) {
      const response = await app.fetch(new Request(`http://api.test${picture}`))

      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toBe('image/webp')
    }

    // npm shows the READMEs' pictures too, from here
    const readmes = Object.values(await readPackageReadmes()).join('')
    const isUsed = (path: string) => shown.has(path) || readmes.includes(`https://api.brawltome.app${path})`)

    expect(stills.map((still) => still.path).filter((path) => !isUsed(path))).toEqual([])
  })

  test('refuses a picture there is no still for', () => {
    expect(() => stillAt('https://api.brawltome.app/docs/stills/missing.webp')).toThrow('no still for the picture')
    expect(() => stillAt('https://example.com/viewer.webp')).toThrow('no still for the picture')
  })

  test('starts with the overview and links to every page', async () => {
    const { html } = await fetchPage('/docs')

    expect(html).toContain('Authentication')

    for (const path of await listPagePaths()) {
      expect(html).toContain(`href="${path}"`)
    }
  })

  test('says where to get a key, and the guide links there', async () => {
    const overview = await fetchPage('/docs')
    const guide = await fetchPage('/docs/guides/replays')

    expect(overview.html).toContain('<a href="https://brawltome.app/account">account page</a>')
    expect(guide.html).toContain('<a href="/docs#authentication">key</a>')
  })

  test('lists every area with its endpoints on the overview', async () => {
    const { html } = await fetchPage('/docs')

    for (const endpoint of listEndpoints(await fetchDocument())) {
      expect(html).toContain(`href="${areaPath}#${endpoint.id}"`)
      expect(html).toContain(endpoint.path)
    }
  })

  test('sends /docs/reference to the only area', async () => {
    const response = await app.fetch(new Request('http://api.test/docs/reference'))

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(areaPath)
  })

  test('shows one request and its answer next to the overview', async () => {
    const { html } = await fetchPage('/docs')

    expect(html).toContain('class="opening-request"')
    expect(html).toContain('class="code-tabs"')
    expect(html).toContain('uploadReplay')
  })

  test('lays the guide out as numbered steps and lists the states of a replay', async () => {
    const { html } = await fetchPage('/docs/guides/replays')

    expect(html).toContain('class="steps"')
    expect(html).toContain('Put the viewer on the page')

    for (const state of ['parsing', 'drawing', 'ready', 'failed']) {
      expect(html).toContain(`<td><code>${state}</code></td>`)
    }
  })

  test('shows the package READMEs, with their npm links pointing here', async () => {
    const { html } = await fetchPage('/docs/replay-viewer')

    expect(html).toContain('ReplayViewer')
    expect(html).toContain('href="/docs/api-client"')
    expect(html).not.toContain('## License')
  })

  test('lists every public endpoint and its error codes in the reference', async () => {
    const { html } = await fetchPage(areaPath)

    for (const path of Object.keys((await fetchDocument()).paths)) {
      expect(html).toContain(path)
    }

    for (const code of ['NOT_A_REPLAY', 'DAILY_LIMIT', 'NOT_FOUND', 'NO_TIMELINE']) {
      expect(html).toContain(code)
    }

    expect(html).toContain('Publication and retention')
  })

  test('shows a JSON body, and sends its example in the curl request', async () => {
    const { html } = await fetchPage(areaPath)
    const section = html.slice(html.indexOf('id="hide-or-show-a-replay"'), html.indexOf('id="get-the-parsed-replay"'))
    const text = section.replaceAll(/<[^>]+>/g, '')

    expect(text).toContain('JSON body')
    expect(text).toContain('curl -X PATCH https://api.brawltome.app/v1/replay-api/parses/$ID')
    expect(text).toMatch(/Content-Type: application\/json/)
    expect(text).toMatch(/-d (?:'|&#39;)\{(?:"|&quot;)visibility(?:"|&quot;):(?:"|&quot;)private/)
  })

  test('shows error messages as text, with the data they carry', async () => {
    const { html } = await fetchPage(areaPath)

    expect(html).toContain('Authorization: Bearer &lt;key&gt;')
    expect(html).toContain('Has <code>retryAfterSeconds</code>')
  })

  test('names each kind of event instead of numbering them', async () => {
    const { html } = await fetchPage(areaPath)

    expect(html.replaceAll(/<[^>]+>/g, '')).toContain('type: &quot;dash&quot; | &quot;respawn&quot;')
    expect(html).not.toContain('variant 1')
  })

  test('colours methods and status codes by what they are', async () => {
    const { html } = await fetchPage(areaPath)

    expect(html).toContain('<span class="method method-post">POST</span>')
    expect(html).toContain('<span class="status status-4xx">404</span>')
    expect(html).toContain('<span class="status status-2xx">200</span>')
  })

  test('lists sections in the sidebar only for the page you are on', async () => {
    const overview = await fetchPage('/docs')
    const area = await fetchPage(areaPath)
    const sidebarOf = (html: string) => html.slice(html.indexOf('<nav id="navigation"'), html.indexOf('</nav>'))

    expect(sidebarOf(overview.html)).not.toContain(`${areaPath}#`)
    expect(sidebarOf(area.html)).toContain(`${areaPath}#upload-a-replay`)
  })

  test('gives every page an icon in the sidebar, and puts the packages last', async () => {
    const { html } = await fetchPage(areaPath)
    const sidebar = html.slice(html.indexOf('<nav id="navigation"'), html.indexOf('</nav>'))
    const links = [...sidebar.matchAll(/<a href="(\/docs[^"#]*)"[^>]*>(<svg class="icon".*?<\/svg>)/g)]
    const icon = Object.fromEntries(links.map(([, path, svg]) => [path, svg]))

    expect(icon).toEqual({
      '/docs': renderIcon('compass'),
      '/docs/guides/replays': renderIcon('book'),
      [areaPath]: renderIcon('filePlay'),
      '/docs/api-client': renderIcon('box'),
      '/docs/replay-viewer': renderIcon('box'),
      '/docs/replay-core': renderIcon('box'),
      '/docs/openapi.json': renderIcon('documentText'),
    })

    const order = ['<h2>API reference</h2>', 'sidebar-end', '<h2>Packages</h2>', 'sidebar-foot']
    const positions = order.map((part) => sidebar.indexOf(part))

    expect(positions).not.toContain(-1)
    expect(positions).toEqual(positions.toSorted((a, b) => a - b))
  })

  test('marks a search entry by its method, its page or a hash', async () => {
    const { html } = await fetchPage(areaPath)
    const search = html.slice(html.indexOf('<dialog class="search"'), html.indexOf('</dialog>'))

    const markOf = (href: string) =>
      search.split(`<a href="${href}"><span class="search-mark">`)[1]?.split('</span>')[0]

    expect(markOf('/docs')).toBe(renderIcon('compass'))
    expect(markOf(areaPath)).toBe(renderIcon('filePlay'))
    expect(markOf('/docs#limits')).toBe(renderIcon('hashtag'))
    expect(markOf(`${areaPath}#upload-a-replay`)).toStartWith('<span class="method method-post">POST')
  })

  test('points the pager arrows the way each link goes', async () => {
    const { html } = await fetchPage('/docs/guides/replays')
    const pager = html.slice(html.indexOf('<nav class="pager"'))
    const previous = pager.slice(pager.indexOf('class="pager-previous"'), pager.indexOf('class="pager-next"'))
    const next = pager.slice(pager.indexOf('class="pager-next"'), pager.indexOf('</nav>'))

    expect(previous).toContain(`<span class="pager-title">${renderIcon('arrowLeft')}<span>`)
    expect(next).toContain(`</span>${renderIcon('arrowRight')}</span>`)
  })

  test('ships the copy, copied and failed icons for the script to swap in', async () => {
    const { html } = await fetchPage('/docs')

    expect(html).toContain(`<template id="icon-copy">${renderIcon('copy')}</template>`)
    expect(html).toContain(`<template id="icon-copied">${renderIcon('check')}</template>`)
    expect(html).toContain(`<template id="icon-failed">${renderIcon('danger')}</template>`)
  })

  test('puts the menu checkbox before the bar and the menu it opens', async () => {
    const { html } = await fetchPage(areaPath)
    const checkbox = html.indexOf('id="menu-toggle"')
    const bar = html.indexOf('<header class="top-bar">')
    const menu = html.indexOf('<nav id="navigation"')

    expect(checkbox).toBeGreaterThan(-1)
    expect(bar).toBeGreaterThan(checkbox)
    expect(menu).toBeGreaterThan(bar)
    expect(html.slice(bar, menu)).toContain('class="search-open"')
  })

  test('opens an area with a list of its endpoints by title and route', async () => {
    const { html } = await fetchPage(areaPath)
    const list = html.slice(html.indexOf('class="area-endpoints"'), html.indexOf('class="area-text"'))

    for (const endpoint of listEndpoints(await fetchDocument())) {
      expect(list).toContain(`href="${areaPath}#${endpoint.id}"`)
      expect(list).toContain(`<span class="endpoint-title">${endpoint.title}</span>`)
      expect(list).toContain(endpoint.path)
    }
  })

  test('has an api-client example for every public operation', async () => {
    const operationIds = listEndpoints(await fetchDocument()).map((endpoint) => endpoint.operation.operationId)

    expect(operationIds.sort()).toEqual(Object.keys(clientCalls).sort())
  })

  test('serves the typeface from here, preloading the latin file', async () => {
    const { html } = await fetchPage('/docs')

    for (const path of ['/docs/fonts/golos-text-latin.woff2', '/docs/fonts/golos-text-latin-ext.woff2']) {
      const font = await app.fetch(new Request(`http://api.test${path}`))

      expect(html).toContain(`url("${path}")`)
      expect(font.status).toBe(200)
      expect(font.headers.get('content-type')).toBe('font/woff2')
    }

    expect(html).toContain(
      '<link rel="preload" href="/docs/fonts/golos-text-latin.woff2" as="font" type="font/woff2" crossorigin>',
    )
  })

  test('serves the same font files the site ships', async () => {
    for (const name of ['golos-text-latin.woff2', 'golos-text-latin-ext.woff2']) {
      const docsFont = Bun.file(new URL(`../src/docs/assets/${name}`, import.meta.url))
      const siteFont = Bun.file(new URL(`../../site/src/fonts/${name}`, import.meta.url))

      expect(Bun.hash(await docsFont.arrayBuffer())).toBe(Bun.hash(await siteFont.arrayBuffer()))
    }
  })

  test('shows the logo, served from here', async () => {
    const { html } = await fetchPage('/docs')
    const logo = await app.fetch(new Request('http://api.test/docs/logo.png'))

    expect(html).toContain('<img src="/docs/logo.png" alt="BrawlTome API"')
    expect(logo.status).toBe(200)
    expect(logo.headers.get('content-type')).toBe('image/png')
  })

  test('answers an unknown page with 404', async () => {
    const page = await fetchPage('/docs/scalar')

    expect(page.status).toBe(404)
  })
})
