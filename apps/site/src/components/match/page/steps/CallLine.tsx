import type { SummaryPlayer } from '@brawltome/contracts'
import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../../../guild/legend-avatar-url'
import { formatDamage } from '../../match-format'
import { damageTextColour } from '../../match-styles'
import type { TimeStore } from '../../viewer/time-store'
import { WeaponIcon } from '../../WeaponIcon'
import type { StoryHit } from '../match-story'
import { actorColour } from '../replay/actor-colour'
import type { LeadMove } from './lead-move'
import { leadMove } from './lead-move'
import type { Called } from './step-run'
import { actorOf } from './step-run'
import { useLanded } from './use-landed'

// the viewer writes on the picture this way too, so it reads over any map
export const lettering = 'text-white [paint-order:stroke_fill] [-webkit-text-stroke:0.22em_rgb(8_9_11/0.9)]'

// a longer string shows one fewer and says how many more it had, so the row stays left of the game's KO line
const mostHits = 4

const block = 'flex items-center gap-[0.3em] px-[0.7em] text-[max(0.875rem,0.36em)] leading-none font-bold'

// two hits of a string can be the same move, so a hit is told apart by its place
function inOrder(hits: StoryHit[]): Array<{ hit: StoryHit; index: number }> {
  return hits.map((hit, index) => ({ hit, index }))
}

type SaidProps = { player: SummaryPlayer | undefined; colour: string; children: ReactNode }

// one player's part: their face and what they did, joined, in their colour
function Said({ player, colour, children }: SaidProps) {
  return (
    <span className="flex h-full min-w-0 gap-[0.045em] overflow-hidden rounded-[0.15em]">
      {player ? (
        <img
          src={legendAvatarUrl(player.legendKey, player.skinId)}
          alt={player.name}
          className="aspect-square h-full flex-none border-[0.055em] bg-raised object-cover object-top"
          style={{ borderColor: colour }}
        />
      ) : null}
      {children}
    </span>
  )
}

type HitsProps = { called: Called; landed: number; colour: string }

// the string, each move in its player's colour once it has landed, and a shade of it until then
function Hits({ called, landed, colour }: HitsProps) {
  const shown = called.hits.length > mostHits ? called.hits.slice(0, mostHits - 1) : called.hits
  const more = called.hits.length - shown.length
  const waiting = { background: `color-mix(in oklab, ${colour} 26%, var(--color-ink))` }

  return (
    <>
      {inOrder(shown).map(({ hit, index }) => {
        const hasLanded = index < landed
        const isNewWeapon = hit.weapon !== '' && hit.weapon !== shown[index - 1]?.weapon

        return (
          <span
            key={index}
            className={`${block} ${hasLanded ? 'text-white' : 'text-white/70'}`}
            style={hasLanded ? { background: colour } : waiting}
          >
            {isNewWeapon ? (
              <WeaponIcon
                weapon={hit.weapon}
                className={`size-[1.1em] ${hasLanded ? '' : 'opacity-70'}`}
                isDecorative
              />
            ) : null}
            {hit.code}
          </span>
        )
      })}
      {more > 0 ? (
        <span className={`${block} text-white/70`} style={waiting}>
          +{more}
        </span>
      ) : null}
    </>
  )
}

type BeforeProps = { player: SummaryPlayer | undefined; colour: string; move: LeadMove | null }

// the hit player and the move that got them hit, where one did
function Before({ player, colour, move }: BeforeProps) {
  return (
    <span className="flex h-full max-lg:hidden">
      <Said player={player} colour={colour}>
        {move ? (
          <span className={`${block} text-white`} style={{ background: colour }}>
            {move.weapon ? <WeaponIcon weapon={move.weapon} className="size-[1.1em]" isDecorative /> : null}
            {move.code}
          </span>
        ) : null}
      </Said>
    </span>
  )
}

function Cost({ called }: { called: Called }) {
  const { ko, damage, hits } = called
  const figure = `numeric text-[max(1.375rem,0.74em)] leading-none font-extrabold italic ${lettering}`

  // a clip nothing landed in, such as a dodge that got away, cost nothing to say
  if (!ko && hits.length === 0) {
    return null
  }

  if (!ko) {
    return <span className={figure}>{formatDamage(damage)}</span>
  }

  return (
    <span className="flex items-baseline gap-[0.14em]">
      <span className={`text-[max(0.875rem,0.4em)] leading-none font-extrabold italic ${lettering}`}>KO</span>
      <span className={figure} style={{ color: damageTextColour(ko.damage) }}>
        {formatDamage(ko.damage)}
      </span>
    </span>
  )
}

type CallLineProps = {
  called: Called
  players: SummaryPlayer[]
  time: TimeStore
  // the replay hasn't got to the moment yet, so none of it has happened
  isOnTheWay: boolean
}

// what the hit player did, whose string answered it, and what that came to: one row, read left to right as it happened,
// that fills in as the replay plays it. one em is a face in the game's own corner. where the row is narrow it leaves
// out what came before
export function CallLine({ called, players, time, isOnTheWay }: CallLineProps) {
  const landed = useLanded(time, called)
  const playerOf = (slot: number | null) => players.find((player) => player.slot === slot)
  const actor = actorOf(called)
  const before = leadMove(called.lead)
  const victim = called.attacker === null ? null : called.victim
  // with two players the one who got hit is the other one, with more their face has to say it
  const isTeamGame = players.length > 2

  return (
    <span className="flex h-[max(2rem,0.86em)] min-w-0 items-center gap-[0.18em]">
      {victim !== null && (before !== null || isTeamGame) ? (
        <Before player={playerOf(victim)} colour={actorColour(victim)} move={before} />
      ) : null}
      <Said player={playerOf(actor)} colour={actorColour(actor)}>
        <Hits called={called} landed={isOnTheWay ? 0 : landed} colour={actorColour(called.attacker)} />
      </Said>
      <span className="ml-[0.08em]">
        <Cost called={called} />
      </span>
    </span>
  )
}
