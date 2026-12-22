import { smallCaps } from '../../../player/player-styles'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour } from '../../match-styles'
import type { MatchStory } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { Clip } from './clip'

type ClipCaptionProps = {
  clip: Clip
  story: MatchStory
  landed: number
  // which of the mark's clips it is, when there are more
  place: string | null
}

function KoAt({ damage }: { damage: number }) {
  return (
    <span className="flex items-baseline gap-1 font-bold tabular-nums">
      <span className={`text-strong ${smallCaps}`}>KO</span>
      <span style={{ color: damageTextColour(damage) }}>{formatDamage(damage)}</span>
    </span>
  )
}

// who hit whom, when, with what and for how much
export function ClipCaption({ clip, story, landed, place }: ClipCaptionProps) {
  const shown = clip.slots.flatMap((slot) => story.players.find((player) => player.slot === slot) ?? [])

  return (
    <div className="px-3 pt-2 pb-2.5">
      <div className="flex h-6 items-center gap-2">
        {shown.map((player) => (
          <LegendMark key={player.slot} player={player} slot={player.slot} className="size-5 rounded" />
        ))}
        <span className="text-[0.8125rem] text-soft tabular-nums">{momentClock(clip.startMs)}</span>
        {place ? <span className="text-[0.8125rem] text-soft tabular-nums">{place}</span> : null}
        <span className="ml-auto flex items-baseline gap-3">
          {clip.ko ? <KoAt damage={clip.ko.damage} /> : null}
          {clip.damage > 0 && !clip.ko ? (
            <span className="text-lg leading-none font-bold text-strong tabular-nums">{formatDamage(clip.damage)}</span>
          ) : null}
        </span>
      </div>
      <div className="mt-1.5 h-6 overflow-hidden">
        {clip.label ? (
          <span className="text-sm leading-6 font-semibold text-text">{clip.label}</span>
        ) : (
          <MoveChips hits={clip.hits} attacker={clip.attacker} landed={landed} />
        )}
      </div>
    </div>
  )
}
