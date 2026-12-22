import type { CSSProperties } from 'react'
import { slotColour } from '../../match-styles'

// every figure below the replay speaks with the same marks, in the colour of who hit. a hit is tinted, one that took a
// stock is solid, one past kill range that was lived through is an outline, and a miss is grey

export type MarkLook = 'hit' | 'ko' | 'lived' | 'miss'

export const missColour = 'rgb(255 255 255 / 0.16)'

export function markStyle(slot: number, look: MarkLook): CSSProperties {
  const colour = slotColour(slot)

  if (look === 'ko') {
    return { background: colour }
  }

  if (look === 'miss') {
    return { background: missColour }
  }

  if (look === 'lived') {
    return {
      background: `color-mix(in oklab, ${colour} 12%, var(--color-ink))`,
      boxShadow: `inset 0 0 0 2px ${colour}`,
    }
  }

  return { background: `color-mix(in oklab, ${colour} 38%, var(--color-ink))` }
}

// a mark that plays a clip lights up under the pointer, and has a ring when the keyboard is on it
export const markPress =
  'cursor-pointer transition-[filter] duration-100 hover:brightness-150 active:brightness-125 focus-visible:z-10 focus-visible:brightness-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

// the same for marks made of text and pictures, on the room around them
export const cardPress =
  'cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary'

// the picture in one of those
export const picturePress = 'transition-[filter] duration-150 group-hover:brightness-110'

// behind a move's name, light enough to read it
export function chipColour(slot: number): string {
  return `color-mix(in oklab, ${slotColour(slot)} 38%, var(--color-ink))`
}
