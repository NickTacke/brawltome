import { useState } from 'react'

type Clock = { step: number; startStep: number; isPlaying: boolean; isClosed: boolean }

// useHasStarted says whether the match has left where it opened: its first step, or the moment a page opens it at. it
// never does while it is closed
export function useHasStarted({ step, startStep, isPlaying, isClosed }: Clock): boolean {
  const [openedStep, setOpenedStep] = useState<number | null>(null)
  // a page can seek to a step that is no number, which is never equal to itself
  const hasLeft = isPlaying || !Object.is(step, openedStep)
  const nextOpenedStep = !isClosed && hasLeft ? null : step

  if (!Object.is(openedStep, nextOpenedStep) && (isClosed || openedStep !== null)) {
    setOpenedStep(nextOpenedStep)
  }

  return !isClosed && (isPlaying || (step > startStep && hasLeft))
}
