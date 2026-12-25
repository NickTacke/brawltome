import { z } from 'zod'

// how bh-native writes the timeline of a line, for the two trims that read it (replay-data.ts and replay-timeline.ts)

export const step = z.number().int()

// a series or list a line from an older bh-native doesn't record comes out empty
export function seriesOf<Value extends z.ZodType>(value: Value) {
  return z.array(z.tuple([step, value])).default([])
}

export const trackSchema = z.object({ from: step, x: z.array(z.number()), y: z.array(z.number()) })

// the line keys state and positions by player slot; a key that is no slot names something else and is left out
export function playerSlotsOf<Entry extends object>(bySlot: Record<string, Entry>): Array<{ slot: number } & Entry> {
  return Object.entries(bySlot)
    .filter(([key]) => isPlayerSlot(key))
    .map(([slot, entry]) => ({ slot: Number(slot), ...entry }))
}

function isPlayerSlot(key: string): boolean {
  const slot = Number(key)

  return Number.isInteger(slot) && slot >= 1
}
