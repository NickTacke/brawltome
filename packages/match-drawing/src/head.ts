import type { Rect } from '@brawltome/replay-core'

// one picture of a head, as the match's art has it. the place is where it goes on its disc, in the disc's diameters from
// its top left corner: it stands out over the disc, as in the game
export type HeadPicture = { url: string } & Rect

// a player's head as they play the match, and its other faces where it has them
export type Head = HeadPicture & { ko?: HeadPicture; victory?: HeadPicture }
