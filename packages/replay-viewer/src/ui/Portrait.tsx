import type { CSSProperties } from 'react'
import { useState } from 'react'
import type { PortraitPicture } from '../portraits'

type PlayerStyle = CSSProperties & { '--btv-player': string }

const playerStyle = (color: string): PlayerStyle => ({ '--btv-player': color })

// a head's place on its disc, which is one em
function placeStyle(place: PortraitPicture['place']): CSSProperties | undefined {
  if (!place) {
    return undefined
  }

  return { left: `${place.x}em`, top: `${place.y}em`, width: `${place.width}em`, height: `${place.height}em` }
}

export type Face = { color: string; pictures: PortraitPicture[] }

// a legend's portrait on a disc in a ring of the player's colour: the first of its pictures that loads, or the colour
// alone without one
export function Portrait({ color, pictures }: Face) {
  const [brokenUrls, setBrokenUrls] = useState<string[]>([])
  const shown = pictures.find(({ url }) => !brokenUrls.includes(url))

  // each picture is an element of its own, so one is never seen in the place of the last
  const image = shown ? (
    <img
      key={shown.url}
      src={shown.url}
      alt=""
      decoding="sync"
      style={placeStyle(shown.place)}
      onError={() => setBrokenUrls((urls) => [...urls, shown.url])}
    />
  ) : null

  return (
    <span className="btv-hud-portrait" data-head={shown?.place ? true : undefined} style={playerStyle(color)}>
      {image}
    </span>
  )
}
