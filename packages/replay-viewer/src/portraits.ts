// which pictures a player's portrait in the corner and in the KO line can show, the one to show first
import type { Rect } from '@brawltome/replay-core'
import type { Match } from './match'
import type { Overlays } from './overlays'

// one picture of a head, as the match's art has it. the place is where it goes on its disc, in the disc's diameters from
// its top left corner: it stands out over the disc, as in the game
export type HeadPicture = { url: string } & Rect

// a player's head as they play the match, and its other faces where it has them
export type Head = HeadPicture & { ko?: HeadPicture; victory?: HeadPicture }

export type FaceName = 'idle' | 'ko' | 'victory'

// a picture without a place is cut round
export type PortraitPicture = { url: string; place?: Rect }

function onDisc({ url, x, y, width, height }: HeadPicture): PortraitPicture {
  return { url, place: { x, y, width, height } }
}

// the usual face stands in for one the head doesn't have, or that doesn't load
function facesOf(head: Head, face: FaceName): PortraitPicture[] {
  const asked = face === 'idle' ? undefined : head[face]

  return asked ? [onDisc(asked), onDisc(head)] : [onDisc(head)]
}

// the faces the corner and the KO line can come to
function facesIn({ hud, knockouts }: Overlays): FaceName[] {
  return [
    ...(hud ? (['idle'] as const) : []),
    ...(hud || knockouts ? (['ko'] as const) : []),
    ...(knockouts ? (['victory'] as const) : []),
  ]
}

// headUrlsOf is every face that can come to show, to load it before it does. a picture of the page's own hides a head
export function headUrlsOf(match: Match, overlays: Overlays): string[] {
  const heads = [...match.heads].flatMap(([slot, head]) => (match.portraits.has(slot) ? [] : [head]))

  const urls = heads.flatMap((head) =>
    facesIn(overlays).map((face) => (face === 'idle' ? head : (head[face] ?? head)).url),
  )

  return [...new Set(urls)]
}

// picturesOf lists the page's own portrait, the match's head and the picture of the player's tile, as far as there are
// any. the next stands in for one that doesn't load
export function picturesOf(match: Match, slot: number, face: FaceName): PortraitPicture[] {
  const portraitUrl = match.portraits.get(slot)
  const head = match.heads.get(slot)
  const tileUrl = match.tilePictures.get(slot)

  return [
    ...(portraitUrl === undefined ? [] : [{ url: portraitUrl }]),
    ...(head ? facesOf(head, face) : []),
    ...(tileUrl === undefined ? [] : [{ url: tileUrl }]),
  ]
}
