import { afterEach, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readArtFormat, readConfig, readSetFormat } from '../src/config'

const token = 'replay-worker-token-for-tests-32-bytes-long'

describe('worker settings', () => {
  test('defaults to the production api and the folders the replay role mounts', () => {
    expect(readConfig({ REPLAY_WORKER_TOKEN: token })).toEqual({
      apiUrl: 'https://api.brawltome.app',
      token,
      bhnativePath: '/opt/bhnative/current/bhnative',
      gameRoot: '/srv/brawlhalla',
      libraryPath: '/srv/brawlhalla/library.json',
      workDir: '/work',
      newestProcesses: 3,
      olderProcesses: 1,
      pollMs: 2000,
      renewEveryMs: 120_000,
      replayTimeoutMs: 300_000,
      restartDelayMs: 10_000,
      animsPath: '/opt/anims/current',
      exportTimeoutMs: 900_000,
      warmTimeoutMs: 3_600_000,
      predrawTimeoutMs: 43_200_000,
      predrawParts: 30,
      isPredrawChecked: false,
      transfersAtOnce: 8,
      cacheBytes: 100_000_000,
      uploadRetryDelaysMs: [2000, 4000, 8000, 16_000],
    })
  })

  test('a short token is refused', () => {
    expect(() => readConfig({ REPLAY_WORKER_TOKEN: 'short' })).toThrow('REPLAY_WORKER_TOKEN')
  })

  test('process counts can be changed', () => {
    expect(
      readConfig({ REPLAY_WORKER_TOKEN: token, REPLAY_NEWEST_PROCESSES: '2', REPLAY_PREVIOUS_PROCESSES: '0' }),
    ).toMatchObject({
      newestProcesses: 2,
      olderProcesses: 0,
    })
  })

  test('the library is in the game root, unless its own setting says otherwise', () => {
    const env = { REPLAY_WORKER_TOKEN: token, REPLAY_GAME_ROOT: '/games' }

    expect(readConfig(env).libraryPath).toBe('/games/library.json')
    expect(readConfig({ ...env, REPLAY_LIBRARY_PATH: '/other/library.json' }).libraryPath).toBe('/other/library.json')
  })

  test('the export bundle can be somewhere else', () => {
    const env = { REPLAY_WORKER_TOKEN: token, REPLAY_ANIMS_PATH: '/srv/anims' }

    expect(readConfig(env).animsPath).toBe('/srv/anims')
  })

  test('the time a warm may take can be changed, to a whole number of milliseconds', () => {
    const env = { REPLAY_WORKER_TOKEN: token, REPLAY_ART_WARM_TIMEOUT_MS: '7200000' }

    expect(readConfig(env).warmTimeoutMs).toBe(7_200_000)
    expect(() => readConfig({ ...env, REPLAY_ART_WARM_TIMEOUT_MS: 'an hour' })).toThrow('REPLAY_ART_WARM_TIMEOUT_MS')
    expect(() => readConfig({ ...env, REPLAY_ART_WARM_TIMEOUT_MS: '0' })).toThrow('REPLAY_ART_WARM_TIMEOUT_MS')
  })

  test('the time a predraw may take can be changed, and it checks its sets only when told to', () => {
    const env = { REPLAY_WORKER_TOKEN: token, REPLAY_ART_PREDRAW_TIMEOUT_MS: '3600000', REPLAY_PREDRAW_CHECK: '1' }

    expect(readConfig(env)).toMatchObject({ predrawTimeoutMs: 3_600_000, isPredrawChecked: true })
    expect(readConfig({ ...env, REPLAY_PREDRAW_CHECK: 'yes' }).isPredrawChecked).toBe(false)

    expect(() => readConfig({ ...env, REPLAY_ART_PREDRAW_TIMEOUT_MS: 'a day' })).toThrow(
      'REPLAY_ART_PREDRAW_TIMEOUT_MS',
    )
  })
})

describe('the art format', () => {
  const folders: string[] = []

  afterEach(() => {
    for (const folder of folders.splice(0)) {
      rmSync(folder, { recursive: true, force: true })
    }
  })

  function bundle(files: Record<string, string>): string {
    const root = mkdtempSync(join(tmpdir(), 'replay-worker-anims-'))

    folders.push(root)

    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(root, path, '..'), { recursive: true })
      writeFileSync(join(root, path), text)
    }

    return root
  }

  test('is the format the export bundle writes', () => {
    const animsPath = bundle({
      'scripts/export.ts': '// render --plan-first',
      'src/format.ts': 'export const FORMAT = 3;\n',
    })

    expect(readArtFormat(animsPath)).toBe(3)
  })

  test('is null, art off, without the export', () => {
    expect(readArtFormat(bundle({ 'src/format.ts': 'export const FORMAT = 3;\n' }))).toBeNull()
    expect(readArtFormat('/no/such/folder')).toBeNull()
  })

  test('is null for a bundle from before render --plan-first', () => {
    const files = { 'scripts/export.ts': '// render', 'src/format.ts': 'export const FORMAT = 3;\n' }

    expect(readArtFormat(bundle(files))).toBeNull()
  })

  test('is null when the bundle does not say its format', () => {
    const files = { 'scripts/export.ts': '// render --plan-first', 'src/format.ts': 'export const OTHER = 1;\n' }

    expect(readArtFormat(bundle(files))).toBeNull()
  })
})

describe('the set format', () => {
  const folders: string[] = []
  const format = 'export const FORMAT = 3;\nexport const SET_FORMAT = 4;\n'

  afterEach(() => {
    for (const folder of folders.splice(0)) {
      rmSync(folder, { recursive: true, force: true })
    }
  })

  function bundle(files: Record<string, string>): string {
    const root = mkdtempSync(join(tmpdir(), 'replay-worker-anims-'))

    folders.push(root)

    for (const [path, text] of Object.entries(files)) {
      mkdirSync(join(root, path, '..'), { recursive: true })
      writeFileSync(join(root, path), text)
    }

    return root
  }

  const beforeEffects = { 'scripts/predraw-draw.ts': '', 'scripts/predraw-merge.ts': '', 'scripts/export-sets.ts': '' }
  const scripts = { ...beforeEffects, 'scripts/predraw-effects.ts': '' }

  test('is the format of the sets a bundle draws and draws matches from', () => {
    expect(readSetFormat(bundle({ ...scripts, 'src/format.ts': format }))).toBe(4)
  })

  test('is null for a bundle from before render --sets, predraw merge or effects, or one that does not say it', () => {
    expect(readSetFormat(bundle({ 'scripts/predraw-draw.ts': '', 'src/format.ts': format }))).toBeNull()

    const beforeMerge = { 'scripts/predraw-draw.ts': '', 'scripts/export-sets.ts': '', 'src/format.ts': format }

    expect(readSetFormat(bundle(beforeMerge))).toBeNull()
    expect(readSetFormat(bundle({ ...beforeEffects, 'src/format.ts': format }))).toBeNull()

    const unsaid = { ...scripts, 'src/format.ts': 'export const FORMAT = 3;\n' }

    expect(readSetFormat(bundle(unsaid))).toBeNull()
    expect(readSetFormat('/no/such/folder')).toBeNull()
  })
})
