import type { StageArt } from '@brawltome/contracts'

// a piece is its image drawn from its corner, then turned about that corner; a negative width or height mirrors it

type Drawing = { width: number; height: number }

export type ArtBox = { x: number; y: number; width: number; height: number; transform: string }

function isMirrored(piece: StageArt): boolean {
  return piece.width < 0 || piece.height < 0
}

// an svg image treats a negative width or height as unset, so a mirrored piece gets the unsigned size and a flip
function flipAbout(x: number, y: number, piece: StageArt): string {
  const scaleX = piece.width < 0 ? -1 : 1
  const scaleY = piece.height < 0 ? -1 : 1

  return `translate(${x} ${y}) scale(${scaleX} ${scaleY}) translate(${-x} ${-y})`
}

// the flip comes before the turn, as the game scales a piece and then turns it
export function artBoxOf(piece: StageArt, drawing: Drawing): ArtBox {
  const x = piece.x * drawing.width
  const y = piece.y * drawing.height
  const turn = `rotate(${piece.rotation} ${x} ${y})`

  return {
    x,
    y,
    width: Math.abs(piece.width) * drawing.width,
    height: Math.abs(piece.height) * drawing.height,
    transform: isMirrored(piece) ? `${turn} ${flipAbout(x, y, piece)}` : turn,
  }
}
