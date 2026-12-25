import { useEffect, useState } from 'react'

const stalledAfterMs = 12_000

// useStalled says whether nothing has come in for so long that a page should stop waiting. progress is anything that
// changes with what arrives
export function useStalled(isWatched: boolean, progress: string): boolean {
  const [stalledAt, setStalledAt] = useState<string | null>(null)

  useEffect(() => {
    if (!isWatched) {
      return
    }

    const start = () => setTimeout(() => setStalledAt(progress), stalledAfterMs)
    let timer = start()

    // a page that was asleep, such as behind another app on a phone, loads on from there
    const startOver = () => {
      clearTimeout(timer)
      timer = start()
    }

    document.addEventListener('visibilitychange', startOver)

    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', startOver)
      setStalledAt(null)
    }
  }, [isWatched, progress])

  return isWatched && stalledAt === progress
}
