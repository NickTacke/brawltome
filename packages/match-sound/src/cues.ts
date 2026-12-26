// the sounds of a match as its timeline lists them: `names` the game's sound events, each once, and `played`
// [step, name, strength, stopStep] in step order, name an index into names. a strength or stop there is none of is null
// or left out
export type MatchSounds = {
  names: string[]
  played: Array<[number, number, (number | null)?, (number | null)?]>
}

export type Cue = { index: number; step: number; name: string; strength?: number; stopStep?: number }

export type Cues = {
  // the cues after one step up to and with another
  between: (after: number, to: number) => Cue[]
}

// cuesOf reads a match's sounds for looking up what plays between two frames
export function cuesOf(sounds: MatchSounds): Cues {
  const cues = sounds.played.map(
    ([step, name, strength, stopStep], index): Cue => ({
      index,
      step,
      name: sounds.names[name] ?? '',
      strength: strength ?? undefined,
      stopStep: stopStep ?? undefined,
    }),
  )

  // the first cue after a step
  const firstAfter = (step: number): number => {
    let low = 0
    let high = cues.length

    while (low < high) {
      const middle = (low + high) >> 1

      if ((cues[middle]?.step ?? Infinity) > step) {
        high = middle
      } else {
        low = middle + 1
      }
    }

    return low
  }

  return { between: (after, to) => cues.slice(firstAfter(after), firstAfter(to)) }
}
