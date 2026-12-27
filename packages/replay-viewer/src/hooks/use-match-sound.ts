import type { SoundLevels, SoundSettings } from '@brawltome/match-sound'
import { createMatchSound } from '@brawltome/match-sound'
import type { ReplaySounds, Timeline } from '@brawltome/replay-core'
import { stepMsOf } from '@brawltome/replay-core'
import { useEffect, useMemo, useState } from 'react'
import { lateErrors } from '../late-errors'
import { currentSettings, defaultSound, keepSoundSettings, useSoundSettings } from './sound-settings'
import type { Playback } from './use-playback'

export type SoundControl = {
  settings: SoundSettings
  onChange: (settings: SoundSettings) => void
  levels: () => SoundLevels
}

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
        ? createMatchSound({ sounds, libraryUrl, settings: defaultSound, onError: errors.report })
        : undefined,
    [sounds, libraryUrl, errors],
  )

  const { step, playing: isPlaying, speed } = playback
  const { endStep } = timeline
  const stepMs = stepMsOf(timeline)

  useEffect(() => () => sound?.close(), [sound])
  // a server-rendered page still holds the default here, which would load the sound of a visitor who muted it
  useEffect(() => sound?.set(currentSettings()), [sound, settings])

  useEffect(
    () => sound?.update({ step, endStep, stepMs, isPlaying, speed }),
    [sound, step, endStep, stepMs, isPlaying, speed, settings],
  )

  if (!sound) {
    return undefined
  }

  return { settings, onChange: keepSoundSettings, levels: sound.levels }
}
