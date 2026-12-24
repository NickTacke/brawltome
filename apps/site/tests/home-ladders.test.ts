import { describe, expect, test } from 'bun:test'
import { createLaddersByModeLoader } from '../src/server/home-ladders'
import { stubFetch, useApiSettings } from './api-stub'
import { ladderAnswerOf } from './stats-fixtures'

describe('createLaddersByModeLoader', () => {
  useApiSettings()

  test('a mode that could not be read leaves the other two', async () => {
    stubFetch((url) => {
      const mode = url.endsWith('/1v1') ? '1v1' : 'solo2v2'

      return url.endsWith('/2v2') ? { status: 503, body: {} } : { status: 200, body: ladderAnswerOf(mode, {}) }
    })

    const ladders = await createLaddersByModeLoader()()

    expect(ladders['2v2']).toBeNull()
    expect(ladders['1v1']?.ladders[0]?.mode).toBe('1v1')
    expect(ladders.solo2v2?.ladders[0]?.mode).toBe('solo2v2')
  })
})
