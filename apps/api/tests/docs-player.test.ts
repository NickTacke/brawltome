import { describe, expect, test } from 'bun:test'
import { DEFAULT_OVERLAYS } from '@brawltome/replay-viewer'
import { viewerCode } from '../src/docs/player/code'
import { exampleReplayPath } from '../src/docs/player/element'
import type { ReadArt } from '../src/docs/player/example-replay'
import { createExampleReplayLoader, readExampleReplay } from '../src/docs/player/example-replay'
import { defaultSettings, moments, overlayChoices } from '../src/docs/player/settings'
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
          { name: 'Alpha', brawlhallaId: 1 },
          { name: 'Bravo', brawlhallaId: 2 },
        ],
      },
    })
  })

  test('plays the match with the art it has now, also once that has moved', async () => {
    const asked: string[] = []
    let attempt = 'first'

    const load = createExampleReplayLoader(async (digest) => {
      asked.push(digest)

      return { manifestUrl: `https://art.test/${attempt}/manifest.json`, baseUrl: 'https://art.test' }
    })

    const artOf = (packed: Uint8Array<ArrayBuffer>) => JSON.parse(new TextDecoder().decode(Bun.gunzipSync(packed))).art
    const first = await load()

    expect(artOf(first)).toEqual({ manifestUrl: 'https://art.test/first/manifest.json', baseUrl: 'https://art.test' })
    expect(await load()).toBe(first)

    attempt = 'second'

    expect(artOf(await load()).manifestUrl).toBe('https://art.test/second/manifest.json')
    expect(asked[0]).toMatch(/^sha256:[0-9a-f]{64}$/)
  })

  test('keeps the art it knew while the match has none to name, and packs once for readers who come together', async () => {
    const baseUrl = 'https://art.test'
    let art: Awaited<ReturnType<ReadArt>> = { manifestUrl: `${baseUrl}/first/manifest.json`, baseUrl }
    const load = createExampleReplayLoader(async () => art)
    const [first, second] = await Promise.all([load(), load()])

    expect(second).toBe(first)

    art = { manifestUrl: null, baseUrl }

    expect(await load()).toBe(first)

    art = 'not-done'

    expect(await load()).toBe(first)
  })

  test('still plays the match when its art cannot be looked up', async () => {
    const failing = createPublicApiApp({
      readArt: async () => {
        throw new Error('the database is away')
      },
    })

    expect((await failing.fetch(new Request(`http://api.test${exampleReplayPath}`))).status).toBe(200)
  })

  test('has a button for the screen shake and the sidekicks only while its match has them', async () => {
    const { timeline } = await readExampleReplay()

    expect(overlayChoices.includes('shake')).toBe(Boolean(timeline.shakes?.length))
    expect(overlayChoices.includes('sidekicks')).toBe(Boolean(timeline.sidekicks?.length))
  })

  test('only loads its script and styles on the pages that play a match', async () => {
    const html = await (await fetchPath('/docs/guides/replays')).text()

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
  const readmeFile = Bun.file(new URL('../../../packages/replay-viewer/README.md', import.meta.url))

  // the options as a reader sees them: each line of code with its note
  const shownOptions = async () => {
    const html = await viewerPage()
    const list = html.slice(html.indexOf('<div class="options">'), html.indexOf('</main>'))
    const rows = [...list.matchAll(/<li><code>(.*?)<\/code><span>(.*?)<\/span><\/li>/g)]

    return rows.map(([, code, note]) => ({ code: code.replaceAll(/<[^>]+>/g, ''), note }))
  }

  test('shows an option for every prop, call and colour in the README', async () => {
    const { sections } = readReadme(await readmeFile.text())
    const codes = (await shownOptions()).map((option) => option.code)
    const rowsOf = (text: string) => [...text.matchAll(/^\| (`[^|]+`) \|(?: ([^|]*) \|)?/gm)]
    const namesIn = (cell: string) => [...cell.matchAll(/`([\w-]+)[^`]*`/g)].map(([, name]) => name)
    const propGroups = sectionNamed(sections, 'Props').subsections

    const props = propGroups.flatMap(({ text }) => rowsOf(text)).map(([, cell]) => namesIn(cell))
    const calls = rowsOf(sectionNamed(sections, 'Handle').text).flatMap(([, cell]) => namesIn(cell))

    const colours = rowsOf(sectionNamed(sections, 'Styling').text).flatMap(([, names, values]) => {
      const defaults = [...values.matchAll(/`([^`]+)`/g)]

      return namesIn(names).map((name, index) => `${name}: ${defaults[index][1]};`)
    })

    expect([props.length, calls.length, colours.length].map((count) => count > 5)).toEqual([true, true, true])

    // a prop with a default and a change event is one option, under its default
    const isShown = (name: string) => codes.some((code) => code === name || code.startsWith(`${name}=`))

    expect(props.filter((names) => !names.some(isShown))).toEqual([])
    expect(calls.filter((name) => !codes.some((code) => code.startsWith(`viewer.current?.${name}(`)))).toEqual([])
    expect(colours.filter((colour) => !codes.includes(colour))).toEqual([])
  })

  test('shows an option as code beside its note, and a colour with a swatch', async () => {
    const options = await shownOptions()

    expect(options).toContainEqual({ code: 'defaultPlaying', note: 'play right away' })

    expect(options).toContainEqual({
      code: '--btv-background: #0f1012;',
      note: '<i class="swatch" style="background: #0f1012"></i>behind the stage and the bar',
    })
  })

  test('has a target for every link within it', async () => {
    const main = /<main[\s\S]*<\/main>/.exec(await viewerPage())?.[0] ?? ''
    const targets = [...main.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id)

    expect(targets).toContain('mark-moments')

    for (const id of targets) {
      expect(main).toContain(`id="${id}"`)
    }
  })

  test('lists its tasks and options in the search, not in the sidebar', async () => {
    const html = await viewerPage()
    const sidebar = html.slice(html.indexOf('<nav id="navigation"'), html.indexOf('</nav>'))
    const search = html.slice(html.indexOf('<dialog class="search"'), html.indexOf('</dialog>'))

    expect(sidebar).toContain('/docs/replay-viewer#every-option')
    expect(sidebar).not.toContain('/docs/replay-viewer#use-the-keyboard')
    expect(search).toContain('/docs/replay-viewer#use-the-keyboard')
    expect(search).toMatch(/replay-viewer#playback">.*?defaultStep defaultPlaying defaultSpeed loop onSeek/)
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
