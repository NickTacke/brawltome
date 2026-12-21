import { timelineFromReplay } from '@brawltome/replay-core'
import { calls, firstStepOf, readMatch } from './calls'
import { readExampleReplay } from './example-replay'
import { formatValue } from './format-value'
import type { FirstAnswers } from './Inspector'

// worked out on the server, so the page shows real answers before the match has loaded
export async function readFirstAnswers(): Promise<FirstAnswers> {
  const { timeline } = await readExampleReplay()
  const match = readMatch(timelineFromReplay(timeline), 1)
  const answers = calls.map((call) => [call.name, formatValue(call.answer(match, firstStepOf(call)))] as const)

  return Object.fromEntries(answers)
}
