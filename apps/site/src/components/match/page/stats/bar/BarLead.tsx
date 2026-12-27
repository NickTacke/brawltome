import { useEffect, useRef } from 'react'
import type { MatchPlayer } from '../../../match-players'
import { BarPlayer } from './BarPlayer'
import { aroundOf } from './sides'

// with more players than this a phone has no room for even the picked one's name
const mostWithName = 4

export type BarProps = {
  players: MatchPlayer[]
  picked: MatchPlayer
  // the visitor's own player, when they are in the match
  own: MatchPlayer | undefined
  onPick: (slot: number) => void
}

type GroupProps = Pick<BarProps, 'own' | 'onPick'> & { word: string; players: MatchPlayer[]; hasNames: boolean }

// the players on one side of the picked one, after the word that says which
function Group({ word, players, own, onPick, hasNames }: GroupProps) {
  if (players.length === 0) {
    return null
  }

  return (
    <>
      <span className="shrink-0 px-1.5 text-sm font-semibold text-soft max-sm:px-0.5">{word}</span>
      {players.map((player) => (
        <BarPlayer
          key={player.slot}
          player={player}
          isPicked={false}
          isOwn={player.slot === own?.slot}
          hasNameOnPhone={hasNames}
          onPick={onPick}
        />
      ))}
    </>
  )
}

// the picked player leads the bar as the title of all that is under it, and the others follow as who is with
// them and who they played against
export function BarLead({ players, picked, own, onPick }: BarProps) {
  const { withThem, against } = aroundOf(players, picked)
  const hasNames = players.length <= 2
  const leadRef = useRef<HTMLButtonElement>(null)
  const pressedSlot = useRef<number | null>(null)
  const leadSlot = picked.slot

  const pickHere = (slot: number) => {
    pressedSlot.current = slot
    onPick(slot)
  }

  // the pressed player moves to the front, and the keyboard goes with them
  useEffect(() => {
    if (pressedSlot.current === leadSlot) {
      pressedSlot.current = null
      leadRef.current?.focus({ preventScroll: true })
    }
  }, [leadSlot])

  return (
    <>
      <BarPlayer
        ref={leadRef}
        player={picked}
        isPicked
        isOwn={picked.slot === own?.slot}
        hasNameOnPhone={players.length <= mostWithName}
        onPick={onPick}
      />
      <Group word="with" players={withThem} own={own} onPick={pickHere} hasNames={hasNames} />
      <Group word="vs" players={against} own={own} onPick={pickHere} hasNames={hasNames} />
    </>
  )
}
