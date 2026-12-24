import { reportError } from '@brawltome/replay-drawing'

export type LateErrors = {
  report: (error: Error) => void
  // the page's onError from now on; returns a function that stops it
  listen: (onError: ((error: Error) => void) | undefined) => () => void
}

// lateErrors carries errors that arrive long after the render that set them up, such as art failing mid-match, to
// whichever onError the page passes at the time
export function lateErrors(): LateErrors {
  let current: ((error: Error) => void) | undefined

  return {
    report: (error) => reportError(current, error),
    listen: (onError) => {
      current = onError

      return () => {
        current = undefined
      }
    },
  }
}
