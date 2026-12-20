import { useState } from 'react'

// a new id each time the key changes, also back to an earlier key, so an answer kept from an earlier visit to the
// same key does not pass for the answer to the request running now
export function useAttempt(key: string | null): number {
  const [attempt, setAttempt] = useState({ key, id: 0 })

  if (attempt.key === key) {
    return attempt.id
  }

  const next = { key, id: attempt.id + 1 }

  setAttempt(next)

  return next.id
}
