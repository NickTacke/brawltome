import { slotColour } from '../../match-styles'
import type { DodgeShared } from './DodgeScreen'
import { capitalised, wayWords } from './dodge-parts'
import type { Punish } from './dodge-rows'
import { cameOf, reasonNames } from './dodge-words'
import type { Dodge, DodgeEnd } from './dodges'
import { MoveName, wordHints } from './ReasonWords'

type DodgeLineProps = Pick<DodgeShared, 'players' | 'slot'> & {
  // the dodge in the picture, and which of how many it is
  dodge: Dodge
  place: number
  count: number
  // all dodges are chosen, so each has to say why it was made
  saysReason: boolean
  // the move that punished it
  punish: Punish | null
}

// what it cost is in the colour the graph has for punished, what came of it in the player's own
const tones: Record<DodgeEnd, string> = {
  hit: 'font-semibold text-strong',
  lost: 'font-semibold text-strong',
  worked: 'font-semibold',
  nothing: '',
}

// the dodge that is in the picture: which of how many, which way in the words the graph has, why, and under it what
// came of it
export function DodgeLine({ dodge, place, count, saysReason, punish, players, slot }: DodgeLineProps) {
  const who = players.find((player) => player.slot === dodge.enemy)?.name ?? null
  const way = capitalised(wayWords(dodge.way, who))
  const came = cameOf(dodge)

  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="flex flex-wrap items-baseline gap-x-3 text-lg 2xl:flex-nowrap leading-6 font-bold text-strong">
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 xl:flex-nowrap">
          <span className="numeric flex-none">
            {place} of {count}
          </span>
          <span title={way} className="text-balance xl:truncate">
            {way}
          </span>
        </span>
        {saysReason ? (
          <span className="flex-none text-sm font-normal text-soft">{reasonNames[dodge.reason]}</span>
        ) : null}
      </span>
      <span className="flex flex-wrap items-center gap-x-2 text-sm leading-5 text-soft">
        <span
          title={wordHints[came]}
          className={tones[dodge.end]}
          style={{ color: dodge.end === 'worked' ? slotColour(slot) : undefined }}
        >
          {capitalised(came)}
        </span>
        {punish ? 'by' : null}
        {punish ? <MoveName move={punish} players={players} /> : null}
      </span>
    </span>
  )
}
