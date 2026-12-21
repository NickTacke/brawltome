import { timelineFromReplay } from '@brawltome/replay-core'
import { calls, readMatch } from './calls'
import { readExampleTimeline } from './example-replay'
import { formatValue } from './format-value'
import type { FirstAnswers } from './Inspector'
import { firstStepOf } from './Inspector'

// worked out on the server, so the page shows real answers before the match has loaded
export async function readFirstAnswers(): Promise<FirstAnswers> {
  const match = readMatch(timelineFromReplay(await readExampleTimeline()))
  const answers = calls.map((call) => [call.name, formatValue(call.answer(match, firstStepOf(call)))] as const)

  return Object.fromEntries(answers)
}
