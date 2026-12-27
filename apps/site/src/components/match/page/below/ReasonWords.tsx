import type { SummaryPlayer } from '@brawltome/contracts'
import { LegendMark } from '../../LegendMark'
import { slotColour } from '../../match-styles'
import { WeaponIcon } from '../../WeaponIcon'
import type { Punish, ToldSet } from './dodge-rows'

// what the word after the figure means, for who points at it
export const wordHints: Record<string, string> = {
  punished: 'Hit within 1.2 s of the dodge',
  'got away': 'Not hit within 1.2 s of the dodge',
  dodged: 'Not hit within 1.2 s of the dodge',
  'lost the stock': 'Never stood on the stage again',
  'punished or lost': 'Hit within 1.2 s of the dodge, or never stood on the stage again',
}

// what dodges cost is in the colour the graph has for punished. fine news is in the player's own: what came of
// them, or that none were punished
export function Figure({ told: { cost, figure, dodges }, slot }: { told: ToldSet; slot: number }) {
  return (
    <span
      className="numeric flex-none text-xl leading-none font-bold tracking-tight whitespace-nowrap text-strong"
      style={{ color: cost > 0 ? undefined : slotColour(slot) }}
    >
      {figure} of {dodges.length}
    </span>
  )
}

type MoveNameProps = { move: Punish; players: SummaryPlayer[] }

// a move as the page writes moves. with more than one enemy it has the face of who landed it
export function MoveName({ move: { code, weapon, attacker }, players }: MoveNameProps) {
  const face = players.length > 2 ? players.find((player) => player.slot === attacker) : undefined

  return (
    <span className="flex flex-none items-center gap-1 font-semibold whitespace-nowrap text-strong">
      {face ? <LegendMark player={face} slot={attacker} className="mr-0.5 size-4 rounded-sm" isDecorative /> : null}
      <WeaponIcon weapon={weapon} className="size-3.5" isDecorative />
      {code}
    </span>
  )
}

type ByMovesProps = { told: ToldSet; players: SummaryPlayer[] }

// the moves that punished them, the most used first. each stands whole in a line that wraps, so one there is no
// room for goes to a line the row does not show, and none is cut
export function ByMoves({ told, players }: ByMovesProps) {
  return told.by.map((move, place) => (
    <span key={`${move.attacker} ${move.weapon} ${move.code}`} className="flex h-5 flex-none items-center gap-x-2">
      {place === 0 ? 'by' : null}
      <MoveName move={move} players={players} />
      {move.count > 1 ? <span className="-ml-1">×{move.count}</span> : null}
    </span>
  ))
}

// what a screen reader says for some dodges
export function toldLabel({ name, figure, word, dodges, by }: ToldSet): string {
  const said = `${name}, ${figure} of ${dodges.length} ${word}`
  const moves = by.map(({ code }) => code).join(', ')

  return moves ? `${said}, by ${moves}` : said
}
