import { shortAgo } from './match-row-model'

// how long ago each line of a list was, the newest first. matches from hours back all say the same, so a time is told
// on the first line it holds for and the lines under it leave it out
export function agoMarksOf(times: string[], now: Date): Array<string | null> {
  const marks = times.map((time) => shortAgo(time, now))

  return marks.map((mark, index) => (mark === marks[index - 1] ? null : mark))
}
