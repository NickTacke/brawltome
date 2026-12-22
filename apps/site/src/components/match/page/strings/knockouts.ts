import type { ReplayTimelineInput } from '@brawltome/replay-core'

type LooseEvent = { step: number; type: string } & Record<string, unknown>

// a KO and who the game credits with it; null for a fall
export type NextKo = { step: number; killer: number | null }

// how a player next went out after this step, or null when they didn't
export function nextKoOf({ events = [] }: ReplayTimelineInput, player: number, step: number): NextKo | null {
  const isNextKo = (event: LooseEvent) => event.type === 'ko' && event.player === player && event.step > step
  const event: LooseEvent | undefined = events.find(isNextKo)

  return event ? { step: event.step, killer: typeof event.killer === 'number' ? event.killer : null } : null
}
