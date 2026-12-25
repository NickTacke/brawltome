import { useState } from 'react'
import { ShowMore } from './ShowMore'

// in the place of a list that didn't come. once it does, the list takes this one's place
export function FailedList({ onRetry }: { onRetry: () => Promise<void> }) {
  const [isLoading, setIsLoading] = useState(false)

  async function retry() {
    if (isLoading) {
      return
    }

    setIsLoading(true)
    await onRetry()
    setIsLoading(false)
  }

  return (
    <div className="border-t border-line/60 py-10">
      <ShowMore isLoading={isLoading} hasFailed showMore={() => void retry()} />
    </div>
  )
}
