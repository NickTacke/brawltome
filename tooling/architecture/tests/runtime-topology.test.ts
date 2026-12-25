import { describe, expect, test } from 'bun:test'
import { resolve } from 'node:path'

const root = resolve(import.meta.dir, '../../..')

describe('PostgreSQL-only runtime topology', () => {
  test('renders only local PostgreSQL', () => {
    const result = Bun.spawnSync({
      cmd: ['docker', 'compose', '--profile', '*', '-f', 'docker-compose.yml', 'config', '--format', 'json'],
      cwd: root,
      stdout: 'pipe',
      stderr: 'pipe',
    })

    expect(result.exitCode, result.stderr.toString()).toBe(0)
    const topology = JSON.parse(result.stdout.toString()) as { services: Record<string, unknown> }

    expect(Object.keys(topology.services)).toEqual(['postgres'])
  }, 15_000)
})
