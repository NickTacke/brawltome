import { describe, expect, test } from 'bun:test'
import { DEFAULT_OVERLAYS } from '@brawltome/replay-viewer'
import { viewerCode } from '../src/docs/player/code'
import { exampleReplayPath } from '../src/docs/player/element'
import { defaultSettings, moments } from '../src/docs/player/settings'
import { labelledCode, readReadme, sectionNamed } from '../src/docs/readme-sections'
import { createPublicApiApp } from './fixtures/public-api-app'

const app = createPublicApiApp()
const fetchPath = async (path: string) => app.fetch(new Request(`http://api.test${path}`))
const viewerPage = async () => (await fetchPath('/docs/replay-viewer')).text()

describe('the docs player', () => {
  test('is on the page before any script runs', async () => {
    const html = await viewerPage()

    expect(html).toMatch(/<div id="player">.*<div class="player">/)
    expect(html).toContain('Play the match</span></button>')
    expect(html).toContain('<img src="/docs/stills/viewer.webp"')
  })

  test('serves its script under a name that follows its content', async () => {
    const path = /<script type="module" src="(\/docs\/player\/[a-z0-9]+\.js)">/.exec(await viewerPage())?.[1] ?? ''
    const script = await fetchPath(path)

    expect(script.status).toBe(200)
    expect(script.headers.get('content-type')).toContain('text/javascript')
    expect(script.headers.get('cache-control')).toContain('immutable')
    expect((await fetchPath('/docs/player/other.js')).status).toBe(404)
  })

  test('plays a ready match under stand-in names', async () => {
    const response = await fetchPath(exampleReplayPath)
    const text = new TextDecoder().decode(Bun.gunzipSync(await response.arrayBuffer()))

    expect(response.headers.get('content-encoding')).toBe('gzip')

    expect(JSON.parse(text)).toMatchObject({
      state: 'ready',
      id: 'example',
      match: {
        players: [
          { name: 'Player A', brawlhallaId: 1 },
          { name: 'Player B', brawlhallaId: 2 },
        ],
      },
    })
  })

  test('only loads its script and styles on its own page', async () => {
    const html = await (await fetchPath('/docs/replay-core')).text()

    expect(html).not.toContain('/docs/player/')
    expect(html).not.toContain('.player-poster')
  })
})

describe('the code beside the player', () => {
  test('is one line while everything is at its default', () => {
    expect(viewerCode(defaultSettings)).toBe('<ReplayViewer src={src} />')
  })

  test('names what differs from the defaults, also an overlay turned off', () => {
    const overlays = { ...DEFAULT_OVERLAYS, hud: false, hitboxes: true }

    expect(viewerCode({ ...defaultSettings, overlays, camera: 'stage', speed: 0.5 })).toBe(`<ReplayViewer
  src={src}
  defaultOverlays={{ hud: false, hitboxes: true }}
  defaultCamera="stage"
  defaultSpeed={0.5}
/>`)
  })

  test('puts more than two overlays on lines of their own', () => {
    const overlays = { ...DEFAULT_OVERLAYS, trail: true, path: true, stun: true }

    expect(viewerCode({ ...defaultSettings, overlays })).toContain(`  defaultOverlays={{
    trail: true, path: true,
    stun: true,
  }}`)
  })

  test('shows the call that plays a moment', () => {
    const code = viewerCode({ ...defaultSettings, moment: moments[0] })

    expect(code).toContain('  ref={viewer}\n')
    expect(code).toContain('viewer.current?.playTo(1912, {\n  from: 1800, slowMs: 400,\n})')
  })
})

describe('the viewer page', () => {
  test('puts every section of the README on the page', async () => {
    const html = await viewerPage()
    const readme = await Bun.file(new URL('../../../packages/replay-viewer/README.md', import.meta.url)).text()
    const { sections } = readReadme(readme)
    const folded = sections.filter((section) => !['Install', 'Example', 'Props', 'License'].includes(section.heading))

    for (const { heading } of [...folded, ...sectionNamed(sections, 'Props').subsections]) {
      expect(html).toContain(`<span class="fold-title">${heading}</span>`)
    }
  })

  test('has a target for every link within it', async () => {
    const main = /<main[\s\S]*<\/main>/.exec(await viewerPage())?.[0] ?? ''
    const targets = [...main.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id)

    expect(targets).toContain('overlays')

    for (const id of targets) {
      expect(main).toContain(`id="${id}"`)
    }
  })

  test('lists its folds in the search, not in the sidebar', async () => {
    const html = await viewerPage()
    const sidebar = html.slice(html.indexOf('<nav id="navigation"'), html.indexOf('</nav>'))
    const search = html.slice(html.indexOf('<dialog class="search"'), html.indexOf('</dialog>'))

    expect(sidebar).toContain('/docs/replay-viewer#props')
    expect(sidebar).not.toContain('/docs/replay-viewer#keyboard')
    expect(search).toContain('/docs/replay-viewer#keyboard')
  })

  test('shows a prop with its whole type, its default and what goes with it', async () => {
    const html = await viewerPage()
    const entry = html.slice(html.indexOf('<code>overlays</code>', html.indexOf('id="view"')))

    expect(entry).toContain('<div class="entry-type">Partial&lt;Overlays&gt;</div>')
    expect(entry).toContain('Goes with <code>defaultOverlays</code> and <code>onOverlaysChange</code>')
    expect(html).toContain('<i class="swatch" style="background: #0f1012"></i><code>#0f1012</code>')
  })
})

describe('a README cut into sections', () => {
  const readme = '# Name\n\nLead.\n\n## One\n\n```sh\n## not a heading\n```\n\n### Part\n\nText.\n\n## Two\n'

  test('leaves headings inside code alone and nests the smaller ones', () => {
    const { opening, sections } = readReadme(readme)

    expect(opening).toBe('# Name\n\nLead.')
    expect(sections.map((section) => section.heading)).toEqual(['One', 'Two'])
    expect(sections[0].subsections).toEqual([{ heading: 'Part', text: 'Text.', subsections: [] }])
  })

  test('labels code, and says when a section or its code is missing', () => {
    const { sections } = readReadme(readme)

    expect(labelledCode(sections[0], ['Terminal'])).toEqual(['```sh Terminal\n## not a heading\n```'])
    expect(() => labelledCode(sections[1], ['Terminal'])).toThrow('"Two" has 0 code blocks')
    expect(() => sectionNamed(sections, 'Three')).toThrow('no section "Three"')
  })
})
