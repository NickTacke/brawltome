import type { SoundSettings } from '@brawltome/match-sound'
import { createMatchSound } from '@brawltome/match-sound'
import type { ReplaySounds, Timeline } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'
import { useEffect, useMemo, useState } from 'react'
import { lateErrors } from '../late-errors'
import { keepSoundSettings, quiet, useSoundSettings } from './sound-settings'
import type { Playback } from './use-playback'

export type SoundControl = { settings: SoundSettings; onChange: (settings: SoundSettings) => void }

type MatchSoundOptions = {
  sounds: ReplaySounds | null | undefined
  libraryUrl: string | undefined
  timeline: Timeline
  playback: Playback
  onError: ((error: Error) => void) | undefined
}

// useMatchSound plays the match's sounds with its clock. nothing for a match without sounds or a page without a library
export function useMatchSound(options: MatchSoundOptions): SoundControl | undefined {
  const { sounds, libraryUrl, timeline, playback, onError } = options
  const settings = useSoundSettings()
  // the page may pass a new onError each render, which must not start the sound again
  const [errors] = useState(lateErrors)

  useEffect(() => errors.listen(onError), [errors, onError])

  const sound = useMemo(
    () =>
      sounds && libraryUrl
        ? createMatchSound({ sounds, libraryUrl, settings: quiet, onError: errors.report })
        : undefined,
    [sounds, libraryUrl, errors],
  )

  const { step, playing: isPlaying, speed } = playback
  const { endStep } = timeline
  const stepMs = stepMsOf(timeline)

  useEffect(() => () => sound?.close(), [sound])
  useEffect(() => sound?.set(settings), [sound, settings])

  useEffect(
    () => sound?.update({ step, endStep, stepMs, isPlaying, speed }),
    [sound, step, endStep, stepMs, isPlaying, speed, settings],
  )

  if (!sound) {
    return undefined
  }

  // told to the sound in the press itself, which is when a browser lets audio start
  const onChange = (next: SoundSettings) => {
    sound.set(next)
    keepSoundSettings(next)
  }

  return { settings, onChange }
}
