import { useRouter } from '@tanstack/react-router'
import { useCallback, useEffect } from 'react'
import type { LoadedPage } from './matches-model'

type Loaded = { routeId: string; loaderData?: unknown }

const isMatches = ({ routeId }: Loaded) => routeId === '/matches'

const failed: LoadedPage['kind'] = 'failed'

function isFailed({ routeId, loaderData }: Loaded): boolean {
  const answer = isMatches({ routeId }) ? loaderData : undefined

  return typeof answer === 'object' && answer !== null && 'kind' in answer && answer.kind === failed
}

// the router shows the answer it kept while it asks again, which is what makes the way back instant. a failed one it has
// to forget once the visitor has moved on from what is shown, or they would see the old failure first
export function useForgetFailure(shown: unknown): void {
  const router = useRouter()

  useEffect(() => () => router.clearCache({ filter: isFailed }), [router, shown])
}

// through the router, so that it keeps what came for the way back
export function useLoadAgain(): () => Promise<void> {
  const router = useRouter()

  return useCallback(() => router.invalidate({ filter: isMatches, sync: true }), [router])
}
