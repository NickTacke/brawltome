import type { SummaryPlayer } from '@brawltome/contracts'
import { formatDamage } from '../../match-format'
import { slotColour } from '../../match-styles'
import { WeaponIcon } from '../../WeaponIcon'
import { useClipMarks } from '../clips/clip-marks'
import type { StoryHit, StoryMoment } from '../match-story'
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
  // the one move that is lit in it, for a habit that is about a move and not the whole opening
  litMove: Move | null
}

type Move = Pick<StoryHit, 'code' | 'weapon'>

const longestMove = 'sLight'.length
const dimmed = 'opacity-20'

// two digits stand in the smallest piece a finger can hit
export const figure =
  'numeric hidden leading-none font-bold text-sm @[1.25rem]:block @[1.5rem]:text-base @[2.1rem]:text-xl'

// as much of it as fits: a damage of two digits first, then the move
function PieceWords({ damage, move }: { damage: number; move: Move | undefined }) {
  // a gadget goes by its name, which its icon says too where it doesn't fit
  const isLongName = (move?.code.length ?? 0) > longestMove

  return (
    <span className="flex size-full min-w-0 flex-col justify-center gap-1.5 px-2.5 text-left text-white @max-[2.4rem]:items-center @max-[2.4rem]:px-0">
      <span className={figure}>{formatDamage(damage)}</span>
      <span className="hidden items-center gap-1 text-[0.8125rem] leading-none font-semibold whitespace-nowrap @[5.1rem]:flex">
        <WeaponIcon weapon={move?.weapon ?? ''} className="size-3.5" isDecorative />
        <span className={isLongName ? 'hidden @[7.5rem]:inline' : ''}>{move?.code}</span>
      </span>
    </span>
  )
}

// an opening hit by hit, with those of one move lit
function PieceHits({ hits, litMove, colour }: { hits: StoryHit[]; litMove: Move; colour: string }) {
  return hits.map((hit) => {
    const isLit = hit.code === litMove.code && hit.weapon === litMove.weapon

    return (
      <span
        key={`${hit.offsetMs} ${hit.code}`}
        className={`@container flex h-full min-w-0 basis-0 ${isLit ? '' : dimmed}`}
        style={{ flexGrow: hit.damage, background: colour }}
      >
        {isLit ? <PieceWords damage={hit.damage} move={hit} /> : null}
      </span>
    )
  })
}

// one opening, as wide as the damage it did
export function Piece({ moment, players, clips, set, isLit, isThick, litMove }: PieceProps) {
  const mark = useClipMarks('float')
  const clip = clips.clipOf(moment)
  const all = clipsOfMoments(clips, set)
  const colour = slotColour(moment.attacker ?? moment.victim)
  const isByHit = isLit && litMove !== null

  return (
    <button
      type="button"
      aria-label={momentLabel(moment, players)}
      className={`@container flex min-w-[3px] basis-0 overflow-hidden transition-[filter,opacity] duration-100 enabled:cursor-pointer enabled:hover:brightness-125 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-strong ${isLit ? '' : dimmed}`}
      style={{ flexGrow: moment.damage, background: isByHit ? undefined : colour }}
      {...(clip ? mark([clip], { clips: all, index: Math.max(all.indexOf(clip), 0) }) : { disabled: true })}
    >
      {isByHit ? <PieceHits hits={moment.hits} litMove={litMove} colour={colour} /> : null}
      {isThick && !isByHit ? <PieceWords damage={moment.damage} move={moment.hits[0]} /> : null}
    </button>
  )
}
