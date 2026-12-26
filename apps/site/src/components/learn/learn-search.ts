// what an address shows. nothing is the front, where the codex's filters are too
import type { CodexSearch } from './codex/codex-choice'

export type LearnSearch = CodexSearch & {
  // an exercise
  do?: string | undefined
  // a combo that is played
  combo?: string | undefined
  // a string that is watched in a match
  entry?: string | undefined
}
