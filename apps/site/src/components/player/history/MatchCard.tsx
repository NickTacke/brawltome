import { slotColour } from '../../match/match-styles'
import { weaponImageUrl } from '../../match/modules/weapon-image'
import { insightCode } from '../../match/page/replay/cast-code'
import type { Line } from '../../matches/list/line-of'
import type { RowPlayer } from '../../matches/list/match-row-model'
import { hoverCard, statLabel } from '../player-styles'
import { CardHint } from '../StatCells'
import { LegendFace } from './LegendFace'

const shownMoves = 4

type PlayerDamageProps = { player: RowPlayer; most: number; isLeft: boolean }

function DamageBar({ player, most, isLeft }: PlayerDamageProps) {
  return (
    <span className={`mt-0.5 flex h-5 ${isLeft ? 'justify-end' : ''}`}>
      <span
        className={`numeric flex h-full min-w-9 items-center px-1.5 text-xs font-bold text-white ${isLeft ? 'rounded-l-[3px]' : 'justify-end rounded-r-[3px]'}`}
        style={{
          width: `${(player.damageDealt / Math.max(most, 1)) * 100}%`,
          backgroundColor: slotColour(player.slot),
        }}
      >
        {Math.round(player.damageDealt)}
      </span>
    </span>
  )
}

// the bars of the two sides grow away from each other, as the sides stand on the match page
function PlayerDamage(props: PlayerDamageProps) {
  const { player, isLeft } = props
  const direction = isLeft ? '' : 'flex-row-reverse'

  return (
    <span className={`flex min-w-0 items-center gap-2 ${direction}`}>
      <LegendFace player={player} className="size-10" />
      <span className="min-w-0 flex-1">
        <span className={`flex items-baseline gap-2 px-1 leading-5 ${direction}`}>
          <span className={`min-w-0 flex-1 truncate text-sm font-semibold text-strong ${isLeft ? '' : 'text-right'}`}>
            {player.name}
          </span>
          <span className="numeric shrink-0 text-xs text-soft">
            {player.kos} {player.kos === 1 ? 'KO' : 'KOs'}
          </span>
        </span>
        <DamageBar {...props} />
      </span>
    </span>
  )
}

type BestString = NonNullable<RowPlayer['bestString']>

// a string can hold the same move twice, only its place tells them apart
function movesOf({ moves }: BestString) {
  return moves.slice(0, shownMoves).map(({ move, weapon }, index) => ({
    place: `${index}-${move}`,
    code: insightCode(move, weapon),
    weapon,
    isNewWeapon: weapon !== '' && weapon !== moves[index - 1]?.weapon,
  }))
}

function StringRow({ string, colour }: { string: BestString; colour: string }) {
  const hiddenCount = string.moves.length - shownMoves

  return (
    <span className="mt-2.5 block border-t border-line/50 pt-2.5">
      <span className={`block ${statLabel}`}>Best string</span>
      <span className="mt-1.5 flex items-center gap-1">
        {movesOf(string).map(({ place, code, weapon, isNewWeapon }) => (
          <span
            key={place}
            className="flex h-6 items-center gap-1 px-1.5 text-[0.8125rem] leading-none font-semibold text-strong"
            style={{ backgroundColor: `color-mix(in oklab, ${colour} 32%, transparent)` }}
          >
            {isNewWeapon && <img src={weaponImageUrl(weapon)} alt="" className="size-4 object-contain" />}
            {code}
          </span>
        ))}
        {hiddenCount > 0 && <span className="text-[0.8125rem] font-semibold text-soft">+{hiddenCount}</span>}
        <span className="numeric ml-auto text-sm font-bold text-strong">{string.damage}</span>
      </span>
    </span>
  )
}

function DamageOfSide({ players, most, isLeft }: { players: RowPlayer[]; most: number; isLeft: boolean }) {
  return (
    <span className="grid min-w-0 content-start gap-2.5">
      {players.map((player) => (
        <PlayerDamage key={player.slot} player={player} most={most} isLeft={isLeft} />
      ))}
    </span>
  )
}

// opens over the match under the pointer, or under it when the window has no room above
export function MatchCard({ line, isBelow }: { line: Line; isBelow: boolean }) {
  const { match, lead, others, followed } = line
  const own = lead.toSorted((left, right) => Number(right === followed) - Number(left === followed))
  const most = Math.max(...match.players.map(({ damageDealt }) => damageDealt))

  return (
    <span
      className={`pointer-events-none invisible absolute left-1/2 z-40 block w-[26rem] -translate-x-1/2 opacity-0 group-hover:visible group-hover:opacity-100 group-hover:delay-[120ms] group-focus-visible:visible group-focus-visible:opacity-100 @max-[36rem]:hidden ${hoverCard} ${isBelow ? 'top-full mt-1' : 'bottom-full mb-1'}`}
    >
      <span className={`block text-center ${statLabel}`}>Damage</span>
      <span className="mt-1 grid grid-cols-2 gap-x-0.5">
        <DamageOfSide players={own} most={most} isLeft />
        <DamageOfSide players={others} most={most} isLeft={false} />
      </span>
      {followed?.bestString && <StringRow string={followed.bestString} colour={slotColour(followed.slot)} />}
      <CardHint>Click to open the match</CardHint>
    </span>
  )
}
