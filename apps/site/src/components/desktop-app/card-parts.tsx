import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { rankBanner } from '../player/player-format'

// the parts of the app's cards and window, with the sizes of apps/desktop/ui/overlay/overlay.css. every size is in
// the app's own pixels: --u is one of them on this page, and a card is 392 wide
export const u = (pixels: number) => `calc(${pixels}*var(--u))`

export const bannerStyle =
  'animate-[banner-unroll_420ms_cubic-bezier(0.2,0.8,0.2,1)_both] drop-shadow-[0_4px_8px_rgb(0_0_0/0.55)] motion-reduce:animate-none'

// a pennant without a rank, as long as the longest banner
const emptyBannerStyle = 'aspect-[190/326] bg-raised/80 [mask:url(/images/banners/Diamond.png)_top/100%_auto_no-repeat]'

// the banner hangs on the side of the card that faces the nearest edge of the screen: the right one, or the left
// one inside an element marked data-banner="left". it shares the panel's grid cell, so one longer than the panel
// makes the card longer
const bannerSide =
  'z-1 col-start-1 row-start-1 mx-[calc(10*var(--u))] w-[calc(96*var(--u))] self-start justify-self-end [[data-banner=left]_&]:justify-self-start'

const bannerRoom = 'pr-[calc(114*var(--u))] [[data-banner=left]_&]:pr-0 [[data-banner=left]_&]:pl-[calc(114*var(--u))]'

type CardProps = {
  // null while the app doesn't know the rank yet
  tier: string | null
  // a new one lets the banner roll down again
  bannerKey: string
  children: ReactNode
}

export function Card({ tier, bannerKey, children }: CardProps) {
  return (
    <div className="grid text-left text-text" style={{ width: u(392) }}>
      <div
        className={`col-start-1 row-start-1 min-w-0 self-start overflow-hidden border-line/90 bg-ink/90 ${bannerRoom}`}
        style={{ borderWidth: u(1), borderRadius: u(10) }}
      >
        {children}
      </div>
      {tier === null ? (
        <span className={`${emptyBannerStyle} ${bannerSide}`} />
      ) : (
        <img key={bannerKey} src={rankBanner(tier)} alt="" className={`${bannerStyle} ${bannerSide}`} />
      )}
    </div>
  )
}

const portraitSizes = {
  large: { size: 52, border: 2, radius: 10 },
  small: { size: 40, border: 2, radius: 9 },
  pair: { size: 30, border: 2, radius: 7 },
  row: { size: 30, border: 1, radius: 6 },
} as const

type PortraitProps = { legend: string | null; size: keyof typeof portraitSizes; className?: string }

export function Portrait({ legend, size, className = '' }: PortraitProps) {
  const { size: side, border, radius } = portraitSizes[size]

  return (
    <img
      src={legendAvatarUrl(legend)}
      alt=""
      className={`shrink-0 border-line bg-raised object-cover object-top ${className}`}
      style={{ width: u(side), height: u(side), borderWidth: u(border), borderRadius: u(radius) }}
    />
  )
}

export function Dot() {
  return (
    <span className="opacity-50" style={{ marginInline: u(6) }}>
      ·
    </span>
  )
}

export function Name({ children }: { children: ReactNode }) {
  return (
    <span className="block truncate font-bold text-strong" style={{ fontSize: u(17), lineHeight: u(22) }}>
      {children}
    </span>
  )
}

// one line under a name. it keeps its height when empty, so a card doesn't grow when the line arrives
export function Sub({ children }: { children?: ReactNode }) {
  return (
    <span
      className="block font-semibold whitespace-nowrap text-soft [&_b]:font-extrabold [&_b]:text-strong [&_b]:tabular-nums"
      style={{ minHeight: u(18), marginTop: u(2), fontSize: u(13), lineHeight: u(18) }}
    >
      {children}
    </span>
  )
}

export function Figures({ children, isResult = false }: { children: ReactNode; isResult?: boolean }) {
  return (
    <span
      className="flex items-end border-t border-line/60 whitespace-nowrap"
      style={{ gap: u(14), padding: isResult ? `${u(7)} ${u(14)} ${u(9)}` : `${u(9)} ${u(14)} ${u(11)}` }}
    >
      {children}
    </span>
  )
}

// the small capitals of the app's own labels, under a number
export function StatLabel({ children }: { children: ReactNode }) {
  return (
    <span
      className="truncate font-bold tracking-[0.06em] text-soft/75 uppercase"
      style={{ fontSize: u(10), lineHeight: u(12) }}
    >
      {children}
    </span>
  )
}

const outcomes = {
  won: { word: 'Won', colour: 'text-record-win' },
  lost: { word: 'Lost', colour: 'text-record-loss' },
} as const

export function Outcome({ isWin }: { isWin: boolean }) {
  const { word, colour } = outcomes[isWin ? 'won' : 'lost']

  return (
    <span
      className={`shrink-0 font-black tracking-[0.04em] uppercase ${colour}`}
      style={{ fontSize: u(19), lineHeight: u(22) }}
    >
      {word}
    </span>
  )
}

type StatProps = { label: string; isSecond?: boolean; children: ReactNode }

export function Stat({ label, isSecond = false, children }: StatProps) {
  return (
    <span
      className={`flex min-w-0 flex-col ${isSecond ? 'border-l border-line/60' : ''}`}
      style={{ gap: u(4), paddingLeft: isSecond ? u(14) : undefined }}
    >
      <span
        className="flex items-baseline font-extrabold whitespace-nowrap tabular-nums"
        style={{ fontSize: u(19), lineHeight: u(22), minHeight: u(30) }}
      >
        {children}
      </span>
      <StatLabel>{label}</StatLabel>
    </span>
  )
}

export function Elo({ children }: { children: ReactNode }) {
  return (
    <span className="font-black tracking-[-0.02em] text-strong" style={{ fontSize: u(28), lineHeight: u(30) }}>
      {children}
    </span>
  )
}

export function Peak({ rating }: { rating: number }) {
  return (
    <span className="font-bold text-soft/80" style={{ marginLeft: u(5), fontSize: u(16) }}>
      / {rating}
    </span>
  )
}

// stands in for a figure that is still on its way
export function Waiting({ width, height, className = '' }: { width: number; height: number; className?: string }) {
  return (
    <span
      className={`inline-block animate-pulse bg-raised/70 motion-reduce:animate-none ${className}`}
      style={{ width: u(width), height: u(height), borderRadius: u(4) }}
    />
  )
}

export function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="ml-auto animate-[spin_0.8s_linear_infinite] self-center rounded-full border-white/14 border-t-white/65 motion-reduce:animate-none"
      style={{ width: u(22), height: u(22), borderWidth: u(2.5) }}
    />
  )
}

const changeColours = { up: 'text-record-win', down: 'text-record-loss' } as const

// a minus sign, not a hyphen, so a loss lines up with a gain
export function signedChange(change: number): string {
  return change < 0 ? `−${Math.abs(change)}` : `+${change}`
}

export function Change({ change, size }: { change: number; size: number }) {
  return (
    <span
      className={`font-extrabold tabular-nums ${changeColours[change < 0 ? 'down' : 'up']}`}
      style={{ marginLeft: u(6), fontSize: u(size) }}
    >
      {signedChange(change)}
    </span>
  )
}
