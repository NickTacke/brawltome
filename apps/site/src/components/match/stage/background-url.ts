import type { Replay } from '@brawltome/replay-player'

export function backgroundUrlOf(replay: Replay | null): string | null {
  const background = replay?.manifest.background

  if (!replay || !background) {
    return null
  }

  try {
    return replay.assetUrl(background.asset)
  } catch {
    return null
  }
}
