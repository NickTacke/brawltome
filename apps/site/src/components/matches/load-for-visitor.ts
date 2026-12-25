import type { LoadedPage, MatchesPage } from './matches-model'

// in the browser a failed page is an answer like any other, so the one on screen can stay and say so. on the server
// there is none to keep, and the address has to answer with an error
export async function loadForVisitor(answer: Promise<MatchesPage>): Promise<LoadedPage> {
  if (typeof document === 'undefined') {
    return answer
  }

  return answer.catch((error: unknown) => ({ kind: 'failed', error }))
}
