import { afterEach, beforeEach, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'replay-worker-shutdown-'))
})

afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

// the real worker, with a script in bh-native's place
function startWorker(apiUrl: string) {
  const bhnative = join(root, 'dev-test', 'bhnative')

  for (const folder of ['dev-test', 'work', 'games/11.00', 'games/10.09']) {
    mkdirSync(join(root, folder), { recursive: true })
  }

  writeFileSync(bhnative, `#!/bin/sh\nexec "${process.execPath}" "${join(import.meta.dir, 'fake-bhnative.ts')}" "$@"\n`)
  chmodSync(bhnative, 0o755)

  return Bun.spawn([process.execPath, join(import.meta.dir, '..', 'src', 'index.ts')], {
    env: {
      ...process.env,
      REPLAY_WORKER_TOKEN: 'replay-worker-token-for-tests-32-bytes-long',
      REPLAY_API_URL: apiUrl,
      REPLAY_BHNATIVE_PATH: bhnative,
      REPLAY_GAME_ROOT: join(root, 'games'),
      REPLAY_WORK_DIR: join(root, 'work'),
      REPLAY_NEWEST_PROCESSES: '1',
      REPLAY_ANIMS_PATH: join(root, 'no-anims'),
    },
    stdout: 'ignore',
    stderr: 'inherit',
  })
}

test('SIGTERM gives back the old replays that wait, and answers the one that plays', async () => {
  const jobs = 6
  const answers: string[] = []
  const allClaimed = Promise.withResolvers<void>()
  let claimed = 0

  const api = Bun.serve({
    port: 0,
    fetch(request) {
      const step = new URL(request.url).pathname.split('/').at(-1) ?? ''

      if (step !== 'claim') {
        answers.push(step)

        return new Response(null, { status: 204 })
      }

      if (claimed === jobs) {
        allClaimed.resolve()

        return new Response(null, { status: 204 })
      }

      claimed += 1

      return new Response('old-slow', {
        headers: { 'x-replay-job': randomUUID(), 'x-replay-lease': randomUUID(), 'x-replay-kind': 'parse' },
      })
    },
  })

  const worker = startWorker(`http://localhost:${api.port}`)

  try {
    await allClaimed.promise
    worker.kill('SIGTERM')
    expect(await worker.exited).toBe(0)

    expect(answers).toHaveLength(jobs)
    expect(answers.filter((answer) => answer === 'release').length).toBeGreaterThanOrEqual(jobs - 2)
    expect(answers).toContain('result')
    expect(readdirSync(join(root, 'work'))).toEqual([])
  } finally {
    worker.kill()
    await api.stop(true)
  }
}, 20_000)
