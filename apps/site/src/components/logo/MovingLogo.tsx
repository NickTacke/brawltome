import { useRef } from 'react'
import { preload } from 'react-dom'
import { BookLines } from './BookLines'
import { LogoPaints, paintOf } from './LogoPaints'
import { logoFrameAt } from './logo-frame'
import { Sword } from './Sword'
import { useLogoMotion } from './use-logo-motion'

const bookImage = '/images/logo-book.webp'
const edge = { stroke: '#58e6d4', strokeLinejoin: 'round' } as const
// the server draws the logo at rest, and the movement starts from there
const atRest = logoFrameAt(0)

// the logo with its fire burning and its book floating. decorative, so it needs its name beside it
export function MovingLogo({ className }: { className: string }) {
  const logoRef = useRef<SVGSVGElement>(null)

  useLogoMotion(logoRef)
  preload(bookImage, { as: 'image', type: 'image/webp' })

  return (
    <svg ref={logoRef} viewBox="0 0 500 500" aria-hidden="true" className={`overflow-visible ${className}`}>
      <LogoPaints />
      <path data-logo="spark" d={atRest.spark} fill="#2fabb3" strokeWidth={3} {...edge} />
      <path data-logo="tail" d={atRest.tail} fill={paintOf('tail')} strokeWidth={3.4} {...edge} />
      <path data-logo="light" d={atRest.light} fill={paintOf('light')} strokeWidth={3} {...edge} />
      <path data-logo="fire" d={atRest.fire} fill={paintOf('fire')} strokeWidth={3.4} {...edge} />
      <g data-logo="book">
        <g data-logo="sword">
          <Sword />
        </g>
        <image x={68} y={192} width={370} height={198} href={bookImage} />
        <BookLines />
      </g>
    </svg>
  )
}
