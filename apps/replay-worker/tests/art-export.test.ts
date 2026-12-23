import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { StartedRender } from '../src/art-export'
import { createExporter } from '../src/art-export'

describe('a started render', () => {
  const exporter = createExporter({
    command: ['bun', join(import.meta.dir, 'fake-export.ts')],
  })

  let root: string

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'replay-worker-export-'))
    mkdirSync(join(root, '11.00'))
    writeFileSync(join(root, 'have'), '')
  })

  afterAll(() => {
    rmSync(root, { recursive: true, force: true })
  })

  function started(fake: string, timeoutMs: number, signal?: AbortSignal): StartedRender {
    const line = join(root, `${fake}.line`)
    const files = ['--have', join(root, 'have'), '--manifest', join(root, 'manifest.json')]

    writeFileSync(line, JSON.stringify({ fake }))

    return exporter.startRender(['render', join(root, '11.00'), line, join(root, 'store'), ...files], {
      timeoutMs,
      signal,
    })
  }

  test('prints its plan, and draws once it is told to', async () => {
    const render = started('ok', 5000)
    const planned = await render.planned

    expect(planned).toEqual({
      kind: 'planned',
      plan: expect.stringMatching(/^\{.*\}$/),
    })

    expect(await render.render()).toMatchObject({
      kind: 'exited',
      exitCode: 0,
    })
  })

  test('the wait between the plan and the render does not count towards the timeout', async () => {
    const render = started('ok', 1000)

    await render.planned
    await Bun.sleep(1200)

    expect(await render.render()).toMatchObject({
      kind: 'exited',
      exitCode: 0,
    })
  })

  test('the render has a timeout of its own', async () => {
    const render = started('hang-render', 1000)

    await render.planned

    expect(await render.render()).toEqual({
      kind: 'timed-out',
      timeoutMs: 1000,
    })
  })

  test('says how it ended when it printed no plan', async () => {
    const render = started('no-animations', 5000)

    expect(await render.planned).toMatchObject({ kind: 'exited', exitCode: 2 })
  })

  test('stops while it waits, when its signal aborts', async () => {
    const lease = new AbortController()
    const render = started('ok', 5000, lease.signal)

    await render.planned
    lease.abort()

    expect(await render.render()).toEqual({ kind: 'stopped' })
  })
})
