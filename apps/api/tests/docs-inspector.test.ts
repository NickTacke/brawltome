import { describe, expect, test } from 'bun:test'
import { calls } from '../src/docs/player/calls'
import { firstAnswersId } from '../src/docs/player/element'
import { formatValue } from '../src/docs/player/format-value'
import { createPublicApiApp } from './fixtures/public-api-app'

const app = createPublicApiApp()
const corePage = async () => (await app.fetch(new Request('http://api.test/docs/replay-core'))).text()

async function firstAnswers(): Promise<Record<string, string>> {
  const script = new RegExp(`<script type="application/json" id="${firstAnswersId}">(.*?)</script>`)

  return JSON.parse(script.exec(await corePage())?.[1] ?? '{}')
}

describe('the replay-core page', () => {
  test('shows a call and its answer before any script runs', async () => {
    const html = await corePage()

    expect(html).toContain('Play the match</span></button>')
    expect(html).toContain('aria-pressed="true">poseAt</button>')
    expect(html.slice(html.indexOf('<div id="inspector">'))).toContain('Scythe')
  })

  test('has something to answer for every call before the match loads', async () => {
    const answers = await firstAnswers()

    expect(Object.keys(answers)).toEqual(calls.map((call) => call.name))
    expect(Object.values(answers).filter((answer) => ['undefined', '[]'].includes(answer))).toEqual([])
  })

  test('shows every call and option in the README', async () => {
    const readme = await Bun.file(new URL('../../../packages/replay-core/README.md', import.meta.url)).text()
    const html = await corePage()
    const list = html.slice(html.indexOf('<div class="options">'), html.indexOf('</main>'))
    const shown = [...list.matchAll(/<li><code>(.*?)<\/code>/g)].map(([, code]) => code.replaceAll(/<[^>]+>/g, ''))
    const cells = [...readme.matchAll(/^\| ((?:`[^`]+`(?:, )?)+) \|/gm)].map(([, cell]) => cell)
    const names = cells.flatMap((cell) => [...cell.matchAll(/`(\w+)/g)].map(([, name]) => name))

    expect(names.length).toBeGreaterThan(15)
    expect(names.filter((name) => !shown.some((code) => new RegExp(`^${name}[(:]`).test(code)))).toEqual([])
  })

  test('has one target for every link within it', async () => {
    const main = /<main[\s\S]*<\/main>/.exec(await corePage())?.[0] ?? ''
    const targets = new Set([...main.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id))

    expect(targets).toContain('draw-the-players')

    for (const id of targets) {
      expect(main.split(`id="${id}"`)).toHaveLength(2)
    }
  })
})

describe('an answer as code', () => {
  test('stays on one line while it fits', () => {
    expect(formatValue({ x: 1.0059, name: 'Teros', at: undefined })).toBe("{ x: 1.01, name: 'Teros', at: undefined }")
    expect(formatValue([])).toBe('[]')
  })

  test('cuts a long list to its first entries, but not a list of numbers', () => {
    expect(formatValue([1, 2, 3, 4, 5, 6])).toBe('[1, 2, 3, 4, 5, 6]')
    expect(formatValue(['a', 'b', 'c', 'd', 'e'])).toBe("['a', 'b', 'c', /* 2 more */]")
  })

  test('puts what is too long on lines of its own', () => {
    const run = [{ x: 149.3, y: -143.32, step: 2097 }]

    expect(formatValue([run, run])).toBe(`[
  [{ x: 149.3, y: -143.32, step: 2097 }],
  [{ x: 149.3, y: -143.32, step: 2097 }],
]`)
  })
})
