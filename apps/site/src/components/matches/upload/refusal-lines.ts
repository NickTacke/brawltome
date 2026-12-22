import { rejectionText } from '../matches-model'
import { replayName } from './replay-name'
import type { Refusal } from './send-replays'

export type RefusalLine = { files: string; reason: string }

// one line for each reason: the replay it held back by its name, several by how many they are
export function refusalLinesOf(refusals: Refusal[]): RefusalLine[] {
  const namesByReason = new Map<string, string[]>()

  for (const { fileName, rejection } of refusals) {
    const reason = rejectionText(rejection)

    namesByReason.set(reason, [...(namesByReason.get(reason) ?? []), fileName])
  }

  return [...namesByReason].map(([reason, [name, ...others]]) => ({
    files: others.length === 0 ? replayName(name ?? null) : `${others.length + 1} replays`,
    reason,
  }))
}
