import { afterEach, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { PlayAnswer } from '../src/process-pool'
import { ProcessPool } from '../src/process-pool'

const fake = ['bun', join(import.meta.dir, 'fake-bhnative.ts')]
const pools: ProcessPool[] = []
const folders: string[] = []

afterEach(async () => {
  delete process.env.FAKE_READY_DELAY_MS
  delete process.env.FAKE_KNOWS_NO_LIBRARY

  for (const pool of pools.splice(0)) {
    pool.close()
  }

  for (const folder of folders.splice(0)) {
    rmSync(folder, { recursive: true, force: true })
  }
})

// a game root with one folder per patch, and a work folder holding replays whose text tells the fake what to do
function setup(patches: string[]) {
  const root = mkdtempSync(join(tmpdir(), 'replay-worker-'))

  folders.push(root)
  for (const patch of patches) {
    mkdirSync(join(root, 'games', patch), { recursive: true })
  }

  mkdirSync(join(root, 'work'))

  const replay = (name: string, content: string) => {
    const path = join(root, 'work', name)

    writeFileSync(path, content)

    return path
  }

  return { gameRoot: join(root, 'games'), replay }
}

// the fake bh-native processes running for a game root, starting ones included
function gameProcesses(gameRoot: string): number {
  const found = Bun.spawnSync(['pgrep', '-f', gameRoot]).stdout.toString()

  return found.split('\n').filter(Boolean).length
}

// the worker waits for this before it claims again
async function untilReady(pool: ProcessPool): Promise<void> {
  for (let waited = 0; !pool.isReady() && waited < 5000; waited += 20) {
    await Bun.sleep(20)
  }
}

async function untilRunning(pool: ProcessPool, count: number): Promise<void> {
  for (let waited = 0; pool.runningCount() < count && waited < 5000; waited += 20) {
    await Bun.sleep(20)
  }
}

// bh-native's library with these patches, each in its folder of the game root
function addLibrary(gameRoot: string, patches: string[]): void {
  const games = patches.map((patch) => ({ patch, folder: realpathSync(join(gameRoot, patch)) }))

  writeFileSync(join(gameRoot, 'library.json'), JSON.stringify({ format: 1, games }))
}

// as the worker does: the newest patch first
async function play(pool: ProcessPool, replayPath: string): Promise<PlayAnswer> {
  const answer = await pool.playOnNewest(replayPath)

  return answer.kind === 'older-patch' ? pool.playOnOlder(replayPath, answer.replayVersion) : answer
}

function patchOf(answer: PlayAnswer): unknown {
  return JSON.parse(answer.kind === 'line' ? answer.raw : '{}').patch
}

async function startPool(gameRoot: string, newestProcesses = 1, olderProcesses = 1) {
  const pool = await ProcessPool.start({
    command: fake,
    gameRoot,
    newestProcesses,
    libraryPath: join(gameRoot, 'library.json'),
    olderProcesses,
    build: 'dev-test',
    replayTimeoutMs: 1000,
    restartDelayMs: 100,
  })

  pools.push(pool)

  return pool
}

describe('the bh-native process pool', () => {
  test('waits for the ready line before it starts', async () => {
    const { gameRoot } = setup(['11.00'])
    const started = Date.now()

    process.env.FAKE_READY_DELAY_MS = '300'
    await startPool(gameRoot)
    delete process.env.FAKE_READY_DELAY_MS

    expect(Date.now() - started).toBeGreaterThanOrEqual(300)
  })

  test('answers each replay with its own line, in order', async () => {
    const { gameRoot, replay } = setup(['11.00'])
    const pool = await startPool(gameRoot)

    const [first, second] = await Promise.all([
      play(pool, replay('a.replay', 'slow')),
      play(pool, replay('b.replay', 'ok')),
    ])

    expect(first).toMatchObject({ kind: 'line' })
    expect(JSON.parse(first.kind === 'line' ? first.raw : '{}').replay).toBe('a.replay')
    expect(JSON.parse(second.kind === 'line' ? second.raw : '{}').replay).toBe('b.replay')
  })

  test('a replay of an older patch goes to that patch’s process', async () => {
    const { gameRoot, replay } = setup(['11.00', '10.09'])
    const pool = await startPool(gameRoot)

    const answer = await play(pool, replay('old.replay', 'old'))

    expect(answer.kind).toBe('line')
    expect(JSON.parse(answer.kind === 'line' ? answer.raw : '{}').patch).toBe('10.09')
  })

  test('a replay of a patch no process runs answers patch-not-supported', async () => {
    const { gameRoot, replay } = setup(['11.00'])
    const pool = await startPool(gameRoot)

    const answer = await play(pool, replay('old.replay', 'old'))

    expect(answer).toMatchObject({ kind: 'failure', code: 'patch-not-supported' })
  })

  test('with a library, a replay of any of its patches goes to the one process for older patches', async () => {
    const { gameRoot, replay } = setup(['11.00', '10.09', '8.15'])

    addLibrary(gameRoot, ['11.00', '10.09', '8.15'])

    const pool = await startPool(gameRoot)

    expect(patchOf(await play(pool, replay('old.replay', 'old')))).toBe('10.09')
    expect(patchOf(await play(pool, replay('ancient.replay', 'ancient')))).toBe('8.15')
    expect(patchOf(await play(pool, replay('new.replay', 'ok')))).toBe('11.00')
    expect(pool.runningCount()).toBe(2)
  })

  test('a replay of a patch the library lacks answers patch-not-supported', async () => {
    const { gameRoot, replay } = setup(['11.00', '10.09'])

    addLibrary(gameRoot, ['11.00', '10.09'])

    const pool = await startPool(gameRoot)

    expect(await play(pool, replay('ancient.replay', 'ancient'))).toEqual({
      kind: 'failure',
      code: 'patch-not-supported',
      message: 'no game plays replay version 244',
    })
  })

  test('the library’s patches are reported apart from those with their own process, whatever it played last', async () => {
    const { gameRoot, replay } = setup(['11.00', '10.09', '8.15'])
    const libraryPatches = ['11.00', '10.09', '8.15']

    addLibrary(gameRoot, libraryPatches)

    const pool = await startPool(gameRoot)

    await play(pool, replay('old.replay', 'old'))

    expect(pool.report()).toEqual({ build: 'dev-test', patches: ['11.00'], libraryPatches })
  })

  test('without processes for older patches the library is left alone', async () => {
    const { gameRoot } = setup(['11.00', '10.09'])

    addLibrary(gameRoot, ['11.00', '10.09'])

    const pool = await startPool(gameRoot, 1, 0)

    expect(pool.report()).toEqual({ build: 'dev-test', patches: ['11.00'], libraryPatches: [] })
  })

  test('a stuck replay of an older patch fails alone: the library starts again', async () => {
    const { gameRoot, replay } = setup(['11.00', '10.09'])

    addLibrary(gameRoot, ['11.00', '10.09'])

    const pool = await startPool(gameRoot)
    const stuck = play(pool, replay('stuck.replay', 'hang-old'))

    expect(await stuck).toMatchObject({ kind: 'failure', code: 'worker-error' })
    await untilRunning(pool, 2)
    expect(patchOf(await play(pool, replay('old.replay', 'old')))).toBe('10.09')
  })

  test('keeps one of the library’s games loaded, so it takes the memory of one process', async () => {
    const { gameRoot } = setup(['11.00', '10.09'])

    addLibrary(gameRoot, ['11.00', '10.09'])
    await startPool(gameRoot)

    const commands = Bun.spawnSync(['pgrep', '-af', join(gameRoot, 'library.json')]).stdout.toString()

    expect(commands).toContain('--games-kept 1')
  })

  test('a limit stops the library too, and its replay waits for the limit to lift', async () => {
    const { gameRoot, replay } = setup(['11.00', '10.09'])

    addLibrary(gameRoot, ['11.00', '10.09'])

    const pool = await startPool(gameRoot)

    await pool.limitTo(1)

    const answer = play(pool, replay('old.replay', 'old'))

    expect(pool.runningCount()).toBe(1)
    pool.unlimit()
    expect(patchOf(await answer)).toBe('10.09')
  })

  test('a game that did not start is the worker’s fault, so the api tries the replay again', async () => {
    const { gameRoot, replay } = setup(['11.00', '10.09'])

    addLibrary(gameRoot, ['11.00', '10.09'])

    const pool = await startPool(gameRoot)

    expect(await play(pool, replay('old.replay', 'old-not-ready'))).toMatchObject({
      kind: 'failure',
      code: 'worker-error',
      message: expect.stringContaining('add it again'),
    })
  })

  describe('a library that can’t be used leaves the newest and the previous patch playing', () => {
    async function expectWithoutLibrary(gameRoot: string, replay: (name: string, content: string) => string) {
      const pool = await startPool(gameRoot)

      expect(pool.report()).toEqual({ build: 'dev-test', patches: ['11.00', '10.09'], libraryPatches: [] })
      expect(patchOf(await play(pool, replay('new.replay', 'ok')))).toBe('11.00')
      expect(patchOf(await play(pool, replay('old.replay', 'old')))).toBe('10.09')
    }

    test('when it isn’t JSON', async () => {
      const { gameRoot, replay } = setup(['11.00', '10.09'])

      writeFileSync(join(gameRoot, 'library.json'), '{"games": [')

      await expectWithoutLibrary(gameRoot, replay)
    })

    test('when one of its folders is gone', async () => {
      const { gameRoot, replay } = setup(['11.00', '10.09', '8.15'])

      addLibrary(gameRoot, ['11.00', '10.09', '8.15'])
      rmSync(join(gameRoot, '8.15'), { recursive: true })

      await expectWithoutLibrary(gameRoot, replay)
    })

    test('when a game is outside the game root', async () => {
      const { gameRoot, replay } = setup(['11.00', '10.09'])
      const games = [{ patch: '10.09', folder: '/elsewhere/10.09' }]

      writeFileSync(join(gameRoot, 'library.json'), JSON.stringify({ format: 1, games }))

      await expectWithoutLibrary(gameRoot, replay)
    })

    test('when nobody added the previous patch to it', async () => {
      const { gameRoot, replay } = setup(['11.00', '10.09', '8.15'])

      addLibrary(gameRoot, ['8.15'])

      await expectWithoutLibrary(gameRoot, replay)
    })

    test('when bh-native is too old to know libraries', async () => {
      const { gameRoot, replay } = setup(['11.00', '10.09'])

      addLibrary(gameRoot, ['11.00', '10.09'])
      process.env.FAKE_KNOWS_NO_LIBRARY = '1'

      await expectWithoutLibrary(gameRoot, replay)
    })
  })

  test('a crashed process fails its replay with worker-error and is started again', async () => {
    const { gameRoot, replay } = setup(['11.00'])
    const pool = await startPool(gameRoot)

    expect(await play(pool, replay('boom.replay', 'crash'))).toMatchObject({ kind: 'failure', code: 'worker-error' })
    await untilReady(pool)
    expect((await play(pool, replay('next.replay', 'ok'))).kind).toBe('line')
  })

  test('reports the build and the patches of its running processes from the start', async () => {
    const { gameRoot } = setup(['11.00', '10.09'])
    const pool = await startPool(gameRoot)

    // before any replay, so a restarted worker keeps its previous patch's files from expiring
    expect(pool.report()).toEqual({ build: 'dev-test', patches: ['11.00', '10.09'], libraryPatches: [] })
  })

  test('a replay that never gets an answer fails with worker-error and its process is replaced', async () => {
    const { gameRoot, replay } = setup(['11.00'])
    const pool = await startPool(gameRoot)

    expect(await play(pool, replay('stuck.replay', 'hang'))).toMatchObject({ kind: 'failure', code: 'worker-error' })
    await untilReady(pool)
    expect((await play(pool, replay('next.replay', 'ok'))).kind).toBe('line')
  })

  test('the timeout counts from when the process starts a replay, not while it waits behind another', async () => {
    const { gameRoot, replay } = setup(['11.00'])
    // one process and a 1 s timeout; the second replay waits 0.7 s behind the first, then takes 0.7 s itself
    const pool = await startPool(gameRoot, 1, 0)

    const answers = await Promise.all([play(pool, replay('a.replay', 'slow')), play(pool, replay('b.replay', 'slow'))])

    expect(answers.map((answer) => answer.kind)).toEqual(['line', 'line'])
  })

  test('while a process can\u2019t start again the pool isn\u2019t ready, and it recovers on its own', async () => {
    const { gameRoot, replay } = setup(['11.00'])
    const pool = await startPool(gameRoot)

    // the folder disappears, so the restart after the crash fails
    renameSync(join(gameRoot, '11.00'), join(gameRoot, 'moved'))
    await play(pool, replay('boom.replay', 'crash'))
    await Bun.sleep(300)

    expect(pool.isReady()).toBe(false)

    renameSync(join(gameRoot, 'moved'), join(gameRoot, '11.00'))
    await Bun.sleep(1500)

    expect(pool.isReady()).toBe(true)
  })

  test('limited to one process, it stops the others and still plays; unlimited, it starts them again', async () => {
    const { gameRoot, replay } = setup(['11.00', '10.09'])
    const pool = await startPool(gameRoot, 2, 1)

    await pool.limitTo(1)

    expect(pool.runningCount()).toBe(1)
    expect((await play(pool, replay('a.replay', 'ok'))).kind).toBe('line')

    pool.unlimit()

    await untilRunning(pool, 3)

    expect(pool.runningCount()).toBe(3)
  })

  test('a limit waits for the replays already playing on the processes it stops', async () => {
    const { gameRoot, replay } = setup(['11.00'])
    const pool = await startPool(gameRoot, 2, 0)

    const playing = Promise.all([play(pool, replay('a.replay', 'slow')), play(pool, replay('b.replay', 'slow'))])

    await Bun.sleep(50)
    await pool.limitTo(1)

    expect((await playing).map((answer) => answer.kind)).toEqual(['line', 'line'])
    expect(pool.runningCount()).toBe(1)
  })

  test('a replay of a patch the limit left with no process waits for the limit to lift', async () => {
    const { gameRoot, replay } = setup(['11.00', '10.09'])
    const pool = await startPool(gameRoot, 1, 1)

    await pool.limitTo(1)

    let isAnswered = false

    const answer = play(pool, replay('old.replay', 'old')).finally(() => {
      isAnswered = true
    })

    await Bun.sleep(300)
    expect(isAnswered).toBe(false)

    pool.unlimit()

    const answered = await answer

    expect(answered.kind).toBe('line')
    expect(JSON.parse(answered.kind === 'line' ? answered.raw : '{}').patch).toBe('10.09')
  })

  test('while limited it still reports the patches of the processes it stopped', async () => {
    const { gameRoot } = setup(['11.00', '10.09'])
    const pool = await startPool(gameRoot, 1, 1)

    await pool.limitTo(1)

    expect(pool.report()).toEqual({ build: 'dev-test', patches: ['11.00', '10.09'], libraryPatches: [] })
  })

  test('a limit set while a stopped process is starting again waits for that start and stops it', async () => {
    const { gameRoot } = setup(['11.00'])
    const pool = await startPool(gameRoot, 2, 0)

    await pool.limitTo(1)

    // the restart unlimit starts takes 500 ms to be ready, and the next limit comes before that
    process.env.FAKE_READY_DELAY_MS = '500'
    pool.unlimit()
    await Bun.sleep(100)
    await pool.limitTo(1)

    expect(gameProcesses(gameRoot)).toBe(1)
  })

  test('a replay reaching a patch whose process is starting again after the limit waits for it', async () => {
    const { gameRoot, replay } = setup(['11.00', '10.09'])
    const pool = await startPool(gameRoot, 1, 1)

    await pool.limitTo(1)

    process.env.FAKE_READY_DELAY_MS = '500'
    pool.unlimit()

    const answer = await play(pool, replay('old.replay', 'old'))

    expect(answer.kind).toBe('line')
    expect(JSON.parse(answer.kind === 'line' ? answer.raw : '{}').patch).toBe('10.09')
  })
})
