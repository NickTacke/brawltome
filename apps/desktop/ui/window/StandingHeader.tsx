import { BannerSlot } from '../overlay/CardHead'
import { signedChange } from '../overlay/post-match'
import type { AppStatus } from './app-status'
import type { TodayResults } from './standing-format'
import { ownRankText, ownTier, todayResults, waitingText } from './standing-format'

type StandingHeaderProps = { status: AppStatus; nowMs: number }

// the game's memory fills it in the first ranked 1v1
export function StandingHeader({ status, nowMs }: StandingHeaderProps) {
  const { you } = status

  if (you === null) {
    return <WaitingHeader status={status} />
  }

  const today = todayResults(you.recentResults, nowMs)

  return (
    <section className="standing">
      <BannerSlot tier={ownTier(you)} />
      <span className="standing-name">{you.name}</span>
      <span className="standing-sub">
        {ownRankText(you)}
        <span className="dot">·</span>1v1
      </span>
      <span className="standing-figure">
        <span className="elo">{you.rating}</span>
        <span className="figure-label">Elo</span>
      </span>
      {today !== null && <TodayLine today={today} />}
    </section>
  )
}

function WaitingHeader({ status }: { status: AppStatus }) {
  const { title, hint } = waitingText(status)

  return (
    <section className="standing is-waiting">
      <BannerSlot tier={null} />
      <span className="standing-name">{title}</span>
      <span className="standing-sub">{hint}</span>
      <span className="standing-figure">
        <span className="elo">— / —</span>
      </span>
    </section>
  )
}

function TodayLine({ today }: { today: TodayResults }) {
  const changeClass = today.ratingChange < 0 ? 'down' : 'up'

  return (
    <span className="today">
      Today<span className="dot">·</span>
      <span className="won">{today.wins}W</span> <span className="lost">{today.losses}L</span>
      <span className="dot">·</span>
      <span className={`today-change ${changeClass}`}>{signedChange(today.ratingChange)}</span>
    </span>
  )
}
