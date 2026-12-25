import type { SummaryPlayer } from '@brawltome/contracts'
import { memo, useMemo } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour } from '../../match-styles'
import { leadEvidence } from '../../review/moment-text'
import type { StoryHit, StoryMoment } from '../match-story'
import { saidHitsOf } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { momentPictureOf } from '../replay/moment-picture'
import { StillPicture } from '../replay/StillPicture'
import { MoveChips } from './MoveChips'

type MomentRowProps = {
  moment: StoryMoment
  players: SummaryPlayer[]
  replay: MatchReplay | null
  isCurrent: boolean
  // how many of its hits have landed, for the one being played
  landed: number | null
  // one that took a stock always has its picture
  hasPicture: boolean
  // says what the player who was hit had just done
  hasBeginning: boolean
  // the hits that were searched for
  isHit: ((hit: StoryHit) => boolean) | null
  // null on a match without a replay, where the row only says what happened
  onPlay: ((moment: StoryMoment) => void) | null
}

// what a screen reader says for the row
export function momentLabel(moment: StoryMoment, players: SummaryPlayer[]): string {
  const { attacker, victim, ko, damage } = moment
  const nameOf = (slot: number | null) => players.find((player) => player.slot === slot)?.name ?? ''
  const start = momentClock(moment.startMs)

  if (ko && attacker === null) {
    return `${start}, ${nameOf(victim)} falls out at ${formatDamage(ko.damage)}`
  }

  const codes = saidHitsOf(moment).map((hit) => hit.code)
  const moves = codes.length > 0 ? `: ${codes.join(', ')}` : ''

  if (ko && moment.hits.length === 0) {
    return `${start}, ${nameOf(attacker)} knocks out ${nameOf(victim)}${moves}, at ${formatDamage(ko.damage)}`
  }

  return `${start}, ${nameOf(attacker)} hits ${nameOf(victim)}${moves}, ${formatDamage(damage)}${ko ? ', KO' : ''}`
}

function MomentPicture({ moment, replay }: { moment: StoryMoment; replay: MatchReplay | null }) {
  const picture = useMemo(() => (replay ? momentPictureOf(replay, moment) : () => null), [replay, moment])
  const label = moment.ko ? `KO at ${formatDamage(moment.ko.damage)}` : `The ${saidHitsOf(moment)[0]?.code ?? 'hit'}`

  return <StillPicture picture={picture} label={label} className="mb-1.5 h-36 max-lg:h-32" />
}

// with more than two players it says who it is about
function Beginning({ moment, players }: Pick<MomentRowProps, 'moment' | 'players'>) {
  const evidence = leadEvidence(moment.lead)
  const victim = players.length > 2 ? players.find((player) => player.slot === moment.victim) : undefined

  return (
    <span className="mt-0.5 flex h-5 items-center gap-1.5 text-xs text-soft">
      {victim && evidence ? (
        <LegendMark player={victim} slot={victim.slot} className="size-3.5 rounded-sm" isDecorative />
      ) : null}
      <span className="truncate">{evidence}</span>
    </span>
  )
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

// an opening as its moves and its damage; one that took a stock has its picture over it
export const MomentRow = memo(function MomentRow(props: MomentRowProps) {
  const { moment, players, isCurrent, landed, onPlay } = props
  const isPictured = props.hasPicture || moment.ko !== null
  const actor = players.find((player) => player.slot === (moment.attacker ?? moment.victim))
  const room = `block w-full rounded-md px-2 text-left ${isPictured ? 'py-2 not-first:lg:mt-2' : 'py-1.5'}`

  const said = (
    <>
      {isPictured ? <MomentPicture moment={moment} replay={props.replay} /> : null}
      <span className="flex items-start gap-2.5">
        <span
          className={`w-8 shrink-0 text-xs leading-6 tabular-nums ${isCurrent ? 'font-semibold text-strong' : 'text-soft'}`}
        >
          {momentClock(moment.startMs)}
        </span>
        {actor ? <LegendMark player={actor} slot={actor.slot} className="mt-0.5 size-5 rounded" isDecorative /> : null}
        <span className="min-w-0 flex-1">
          <MoveChips
            hits={saidHitsOf(moment)}
            attacker={moment.attacker}
            landed={moment.hits.length > 0 ? landed : null}
            isHit={props.isHit ?? undefined}
          />
          {props.hasBeginning && !props.hasPicture ? <Beginning moment={moment} players={players} /> : null}
        </span>
        <span className="flex h-6 items-center">
          {moment.ko ? (
            <KoDamage koDamage={moment.ko.damage} />
          ) : (
            <span className="text-sm font-bold text-strong tabular-nums">{formatDamage(moment.damage)}</span>
          )}
        </span>
      </span>
      {/* a card is too narrow for it beside the time */}
      {props.hasBeginning && props.hasPicture ? <Beginning moment={moment} players={players} /> : null}
    </>
  )

  if (!onPlay) {
    return (
      <div role="group" aria-label={momentLabel(moment, players)} className={room}>
        {said}
      </div>
    )
  }

  return (
    <button
      type="button"
      data-moment={moment.index}
      aria-current={isCurrent}
      title={isCurrent ? 'Watch it again (R)' : undefined}
      aria-label={momentLabel(moment, players)}
      onClick={() => onPlay(moment)}
      className={`cursor-pointer transition-colors ${room} ${isCurrent ? 'bg-white/[0.09]' : 'hover:bg-white/[0.05]'}`}
    >
      {said}
    </button>
  )
})
