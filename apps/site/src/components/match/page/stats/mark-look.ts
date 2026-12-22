import { slotColour } from '../../match-styles'

// below the replay a colour is always the player who did it, and grey is a miss

export const missColour = 'rgb(255 255 255 / 0.16)'

// behind a move's name, light enough to read it
export function chipColour(slot: number): string {
  return `color-mix(in oklab, ${slotColour(slot)} 38%, var(--color-ink))`
}

// a mark that plays a clip lights up under the pointer, and has a ring when the keyboard is on it
export const markPress =
  'cursor-pointer transition-[filter] duration-100 hover:brightness-125 active:brightness-110 focus-visible:z-10 focus-visible:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

// the same for marks made of text and pictures, on the room around them
export const cardPress =
  'cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary'

// the picture in one of those
export const picturePress = 'transition-[filter] duration-150 group-hover:brightness-110'
