import { describe, expect, test } from 'bun:test'
import { answerCode, failures, readyCodeOf, waysThere } from '../src/docs/player/replay-states'
import { createPublicApiApp } from './fixtures/public-api-app'

const app = createPublicApiApp()
const clientPage = async () => (await app.fetch(new Request('http://api.test/docs/api-client'))).text()

const player = { slot: 1, side: 1, name: 'Player A', legendDisplayName: 'Volkov' }

const match = {
  mapName: 'Small Fortress of Wolves',
  queue: 'ranked',
  isRanked: true,
  isCustom: false,
  hasTeams: false,
  durationMs: 156_464,
  players: [player],
}

const data = { match, readyCode: readyCodeOf({ startStep: 375, endStep: 10_154 }) }

describe('the api-client page', () => {
  test('starts at a ready replay, before any script runs', async () => {
    const html = await clientPage()
    const states = html.slice(html.indexOf('<div id="replay-states">'))

    expect(states).toContain('Play the match</span></button>')
    expect(states).toContain('aria-pressed="true">ready</button>')
    expect(states).toContain('/* 9779 steps */')
  })

  test('says where to get a key', async () => {
    expect(await clientPage()).toContain('<a href="https://brawltome.app/account">account page</a>')
  })

  // the call list as a reader sees it, a line of code each
  const shownLines = async () => {
    const html = await clientPage()
    const list = html.slice(html.indexOf('<div class="options">'), html.indexOf('</main>'))

    return [...list.matchAll(/<li><code>(.*?)<\/code>/g)].map(([, code]) => code.replaceAll(/<[^>]+>/g, ''))
  }

  test('shows every call and error code in the README', async () => {
    const readme = await Bun.file(new URL('../../../packages/api-client/README.md', import.meta.url)).text()
    const shown = await shownLines()
    const calls = [...readme.matchAll(/^\| `(\w+)\(/gm)].map(([, name]) => name)
    const codeCells = [...readme.matchAll(/^\| ((?:`[A-Z_]+`(?:, )?)+) \|/gm)].map(([, cell]) => cell)
    const codes = codeCells.flatMap((cell) => [...cell.matchAll(/[A-Z_]+/g)].map(([code]) => code))

    expect([calls.length, codes.length].map((count) => count > 8)).toEqual([true, true])
    expect(calls.filter((name) => !shown.some((code) => code.startsWith(`${name}(`)))).toEqual([])
    expect(codes.filter((code) => !shown.some((line) => line.includes(code)))).toEqual([])
  })

  test('shows every state and reason in the README', async () => {
    const readme = await Bun.file(new URL('../../../packages/api-client/README.md', import.meta.url)).text()
    const tables = readme.slice(readme.indexOf('| `state` |'), readme.indexOf('Within one process'))
    const documented = [...tables.matchAll(/^\| `([a-z-]+)` \|/gm)].map(([, name]) => name)
    const names = [...waysThere, ...failures].map(({ name }) => name)

    // the two tables name their first column, and "failed" stands for all reasons
    expect(documented.filter((name) => !['state', 'reason', 'failed'].includes(name)).toSorted()).toEqual(
      names.toSorted(),
    )

    const shown = await shownLines()

    expect(failures.filter(({ name }) => !shown.some((line) => line.includes(name)))).toEqual([])
    expect(await clientPage()).toContain('id="why-a-replay-failed"')
  })

  test('shows every wait option', async () => {
    const shown = await shownLines()

    for (const option of ['intervalMs', 'timeoutMs', 'signal']) {
      expect(shown.some((line) => line.startsWith(`${option}:`))).toBe(true)
    }
  })

  test('prints a console block beside the task it belongs to', async () => {
    expect(await clientPage()).toMatch(
      /<div class="task-result"><div class="code-block"><div class="code-head"><span class="code-label">Console/,
    )
  })
})

describe('what getReplay answers', () => {
  test('has the match as soon as the file is read', () => {
    expect(answerCode('parsing', data)).not.toContain('match')
    expect(answerCode('drawing', data)).toContain("mapName: 'Small Fortress of Wolves'")
  })

  test('says why it failed, with a match that fits the reason', () => {
    expect(answerCode('expired', data)).toContain("reason: 'expired',\n  match: null")
    expect(answerCode('art-failed', data)).toContain('isRanked: true')
    expect(answerCode('no-art', data)).toContain('isRanked: false')
    expect(answerCode('no-timeline', data)).toContain('isCustom: true')
  })
})
