import type { ListMatch } from '../matches-model'
import { shortAgo } from './match-row-model'
import { patchLabel, playedAtOf } from './played-at'

export type AgoMark = { text: string; isRepeated: boolean }

// how long ago each line of a list was, the newest first, or its patch when nobody knows. matches from hours back all
// say the same, so a time is shown on the first line it holds for; the lines under it only say it to a screen reader,
// which reads each link on its own
export function agoMarksOf(matches: ListMatch[], now: Date): AgoMark[] {
  const marks = matches.map((match) => {
    const playedAt = playedAtOf(match)

    return playedAt === null ? patchLabel(match) : shortAgo(playedAt, now)
  })

  return marks.map((text, index) => ({ text, isRepeated: text === marks[index - 1] }))
}
