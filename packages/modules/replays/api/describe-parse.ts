import type { ReplayArtContract, ReplayParseContract } from '@brawltome/contracts'
import type { Parse } from '../db/clients/parses'
import type { ExtractState } from '../extracts'

const notDone = { patch: null, build: null, isReliable: null, failure: null, art: null }

// art is read only for a done parse, so the caller passes it in for that one alone
export function describeParse(
  { id, visibility }: Pick<Parse, 'id' | 'visibility'>,
  state: ExtractState,
  art: ReplayArtContract | null,
): ReplayParseContract {
  switch (state.status) {
    case 'queued':
      return { id, status: 'queued', visibility, ...notDone }
    case 'done': {
      const { patch, build, isReliable } = state

      return { id, status: 'done', visibility, patch, build, isReliable, failure: null, art }
    }

    case 'failed': {
      // the client can act on an unsupported patch by waiting; every other failure is ours
      const failure = state.failure === 'patch-not-supported' ? 'patch-not-supported' : 'parse-failed'

      return { id, status: 'failed', visibility, ...notDone, failure }
    }

    case 'gone':
      return { id, status: 'expired', visibility, ...notDone }
  }
}
