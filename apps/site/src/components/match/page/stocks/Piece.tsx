import type { SummaryPlayer } from '@brawltome/contracts'
import { formatDamage } from '../../match-format'
import { slotColour } from '../../match-styles'
import { WeaponIcon } from '../../WeaponIcon'
import { useClipMarks } from '../clips/clip-marks'
import type { StoryMoment } from '../match-story'
import { momentLabel } from '../moments/MomentRow'
import type { MomentClips } from './moment-clips'
import { clipsOfMoments } from './moment-clips'

type PieceProps = {
  moment: StoryMoment
  players: SummaryPlayer[]
  clips: MomentClips
  // the bar it is in, for the replay to step on through
  set: StoryMoment[]
  isLit: boolean
  isThick: boolean
}

const longestMove = 'sLight'.length

// one opening, as wide as the damage it did
export function Piece({ moment, players, clips, set, isLit, isThick }: PieceProps) {
  const mark = useClipMarks('float')
  const clip = clips.clipOf(moment)
  const all = clipsOfMoments(clips, set)
  const [first] = moment.hits
  // a gadget goes by its name, which its icon says too where it doesn't fit
  const isLongName = (first?.code.length ?? 0) > longestMove

  return (
    <button
      type="button"
      aria-label={momentLabel(moment, players)}
      className={`@container flex min-w-[3px] basis-0 overflow-hidden transition-[filter,opacity] duration-100 enabled:cursor-pointer enabled:hover:brightness-125 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-strong ${isLit ? '' : 'opacity-20'}`}
      style={{ flexGrow: moment.damage, background: slotColour(moment.attacker ?? moment.victim) }}
      {...(clip ? mark([clip], { clips: all, index: Math.max(all.indexOf(clip), 0) }) : { disabled: true })}
    >
      {isThick ? (
        <span className="flex size-full min-w-0 flex-col justify-center gap-1.5 px-2.5 text-left text-white @max-[2.4rem]:items-center @max-[2.4rem]:px-0">
          <span className="numeric hidden text-xl leading-none font-bold @[1.4rem]:block">
            {formatDamage(moment.damage)}
          </span>
          <span className="hidden items-center gap-1 text-[0.8125rem] leading-none font-semibold whitespace-nowrap @[4.2rem]:flex">
            <WeaponIcon weapon={first?.weapon ?? ''} className="size-3.5" isDecorative />
            <span className={isLongName ? 'hidden @[7.5rem]:inline' : ''}>{first?.code}</span>
          </span>
        </span>
      ) : null}
    </button>
  )
}
