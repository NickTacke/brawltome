import { useEffect, useState } from 'react'
import { prefersReducedMotion } from '../prefers-reduced-motion'

// a match is on the app's cards twice: while it loads and when it has ended
export type Scene = { matchIndex: number; moment: 'loads' | 'ends' }

// how long the app takes to look an opponent up
const lookUpMs = 900

export const sceneMs = 5_200

export function scenesOf(matchCount: number): Scene[] {
  return Array.from({ length: matchCount }, (_, matchIndex): Scene[] => [
    { matchIndex, moment: 'loads' },
    { matchIndex, moment: 'ends' },
  ]).flat()
}

type Shown = { step: number; isKnown: boolean }

// a loading screen opens with the lookup still running, a results screen has all it shows at once
function showing(scenes: Scene[], step: number): Shown {
  return { step, isKnown: scenes[step]?.moment !== 'loads' }
}

// plays the scenes in a loop until the visitor picks one. the first is looked up already, so the server and the
// browser draw the same card
export function useScenes(scenes: Scene[]) {
  const [shown, setShown] = useState<Shown>({ step: 0, isKnown: true })
  const [isStopped, setIsStopped] = useState(false)
  const { step, isKnown } = shown

  useEffect(() => {
    if (isKnown) {
      return
    }

    const timer = setTimeout(() => setShown((current) => ({ ...current, isKnown: true })), lookUpMs)

    return () => clearTimeout(timer)
  }, [isKnown, step])

  useEffect(() => {
    if (isStopped || prefersReducedMotion()) {
      return
    }

    const timer = setTimeout(() => setShown(showing(scenes, (step + 1) % scenes.length)), sceneMs)

    return () => clearTimeout(timer)
  }, [step, isStopped, scenes])

  function pick(next: number) {
    setIsStopped(true)
    setShown((current) => (next === current.step ? current : showing(scenes, next)))
  }

  return { step, isKnown, isPlaying: !isStopped, pick }
}
