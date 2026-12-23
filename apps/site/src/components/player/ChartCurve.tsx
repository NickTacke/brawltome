import { useId } from 'react'
import type { ToY } from './ChartGuides'
import { ratingBands } from './player-format'

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value))
}

// hard stops, so the line changes colour exactly where it crosses into a tier
function TierGradient({ id, toY, high }: { id: string; toY: ToY; high: number }) {
  const stops = ratingBands.flatMap((band, index) => {
    const upperRating = ratingBands[index - 1]?.rating ?? Number.POSITIVE_INFINITY
    const start = upperRating > high ? 0 : clampPercent(toY(upperRating))
    const end = band.rating === 0 ? 100 : clampPercent(toY(band.rating))

    return [
      { key: `${band.name}-top`, offset: start, colour: band.colour },
      { key: `${band.name}-bottom`, offset: end, colour: band.colour },
    ]
  })

  return (
    <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
      {stops.map(({ key, offset, colour }) => (
        <stop key={key} offset={`${offset}%`} stopColor={colour} />
      ))}
    </linearGradient>
  )
}

type ChartCurveProps = {
  path: string
  toY: ToY
  high: number
  // the part of the line a match in the list beside it covers, from 0 to 1
  lit: { from: number; to: number } | null
}

export function ChartCurve({ path, toY, high, lit }: ChartCurveProps) {
  const id = `tier-${useId().replaceAll(/[^a-zA-Z0-9]/g, '')}`
  const stroke = {
    d: path,
    fill: 'none',
    stroke: `url(#${id})`,
    strokeWidth: '0.15625rem',
    vectorEffect: 'non-scaling-stroke',
    strokeLinejoin: 'round',
  } as const

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <TierGradient id={id} toY={toY} high={high} />
        <linearGradient id={`${id}-fade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0.3" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id={`${id}-mask`} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
          <rect width="100" height="100" fill={`url(#${id}-fade)`} />
        </mask>
        <clipPath id={`${id}-lit`}>
          <rect x={(lit?.from ?? 0) * 100} y="-5" width={((lit?.to ?? 0) - (lit?.from ?? 0)) * 100} height="110" />
        </clipPath>
      </defs>
      <path d={`${path} L 100 100 L 0 100 Z`} fill={`url(#${id})`} mask={`url(#${id}-mask)`} />
      <path
        {...stroke}
        className={`transition-opacity duration-150 motion-reduce:transition-none ${lit ? 'opacity-30' : ''}`}
      />
      {lit && <path {...stroke} strokeWidth="0.21875rem" clipPath={`url(#${id}-lit)`} />}
    </svg>
  )
}
