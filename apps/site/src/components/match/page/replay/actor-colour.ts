import { slotColour } from '../../match-styles'

const nobodyColour = 'hsl(213 16% 68%)'

// a colour on the page is always whoever did it: who landed the hit, who took the stock, who dodged
export function actorColour(slot: number | null): string {
  return slot === null ? nobodyColour : slotColour(slot)
}
