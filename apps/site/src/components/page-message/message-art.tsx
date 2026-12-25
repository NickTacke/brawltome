// pictures the site shows outside a match are on the art host, named by what is in them
const siteArt = 'https://art.brawltome.app/site'

// a pose from one of the game's emotes, drawn from its files. sizes are in em, at the size shown on a wide screen
type Emote = { file: string; width: number; height: number }

const emotes = {
  // the RIP emote: Ulgrim lies flat, a flower in his hands
  rip: { file: 'ulgrim-rip-c21cb11e34a351b3.webp', width: 10.4375, height: 6.875 },
  // the Telescope emote: Ulgrim looks through one
  telescope: { file: 'ulgrim-telescope-c432c54000477cca.webp', width: 18.4375, height: 15.5625 },
} satisfies Record<string, Emote>

export type EmoteName = keyof typeof emotes

// a background and not an img: an art host that is down as well leaves the room empty, without a broken picture
// mark. every pose stands on the bottom of the same room, as high as the tallest one, so the words under it are at
// one height on every message page, with or without the picture. its font size is the scale of every pose, a
// little smaller on a phone
export function EmotePicture({ name }: { name: EmoteName }) {
  const { file, width, height } = emotes[name]

  const box = { backgroundImage: `url(${siteArt}/${file})`, width: `${width}em`, height: `${height}em` }

  return (
    <div aria-hidden className="flex h-[15.5625em] items-end text-[0.8rem] sm:text-base">
      <div style={box} className="bg-contain bg-no-repeat" />
    </div>
  )
}
