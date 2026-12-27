import type { CSSProperties } from 'react'
import type { DodgeSide } from './dodge-parts'
import { capitalised, countPart, sideWords } from './dodge-parts'
import { isAbout, PunishedFigure } from './PunishedFigure'
import type { RingRead } from './RingChart'
import { ringFrame } from './ring-geometry'
import { acrossOf, downOf, unitsOf } from './ring-place'
import type { SidePlace, WordsRoom } from './side-place'
import { narrowWords, placeSide, wideWords } from './side-place'
import type { WaysProps } from './ways-props'
import { countSaid } from './ways-props'

const { size, middle } = ringFrame

// the words in the drawing grow and shrink with it, down to what can still be read
const nameSize = { fontSize: 'max(0.6875rem, 3cqw)' }
const figureSize = { fontSize: 'max(1rem, 4.4cqw)' }

// where the words of a side stand in the drawing. beside their pieces they are set against them, over or under
// them they end where the room does
function placeStyle(side: DodgeSide, place: SidePlace): CSSProperties {
  const isAway = side === 'away'
  const nearX = isAway ? middle.x - place.out : middle.x + place.out
  // the edge of the words that is nearest to the middle of the ring
  const across = isAway ? { right: acrossOf(size.width - nearX) } : { left: acrossOf(nearX) }

  if (place.at === 'beside') {
    return { ...across, top: downOf(middle.y), translate: '0 -50%' }
  }

  return place.at === 'over'
    ? { ...across, bottom: downOf(size.height - (middle.y - place.up)) }
    : { ...across, top: downOf(middle.y + place.down) }
}

type SideWordsProps = Pick<WaysProps, 'dodges' | 'who' | 'slot' | 'lit' | 'kept' | 'partPropsOf'> & {
  side: DodgeSide
  ring: RingRead
  words: WordsRoom
}

// a side's words stand in the drawing twice, placed for a wide and for a small one, and the drawing's own width
// shows the one that fits
const shownWhen = new Map<WordsRoom, string>([
  [wideWords, 'flex @max-[410px]:hidden'],
  [narrowWords, 'hidden @max-[410px]:flex'],
])

const sideLook =
  'absolute flex-col gap-[0.6cqw] rounded-lg transition-opacity duration-100 enabled:cursor-pointer focus-visible:outline-2 focus-visible:outline-strong'

// a side in whole words with what was punished of its three ways, right next to them. pointing at it plays its
// dodges, and its three pieces light up together
export function SideWords({ side, dodges, who, slot, lit, kept, partPropsOf, ring, words }: SideWordsProps) {
  const count = countPart(side, dodges)
  const isEmpty = count.dodges.length === 0
  const place = placeSide(ring.frame, ring.layout, ring.pieces, side, words)
  // beside the pieces the words are set against them, else against the end of the room
  const isSetLeft = (side === 'towards') === (place.at === 'beside')

  return (
    <button
      type="button"
      data-heading={side}
      data-at={place.at}
      disabled={isEmpty}
      aria-pressed={kept === side}
      aria-label={`${capitalised(sideWords(side, who))}: ${countSaid(count)}`}
      className={`${sideLook} ${shownWhen.get(words)} ${isSetLeft ? 'items-start text-left' : 'items-end text-right'} ${isAbout(side, lit) ? '' : 'opacity-35'}`}
      style={{ ...placeStyle(side, place), width: unitsOf(words.wide) }}
      {...(isEmpty ? {} : partPropsOf(side))}
    >
      <span
        className={`leading-tight font-bold text-balance ${isEmpty ? 'text-soft' : 'text-strong'}`}
        style={nameSize}
      >
        {capitalised(sideWords(side, who))}
      </span>
      <span className="leading-tight font-bold tracking-tight" style={figureSize}>
        <PunishedFigure count={count} slot={slot} />
      </span>
    </button>
  )
}
