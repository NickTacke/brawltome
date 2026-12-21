import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import type { DeadLetterInspection } from '@brawltome/queue'
import { createDeadLetterHooks, toOperatorInspection } from '../src/dead-letter-hooks'

const repositoryRoot = resolve(import.meta.dir, '../../..')

// the workspace files an entry reaches, following relative and @brawltome imports only
function workspaceImports(entry: string): Set<string> {
  const transpiler = new Bun.Transpiler({ loader: 'ts' })
  const seen = new Set<string>()
  const pending = [entry]

  while (pending.length > 0) {
    const file = pending.pop() as string

    if (seen.has(file)) {
      continue
    }

    seen.add(file)

    for (const { path, kind } of transpiler.scanImports(readFileSync(file, 'utf8'))) {
      if (kind !== 'import-statement') {
        continue
      }

      if (!path.startsWith('.') && !path.startsWith('@brawltome/')) {
        continue
      }

      const resolved = Bun.resolveSync(path, dirname(file))

      if (!resolved.includes('/node_modules/') && resolved.endsWith('.ts')) {
        pending.push(resolved)
      }
    }
  }

  return seen
}

describe('dead letter hooks', () => {
  test('lists owner effects for every kind that writes them, and only those', () => {
    const { describeEffects } = createDeadLetterHooks()

    expect([...describeEffects.keys()].sort()).toEqual([
      'leaderboard-1v1',
      'leaderboard-2v2',
      'leaderboard-3v3',
      'leaderboard-solo-2v2',
      'primary-player-verification',
      'proof',
      'statistics-legend-meta-publication',
      'statistics-lifetime-collection',
      'statistics-publication',
      'statistics-ranked-collection',
    ])
  })

  test('guards only the statistics collection kinds', () => {
    const { replayGuards } = createDeadLetterHooks()

    expect([...replayGuards.keys()].sort()).toEqual(['statistics-lifetime-collection', 'statistics-ranked-collection'])
  })

  test('the operator entry stays clear of the API server and the owner package roots', () => {
    const files = workspaceImports(resolve(repositoryRoot, 'apps/api/src/dead-letter-cli.ts'))
    const reached = [...files].map((file) => file.replace(`${repositoryRoot}/`, ''))

    const appFiles = reached.filter((file) => file.startsWith('apps/')).sort()

    expect(appFiles).toEqual(['apps/api/src/dead-letter-cli.ts', 'apps/api/src/dead-letter-hooks.ts'])

    const owners = ['accounts', 'clan', 'discovery', 'player', 'ranking', 'statistics']
    const ownerRoots = new Set(owners.map((owner) => `packages/modules/${owner}/index.ts`))

    expect(reached.filter((file) => ownerRoots.has(file))).toEqual([])
    expect(reached.filter((file) => file.startsWith('packages/bhapi/'))).toEqual([])
  })
})

describe('operator inspection layout', () => {
  const sectionRow = { section: 'profile' as const, leaseToken: 7, completedAt: '2026-12-21T00:00:00.000Z' }

  function inspectionWith(ownerEffects: DeadLetterInspection['ownerEffects']): DeadLetterInspection {
    return {
      operation: { operationId: 'operation-1', kind: 'test-job' } as DeadLetterInspection['operation'],
      attempts: [],
      interactiveEffects: [sectionRow],
      ownerEffects,
      schedule: null,
      auditActions: [],
    }
  }

  test('an owner listing section rows is refused, so it can never replace the queue section rows', () => {
    expect(() => toOperatorInspection(inspectionWith({ interactiveEffects: [{ section: 'forged' }] }))).toThrow(
      'unknown effect fields interactiveEffects',
    )
  })

  test('a field the layout does not know is refused instead of printed out of place', () => {
    expect(() => toOperatorInspection(inspectionWith({ leaderbordEffects: [{}] }))).toThrow(
      'lay out dead letter operation-1 (test-job): unknown effect fields leaderbordEffects',
    )
  })

  test('every effect field is present, empty when no owner filled it', () => {
    const printed = toOperatorInspection(inspectionWith({ leaderboardEffects: [{ operationKey: 'key' }] }))

    expect(printed).toEqual({
      operation: { operationId: 'operation-1', kind: 'test-job' },
      attempts: [],
      proofEffects: [],
      interactiveEffects: [sectionRow],
      leaderboardEffects: [{ operationKey: 'key' }],
      statisticsEffects: [],
      statisticsPublicationEffects: [],
      schedule: null,
      auditActions: [],
    })
  })
})
