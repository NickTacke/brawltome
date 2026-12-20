import type { ReplayParseContract } from '@brawltome/contracts'
import type { ExtractState } from '@brawltome/replays'

const notDone = { patch: null, build: null, isReliable: null, failure: null }

/** A parse as its client sees it, from where replays says its file stands. */
export function describeParse(id: string, state: ExtractState): ReplayParseContract {
  switch (state.status) {
    case 'queued':
      return { id, status: 'queued', ...notDone }
    case 'done':
      return { id, status: 'done', patch: state.patch, build: state.build, isReliable: state.isReliable, failure: null }
    case 'failed': {
      // the client can act on an unsupported patch by waiting; every other failure is ours
      const failure = state.failure === 'patch-not-supported' ? 'patch-not-supported' : 'parse-failed'

      return { id, status: 'failed', ...notDone, failure }
    }

    case 'gone':
      return { id, status: 'expired', ...notDone }
  }
}
