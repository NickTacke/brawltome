import { useEffect, useState } from 'react'

// as tailwind's xl, from where the sides stand beside each other
const sidesQuery = '(min-width: 80rem)'

// whether the window has room for the film to float under the board
export function useFloats(): boolean {
  const [floats, setFloats] = useState(true)

  useEffect(() => {
    const query = window.matchMedia(sidesQuery)
    const read = () => setFloats(query.matches)

    read()
    query.addEventListener('change', read)

    return () => query.removeEventListener('change', read)
  }, [])

  return floats
}
