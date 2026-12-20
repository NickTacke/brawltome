import type { ReactNode } from 'react'
import { useState } from 'react'
import { legendPortraitPath, tierBannerPath } from './card-format'
import type { PlayerHead } from './overlay-view'

type LegendPortraitProps = { legend: string | null; isSmall?: boolean }

// a legend the app has no art for, or art that fails to load, shows the ? portrait instead
export function LegendPortrait({ legend, isSmall = false }: LegendPortraitProps) {
  const [hasFailed, setHasFailed] = useState(false)
  const path = legendPortraitPath(legend)
  const sizeClass = isSmall ? ' small' : ''

  if (path === null || hasFailed) {
    return <span className={`portrait unknown${sizeClass}`}>?</span>
  }

  return <img className={`portrait${sizeClass}`} src={path} alt="" onError={() => setHasFailed(true)} />
}

// without a tier the empty pennant keeps the card as wide as the one that replaces it
export function BannerSlot({ tier }: { tier: string | null }) {
  const path = tierBannerPath(tier)

  return (
    <span className="banner-slot">
      {path === null ? <span className="banner-empty" /> : <img className="banner" src={path} alt="" />}
    </span>
  )
}

type CardHeadProps = { name: string; legend: string | null; sub: ReactNode; isBusy: boolean }

export function CardHead({ name, legend, sub, isBusy }: CardHeadProps) {
  return (
    <span className="head">
      <LegendPortrait legend={legend} />
      <span className="who">
        <span className="name">{name}</span>
        <span className="sub">{sub}</span>
      </span>
      {isBusy && <Spinner />}
    </span>
  )
}

type ProfileHeadProps = {
  player: PlayerHead
  sub: ReactNode
  isBusy: boolean
  onOpenProfile: (brawlhallaId: number) => void
}

export function ProfileHead({ player, sub, isBusy, onOpenProfile }: ProfileHeadProps) {
  return (
    <button type="button" className="card-link" onClick={() => onOpenProfile(player.brawlhallaId)}>
      <CardHead name={player.name} legend={player.legend} sub={sub} isBusy={isBusy} />
    </button>
  )
}

export function Spinner() {
  return <span className="spinner" aria-hidden="true" />
}
