export type Box = { left: number; top: number; right: number; bottom: number }

export type FilmSpot = {
  // the side the player is on, which the film is exactly as wide as
  side: Box
  // every panel of the board together
  board: Box
  // the player's own panel, which the film never covers
  panel: Box
}

type Screen = { width: number; height: number }

export type FilmPlace = { left: number; top: number; width: number; pictureHeight: number }

const gap = 10
const edge = 8

// the picture's width to its height: with room, as low as it still reads well, and the lowest it goes
const shapes = { roomy: 2, low: 3, lowest: 4.5 }

// room for the film above or under something, and where the film's top is when it stands there
type Room = { height: number; topOf: (filmHeight: number) => number }

function within(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(high, low))
}

function roomOver(top: number): Room {
  return { height: top - gap - edge, topOf: (filmHeight) => top - gap - filmHeight }
}

// under the board first, so no player is covered and the film stays where it is from one part to the next. then over
// the board, and in a window with room for neither right under or over the player's own panel
function roomsOf({ board, panel }: FilmSpot, screenHeight: number): Room[] {
  const under = (bottom: number): Room => ({ height: screenHeight - edge - gap - bottom, topOf: () => bottom + gap })

  return [under(board.bottom), roomOver(board.top), under(panel.bottom), roomOver(panel.top)]
}

function pickRoom(rooms: Room[], heightAt: (shape: number) => number): Room | null {
  const [underBoard] = rooms
  const holds = (shape: number) => rooms.find((room) => room.height >= heightAt(shape))
  const roomiest = rooms.toSorted((left, right) => right.height - left.height)[0]

  if (underBoard && underBoard.height >= heightAt(shapes.low)) {
    return underBoard
  }

  return holds(shapes.roomy) ?? holds(shapes.low) ?? holds(shapes.lowest) ?? roomiest ?? null
}

// where the film goes in the window and how high its picture is. in a window too low for it the picture's height
// gives way first, then the place under the board, and it never runs off the window. a film without a picture is its
// strip alone
export function placeFilm(spot: FilmSpot, strip: { height: number; hasPicture: boolean }, screen: Screen): FilmPlace {
  const width = Math.min(spot.side.right - spot.side.left, screen.width - edge * 2)
  const left = within(spot.side.left, edge, screen.width - edge - width)
  const heightAt = (shape: number) => strip.height + (strip.hasPicture ? width / shape : 0)
  const room = pickRoom(roomsOf(spot, screen.height), heightAt)
  const filmHeight = within(room?.height ?? 0, heightAt(shapes.lowest), heightAt(shapes.roomy))
  const top = within(room?.topOf(filmHeight) ?? edge, edge, screen.height - edge - filmHeight)

  return { left, top, width, pictureHeight: filmHeight - strip.height }
}

type Point = { x: number; y: number }

// room beside the film that still counts as heading for it
const aimSlack = 48

// true while the pointer's last move points at the film, so the parts it crosses on its way open nothing
export function isHeadingFor(panel: Box, from: Point, to: Point): boolean {
  const moveY = to.y - from.y
  const edgeY = to.y < panel.top ? panel.top : panel.bottom
  const isInside = to.y >= panel.top && to.y <= panel.bottom

  if (isInside || moveY === 0) {
    return false
  }

  const steps = (edgeY - to.y) / moveY
  const reachedX = to.x + (to.x - from.x) * steps

  return steps > 0 && reachedX >= panel.left - aimSlack && reachedX <= panel.right + aimSlack
}
