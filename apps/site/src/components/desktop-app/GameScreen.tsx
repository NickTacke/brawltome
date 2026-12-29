import type { CSSProperties, ReactNode } from 'react'
import type { Spot } from './spots'
import { thirdsOf } from './spots'

// the game's screen is --w wide: as much wider than its frame as --zoom says, and never too small to fill it. on
// a 1920 wide screen the app draws its cards at three quarters of their size, 24 from the edges
const screenSize =
  'h-(--h) w-(--w) [--edge:calc(var(--w)*24/1920)] [--h:calc(var(--w)*9/16)] [--u:calc(var(--w)/1920*0.75)] [--w:max(calc(100cqw*var(--zoom)),calc(100cqh*16/9))]'

// the frame shows the part of the screen the cards are in: --pan-x and --pan-y run from 0, its left and top, to 1
const screenPan =
  'translate-x-[calc((100cqw-var(--w))*var(--pan-x))] translate-y-[calc((100cqh-var(--h))*var(--pan-y))] transition-[translate] duration-700 ease-out motion-reduce:transition-none'

const across = [
  { left: 'var(--edge)' },
  { left: '50%', translate: '-50%' },
  { right: 'var(--edge)' },
] satisfies CSSProperties[]

const down = [{ top: 'var(--edge)' }, { top: '50%' }, { bottom: 'var(--edge)' }] satisfies CSSProperties[]

function placeOf(spot: Spot) {
  const { row, column } = thirdsOf(spot)
  const sideways = across[column] ?? {}
  // cards in the middle are centred on their panels, the banner hangs lower
  const lift = row === 1 ? '-50%' : '0%'

  return {
    pan: { '--pan-x': column / 2, '--pan-y': row / 2 } as CSSProperties,
    cards: { ...down[row], ...sideways, translate: `${sideways.translate ?? '0%'} ${lift}` },
    banner: column === 2 ? 'right' : 'left',
  }
}

export type Shot = { key: string; picture: string; alt: string }

type GameScreenProps = {
  shots: Shot[]
  shownIndex: number
  spot: Spot
  // how far the frame is zoomed into the screen
  framing: string
  className?: string
  children: ReactNode
}

// the game's own screen with the app's cards on it, as large and where the app draws them. the frame crops the
// screen around the cards, so they stay readable on a page
export function GameScreen({ shots, shownIndex, spot, framing, className = '', children }: GameScreenProps) {
  const { pan, cards, banner } = placeOf(spot)

  return (
    <div className={`relative overflow-hidden rounded-control bg-raised [container-type:size] ${framing} ${className}`}>
      <div className={`absolute top-0 left-0 ${screenSize} ${screenPan}`} style={pan}>
        {shots.map(({ key, picture, alt }, index) => (
          <img
            key={key}
            src={picture}
            alt={index === shownIndex ? alt : ''}
            className={`absolute inset-0 size-full transition-opacity duration-300 motion-reduce:transition-none ${index === shownIndex ? '' : 'opacity-0'}`}
          />
        ))}
        <div data-banner={banner} className="absolute flex flex-col gap-[calc(8*var(--u))]" style={cards}>
          {children}
        </div>
      </div>
    </div>
  )
}
