import { shortAgo } from './match-row-model'

export type AgoMark = { ago: string; isRepeated: boolean }

// how long ago each line of a list was, the newest first. matches from hours back all say the same, so a time is shown
// on the first line it holds for; the lines under it only say it to a screen reader, which reads each link on its own
export function agoMarksOf(times: string[], now: Date): AgoMark[] {
  const marks = times.map((time) => shortAgo(time, now))

  return marks.map((ago, index) => ({ ago, isRepeated: ago === marks[index - 1] }))
}
