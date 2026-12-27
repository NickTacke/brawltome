import { useRef, useState } from 'react'
import type { Area } from './aim'
import type { DodgeGroup } from './dodge-parts'
import type { PressProps, RestProps } from './use-rested'
import { useRested } from './use-rested'

// what the pointer can rest on: a row of the list, a way or a side of the graph or the picture itself
type Target = { kind: 'row'; key: string } | { kind: 'way'; way: DodgeGroup } | { kind: 'screen' }

export type DodgePick = {
  // the row the section is about, which stays until another is chosen
  chosen: string
  // the way of the graph the picture is about: the one the pointer rests on, or else the one a press kept
  way: DodgeGroup | null
  // the way a press kept, which is marked in the graph
  kept: DodgeGroup | null
  // somebody asked for the film: the pointer rests on something, or a finger tapped it
  isAsked: boolean
  rowPropsOf: (key: string) => PressProps
  wayPropsOf: (way: DodgeGroup) => PressProps
  screenProps: RestProps
  // the picture left the screen, so its film ends, whatever started it
  rest: () => void
}

type Kept = { chosen: string; way: DodgeGroup | null }

// what the section is about. a row is chosen by pointing at it, pressing it or tapping it, and stays chosen when the
// pointer leaves. a way of the graph is looked at within the chosen row for as long as it is pointed at, and a press
// keeps it. passedFor is the part of the page beside the list, which a pointer crosses rows to get to
export function useDodgePick(firstKey: string, passedFor: () => Area | null): DodgePick {
  const { rested, restPropsOf, forget } = useRested<Target>()
  const [kept, setKept] = useState<Kept>({ chosen: firstKey, way: null })
  const [isTapped, setIsTapped] = useState(false)
  // what went down last, as safari says that a finger's click came from a mouse. a key's click has nothing go down
  const pressedByRef = useRef<string | null>(null)

  // resting on another row chooses it, and what was kept of the row before goes with that
  if (rested?.kind === 'row' && rested.key !== kept.chosen) {
    setKept({ chosen: rested.key, way: null })
  }

  const pressPropsOf = (next: Kept): Pick<PressProps, 'onPointerDown' | 'onClick'> => ({
    onPointerDown: (event) => {
      pressedByRef.current = event.pointerType
    },
    onClick: () => {
      setKept(next)
      setIsTapped(pressedByRef.current === 'touch')
      pressedByRef.current = null
    },
  })

  return {
    chosen: kept.chosen,
    way: rested?.kind === 'way' ? rested.way : kept.way,
    kept: kept.way,
    isAsked: rested !== null || isTapped,
    rowPropsOf: (key) => ({
      ...restPropsOf({ kind: 'row', key }, `row ${key}`, passedFor),
      ...pressPropsOf({ chosen: key, way: null }),
    }),
    wayPropsOf: (way) => ({
      ...restPropsOf({ kind: 'way', way }, `way ${way}`),
      // a second press lets it go again
      ...pressPropsOf({ chosen: kept.chosen, way: kept.way === way ? null : way }),
    }),
    screenProps: restPropsOf({ kind: 'screen' }, 'screen'),
    rest: () => {
      forget()
      setIsTapped(false)
    },
  }
}
