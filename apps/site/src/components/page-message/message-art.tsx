import type { CSSProperties } from 'react'

// pictures the site shows outside a match are on the art host, named by what is in them
const siteArt = 'https://art.brawltome.app/site'

// a pose from one of the game's emotes, drawn from its files. sizes are in em, at the size shown on a wide screen.
// the shift moves a pose to the right, for one whose weight isn't in the middle of its file
type Emote = { file: string; width: number; height: number; shift: number }

const emotes = {
  // the RIP emote: Ulgrim lies flat, a flower in his hands. head and beard are on the left, thin legs on the right
  rip: { file: 'ulgrim-rip-c21cb11e34a351b3.webp', width: 10.4375, height: 6.875, shift: 0.6 },
  // the Telescope emote: Ulgrim looks through one
  telescope: { file: 'ulgrim-telescope-c432c54000477cca.webp', width: 18.4375, height: 15.5625, shift: 0 },
} satisfies Record<string, Emote>

export type EmoteName = keyof typeof emotes

const tallestHeight = Math.max(...Object.values(emotes).map((emote) => emote.height))

// the room a page keeps for its picture, set on the page so its place can count with it. a wide screen keeps the
// room of the page's own pose, the tallest one when it shows several in turn. a phone keeps the tallest of all
export function pictureRoom(tallest: EmoteName): CSSProperties {
  return { '--picture-room': emotes[tallest].height, '--tallest-picture-room': tallestHeight }
}

// a background and not an img: an art host that is down as well leaves the room empty, without a broken picture
// mark. a pose stands on the bottom of its room, so the words under it stay where they are with or without the
// picture. the font size is the scale of every pose, a little smaller on a phone
export function EmotePicture({ name }: { name: EmoteName }) {
  const { file, width, height, shift } = emotes[name]

  const box = {
    backgroundImage: `url(${siteArt}/${file})`,
    width: `${width}em`,
    height: `${height}em`,
    translate: `${shift}em`,
  }

  return (
    <div
      aria-hidden
      className="flex h-[calc(var(--tallest-picture-room)*1em)] items-end text-[0.8rem] sm:h-[calc(var(--picture-room)*1em)] sm:text-base"
    >
      <div style={box} className="bg-contain bg-no-repeat" />
    </div>
  )
}
