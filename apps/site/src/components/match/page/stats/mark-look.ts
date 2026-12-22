import { slotColour } from '../../match-styles'

// below the replay a colour is always the player who did it, and grey is a miss

export const missColour = 'rgb(255 255 255 / 0.16)'

// behind a move's name, light enough to read it
export function chipColour(slot: number): string {
  return `color-mix(in oklab, ${slotColour(slot)} 38%, var(--color-ink))`
}

// a mark that plays a clip lights up under the pointer, and has a ring when the keyboard is on it. one with nothing to
// play, as on a match without a replay, is disabled and stays as it is
export const markPress =
  'enabled:cursor-pointer transition-[filter] duration-100 enabled:hover:brightness-125 enabled:active:brightness-110 focus-visible:z-10 focus-visible:brightness-125 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

// the same for marks made of text and pictures, on the room around them
export const cardPress =
  'enabled:cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary'

// the picture in one of those
export const picturePress = 'transition-[filter] duration-150 group-[:enabled:hover]:brightness-110'
