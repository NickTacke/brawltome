import type { ReplayTimelineInput } from '@brawltome/replay-core'

type LooseEvent = { step: number; type: string } & Record<string, unknown>

// the step a player was next knocked out after this one, or infinity
export function koStepAfter({ events = [] }: ReplayTimelineInput, player: number, step: number): number {
  const isNextKo = (event: LooseEvent) => event.type === 'ko' && event.player === player && event.step > step

  return events.find(isNextKo)?.step ?? Number.POSITIVE_INFINITY
}
