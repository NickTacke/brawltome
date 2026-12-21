import type { SummaryPlayer } from '@brawltome/contracts'
import { memo } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour } from '../../match-styles'
import type { StoryHit, StoryMoment } from '../match-story'
import { killingHitsOf } from '../match-story'
import { MoveChips } from './MoveChips'

type MomentRowProps = {
  moment: StoryMoment
  players: SummaryPlayer[]
  isCurrent: boolean
  // how many of its hits have landed, for the one being played
  landed: number | null
  onPlay: (moment: StoryMoment) => void
}

function hitsOf({ hits, ko }: StoryMoment): StoryHit[] {
  return hits.length > 0 || !ko ? hits : killingHitsOf(ko)
}

// what a screen reader says for the row
export function momentLabel(moment: StoryMoment, players: SummaryPlayer[]): string {
  const { attacker, victim, ko, damage } = moment
  const nameOf = (slot: number | null) => players.find((player) => player.slot === slot)?.name ?? ''
  const start = momentClock(moment.startMs)

  if (ko && attacker === null) {
    return `${start}, ${nameOf(victim)} falls out at ${formatDamage(ko.damage)}`
  }

  const codes = hitsOf(moment).map((hit) => hit.code)
  const moves = codes.length > 0 ? `: ${codes.join(', ')}` : ''

  if (ko && moment.hits.length === 0) {
    return `${start}, ${nameOf(attacker)} knocks out ${nameOf(victim)}${moves}, at ${formatDamage(ko.damage)}`
  }

  return `${start}, ${nameOf(attacker)} hits ${nameOf(victim)}${moves}, ${formatDamage(damage)}${ko ? ', KO' : ''}`
}

function KoDamage({ koDamage }: { koDamage: number }) {
  return (
    <span className="flex shrink-0 items-baseline gap-1.5 leading-none">
      <span className="text-[0.8125rem] font-bold text-strong">KO</span>
      <span className="text-lg font-bold tabular-nums" style={{ color: damageTextColour(koDamage) }}>
        {formatDamage(koDamage)}
      </span>
    </span>
  )
}

// an opening as its moves and its damage, or the damage they went out at
export const MomentRow = memo(function MomentRow({ moment, players, isCurrent, landed, onPlay }: MomentRowProps) {
  const actor = players.find((player) => player.slot === (moment.attacker ?? moment.victim))

  return (
    <button
      type="button"
      data-moment={moment.index}
      aria-current={isCurrent}
      aria-label={momentLabel(moment, players)}
      onClick={() => onPlay(moment)}
      className={`block w-full cursor-pointer rounded-md px-2 py-1.5 text-left transition-colors ${isCurrent ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'}`}
    >
      <span className="flex items-start gap-2.5">
        <span
          className={`w-8 shrink-0 text-xs leading-6 tabular-nums ${isCurrent ? 'font-semibold text-strong' : 'text-soft'}`}
        >
          {momentClock(moment.startMs)}
        </span>
        {actor ? <LegendMark player={actor} slot={actor.slot} className="mt-0.5 size-5 rounded" isDecorative /> : null}
        <span className="min-w-0 flex-1">
          <MoveChips hits={hitsOf(moment)} attacker={moment.attacker} landed={moment.hits.length > 0 ? landed : null} />
        </span>
        <span className="flex h-6 items-center">
          {moment.ko ? (
            <KoDamage koDamage={moment.ko.damage} />
          ) : (
            <span className="text-sm font-bold text-strong tabular-nums">{formatDamage(moment.damage)}</span>
          )}
        </span>
      </span>
    </button>
  )
})
