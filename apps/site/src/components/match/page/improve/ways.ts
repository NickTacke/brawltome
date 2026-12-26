import { useEffect, useState } from 'react'

// the directions being compared, picked in the address
export const ways = ['now', '1', '2', '3', '4'] as const

export type Way = (typeof ways)[number]

function readWay(): Way {
  const asked = new URLSearchParams(location.hash.slice(1)).get('way')

  return ways.find((way) => way === asked) ?? '1'
}

export function useWay(): [Way, (way: Way) => void] {
  const [way, setWay] = useState<Way>('1')

  useEffect(() => {
    const read = () => setWay(readWay())

    read()
    window.addEventListener('hashchange', read)

    return () => window.removeEventListener('hashchange', read)
  }, [])

  const pick = (next: Way) => {
    history.replaceState(history.state, '', `#way=${next}`)
    setWay(next)
  }

  return [way, pick]
}

// where the review's controls stand, picked in the address too
export type ControlsPlace = 'above' | 'picture'

export function useControlsPlace(): [ControlsPlace, (place: ControlsPlace) => void] {
  const [place, setPlace] = useState<ControlsPlace>('above')

  useEffect(() => {
    if (location.hash.includes('controls=picture')) {
      setPlace('picture')
    }
  }, [])

  return [place, setPlace]
}
