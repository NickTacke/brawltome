import type { CSSProperties } from 'react'
import { useState } from 'react'
import type { PortraitPicture } from '../portraits'

type PlayerStyle = CSSProperties & { '--btv-player': string }

const playerStyle = (color: string): PlayerStyle => ({ '--btv-player': color })

// loads out of sight, where it takes no room
const waitingStyle: CSSProperties = { position: 'absolute', visibility: 'hidden' }

// a head's place on its disc, which is one em
function placeStyle(place: PortraitPicture['place']): CSSProperties | undefined {
  if (!place) {
    return undefined
  }

  return { left: `${place.x}em`, top: `${place.y}em`, width: `${place.width}em`, height: `${place.height}em` }
}

export type Face = { color: string; pictures: PortraitPicture[] }

type Outcome = 'loaded' | 'broken'

// a legend's portrait on a disc in a ring of the player's colour: the first of its pictures that loads, or the colour
// alone without one
export function Portrait({ color, pictures }: Face) {
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({})
  const usable = pictures.filter(({ url }) => outcomes[url] !== 'broken')
  const [wanted] = usable
  // one that is there stays until the one before it has loaded, so the disc never empties between two
  const shown = usable.find(({ url }) => outcomes[url] === 'loaded') ?? wanted
  const drawn = usable.filter((picture) => picture === shown || picture === wanted)
  const tell = (url: string, outcome: Outcome) => setOutcomes((told) => ({ ...told, [url]: outcome }))

  // each picture is an element of its own, so one is never seen in the place of the last
  const images = drawn.map((picture) => (
    <img
      key={picture.url}
      src={picture.url}
      alt=""
      decoding="sync"
      style={picture === shown ? placeStyle(picture.place) : waitingStyle}
      onLoad={() => tell(picture.url, 'loaded')}
      onError={() => tell(picture.url, 'broken')}
    />
  ))

  return (
    <span className="btv-hud-portrait" data-head={shown?.place ? true : undefined} style={playerStyle(color)}>
      {images}
    </span>
  )
}
