import { useEffect, useState } from 'react'

const minutesPerHour = 60

// the server can't know the visitor's clock, so the hours start in utc and move once the page is awake
export function useLocalHour(): { offsetHours: number; currentHour: number | null } {
  const [clock, setClock] = useState<{ offsetHours: number; currentHour: number | null }>({
    offsetHours: 0,
    currentHour: null,
  })

  useEffect(() => {
    const now = new Date()

    setClock({ offsetHours: Math.round(-now.getTimezoneOffset() / minutesPerHour), currentHour: now.getHours() })
  }, [])

  return clock
}
