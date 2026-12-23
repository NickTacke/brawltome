import type { CSSProperties } from 'react'
import { useState } from 'react'

type PlayerStyle = CSSProperties & { '--btv-player': string }

const playerStyle = (color: string): PlayerStyle => ({ '--btv-player': color })

export type Face = { color: string; portraitUrl: string | undefined }

// a legend's portrait in a ring of the player's colour, or the colour alone for one that is missing or doesn't load
export function Portrait({ color, portraitUrl }: Face) {
  const [brokenUrl, setBrokenUrl] = useState<string>()
  const isShown = portraitUrl !== undefined && portraitUrl !== brokenUrl

  return (
    <span className="btv-hud-portrait" style={playerStyle(color)}>
      {isShown ? <img src={portraitUrl} alt="" onError={() => setBrokenUrl(portraitUrl)} /> : null}
    </span>
  )
}
