import { LegendMark } from '../../LegendMark'
import type { MatchPlayer } from '../../match-players'
import { startsNewSide } from '../../match-players'
import type { Measure, MoveKind, PlayerMovement } from './movement'
import { amountOf, amountSaid, moveKinds, moveWords } from './movement'

type MoveTableProps = { movement: PlayerMovement[]; measure: Measure; picked: MatchPlayer }

type NameProps = { own: PlayerMovement; hasName: boolean }

// where there is no room for the name the picture alone says who it is
function Name({ own: { player }, hasName }: NameProps) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <LegendMark player={player.player} slot={player.slot} className="size-7 rounded-md" isDecorative={hasName} />
      {hasName ? <span className="truncate">{player.player.name}</span> : null}
    </span>
  )
}

const measureWords: Record<Measure, string> = { total: 'total', rate: 'per minute' }

// what the numbers are, for who can't see which choice at the title is the bright one
function Caption({ measure }: { measure: Measure }) {
  return <caption className="sr-only">Movement, {measureWords[measure]}</caption>
}

type AmountProps = { own: PlayerMovement; kind: MoveKind; measure: Measure }

// a number the match can't tell is a dash, and said in words
function Amount({ own, kind, measure }: AmountProps) {
  const amount = amountOf(own, kind, measure)

  if (amount === null) {
    return (
      <>
        <span aria-hidden="true">{amountSaid(amount, measure)}</span>
        <span className="sr-only">not known</span>
      </>
    )
  }

  return amountSaid(amount, measure)
}

const wordLook = 'font-semibold text-soft max-xl:text-sm'

// on a wide screen every player is a line and every way of moving a column, so one way is read down its column
function WideTable({ movement, measure, picked }: MoveTableProps) {
  const players = movement.map(({ player }) => player)

  return (
    <table className="w-full table-fixed border-separate border-spacing-0 max-lg:hidden">
      <Caption measure={measure} />
      <thead>
        <tr>
          <td className="w-[22%]" />
          {moveKinds.map((kind) => (
            <th key={kind} scope="col" className={`pb-3 text-right ${wordLook}`}>
              {moveWords[kind]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {movement.map((own, index) => (
          <tr key={own.player.slot} className={own.player.slot === picked.slot ? 'text-strong' : 'text-soft'}>
            <th
              scope="row"
              aria-current={own.player.slot === picked.slot ? 'true' : undefined}
              className={`text-left text-lg font-bold ${startsNewSide(players, index) ? 'pt-6' : 'pt-2'}`}
            >
              <Name own={own} hasName />
            </th>
            {moveKinds.map((kind) => (
              <td
                key={kind}
                className={`numeric text-right text-3xl font-bold tracking-tight ${startsNewSide(players, index) ? 'pt-6' : 'pt-2'}`}
              >
                <Amount own={own} kind={kind} measure={measure} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// on a small screen it is turned: every way of moving is a line, and the players stand side by side
function SmallTable({ movement, measure, picked }: MoveTableProps) {
  // six players side by side on a phone only stay apart in smaller type
  const size = movement.length > 4 ? 'text-base' : 'text-xl'

  return (
    <table className="w-full border-separate border-spacing-0 lg:hidden">
      <Caption measure={measure} />
      <thead>
        <tr>
          <td />
          {movement.map((own) => (
            <th
              key={own.player.slot}
              scope="col"
              aria-current={own.player.slot === picked.slot ? 'true' : undefined}
              className="pb-2"
            >
              <span className="flex justify-end">
                <Name own={own} hasName={false} />
              </span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {moveKinds.map((kind) => (
          <tr key={kind}>
            <th scope="row" className={`py-1.5 text-left ${wordLook}`}>
              {moveWords[kind]}
            </th>
            {movement.map((own) => (
              <td
                key={own.player.slot}
                className={`numeric py-1.5 pl-1 text-right font-bold tracking-tight ${size} ${own.player.slot === picked.slot ? 'text-strong' : 'text-soft'}`}
              >
                <Amount own={own} kind={kind} measure={measure} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// everybody's movement as one plain table in large type. the picked player is the bright one
export function MoveTable(props: MoveTableProps) {
  return (
    <>
      <WideTable {...props} />
      <SmallTable {...props} />
    </>
  )
}
