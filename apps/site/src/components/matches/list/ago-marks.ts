import type { ListMatch } from '../matches-model'
import { shortAgo } from './match-row-model'
import { patchLabel, playedAtOf } from './played-at'

export type AgoMark = { text: string; isRepeated: boolean }

// how long ago each line of a list was, the newest first. where nobody knows, it is the patch, unless a line with a
// time says as much of that patch already. matches from hours back all say the same, so a mark is shown on the first
// line it holds for; the lines under it only say it to a screen reader, which reads each link on its own
export function agoMarksOf(matches: ListMatch[], now: Date): AgoMark[] {
  const timedPatches = new Set(matches.filter((match) => playedAtOf(match) !== null).map((match) => match.patch))

  const marks = matches.map((match) => {
    const playedAt = playedAtOf(match)

    if (playedAt !== null) {
      return shortAgo(playedAt, now)
    }

    return timedPatches.has(match.patch) ? '' : patchLabel(match)
  })

  return marks.map((text, index) => ({ text, isRepeated: text === marks[index - 1] }))
}
