import { useEffect, useState } from 'react'

// as tailwind's lg
const wideQuery = '(min-width: 64rem)'

export function useIsWide(): boolean {
  const [isWide, setIsWide] = useState(true)

  useEffect(() => {
    const query = window.matchMedia(wideQuery)
    const read = () => setIsWide(query.matches)

    read()
    query.addEventListener('change', read)

    return () => query.removeEventListener('change', read)
  }, [])

  return isWide
}
