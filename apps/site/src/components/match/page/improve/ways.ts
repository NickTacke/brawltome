import { useEffect, useState } from 'react'

// the directions being compared, picked in the address
export const ways = ['now', '1', '2', '3', '4'] as const

export type Way = (typeof ways)[number]

function readWay(): Way {
  const asked = new URLSearchParams(location.hash.slice(1)).get('way')

  return ways.find((way) => way === asked) ?? '4'
}

export function useWay(): Way {
  const [way, setWay] = useState<Way>('4')

  useEffect(() => {
    const read = () => setWay(readWay())

    read()
    window.addEventListener('hashchange', read)

    return () => window.removeEventListener('hashchange', read)
  }, [])

  return way
}

// how a set of moments is stepped through on the picture: the call, or one of the two that were turned down
export const controlsPlaces = ['call', 'edges', 'dock'] as const

export type ControlsPlace = (typeof controlsPlaces)[number]

function readPlace(): ControlsPlace {
  const asked = new URLSearchParams(location.hash.slice(1)).get('controls')

  return controlsPlaces.find((place) => place === asked) ?? 'call'
}

export function useControlsPlace(): [ControlsPlace, (place: ControlsPlace) => void] {
  const [place, setPlace] = useState<ControlsPlace>('call')

  useEffect(() => setPlace(readPlace()), [])

  return [place, setPlace]
}
