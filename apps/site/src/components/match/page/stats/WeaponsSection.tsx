import { use, useMemo, useState } from 'react'
import { formatDamage } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import { slotColour } from '../../match-styles'
import { weaponImageUrl } from '../../modules/weapon-image'
import { weaponLabel } from '../../weapon-label'
import { clipOfSwing } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { StillsContext } from '../replay/stills'
import type { Swings } from '../replay/swings'
import { MoreButton } from './MoreButton'
import { markPress, missColour } from './mark-look'
import type { MoveUse, UsedMove, UsedWeapon } from './move-uses'
import { itemDamageOf, readUsedWeapons } from './move-uses'
import { StatSection } from './StatSection'

// a weapon's moves beyond these are folded away, and so are the ones that never hit
const movesShown = 4
const nameWidth = '4.5rem'
const countWidth = '5.5rem'

type Swinger = { story: MatchStory; slot: number; weapon: string }

type MoveLineProps = Swinger & { move: UsedMove; mostTries: number }

// how often a move lands: a bar as long as its tries, so one try doesn't look like the best move. the part in colour
// plays its hits, the grey rest its misses
function MoveLine({ move, mostTries, story, slot, weapon }: MoveLineProps) {
  const mark = useClipMarks()
  const { code, uses, landed } = move
  const hits = uses.filter((use) => use.targets.length > 0)
  const misses = uses.filter((use) => use.targets.length === 0)

  const markOf = (own: MoveUse[]) =>
    mark(own.map((use) => clipOfSwing(story, { ...use, attacker: slot, code, weapon })))

  return (
    <div className="flex h-9 items-center gap-3 max-lg:h-10">
      <div
        className="flex h-full shrink-0 items-center"
        style={{ width: `calc(${nameWidth} + (100% - ${nameWidth} - ${countWidth}) * ${uses.length / mostTries})` }}
      >
        <button
          type="button"
          aria-label={hits.length > 0 ? `${code}, ${landed} hits` : code}
          className={`flex h-full items-center ${markPress}`}
          style={{ width: `calc(${nameWidth} + (100% - ${nameWidth}) * ${landed / uses.length})` }}
          {...markOf(hits.length > 0 ? hits : misses)}
        >
          <span className="shrink-0 text-left font-semibold text-strong" style={{ width: nameWidth }}>
            {code}
          </span>
          <span className="h-4 flex-1" style={{ background: slotColour(slot) }} />
        </button>
        {misses.length > 0 ? (
          <button
            type="button"
            aria-label={`${code}, ${misses.length} misses`}
            className={`flex h-full flex-1 items-center ${markPress}`}
            {...markOf(misses)}
          >
            <span className="h-4 w-full" style={{ background: missColour }} />
          </button>
        ) : null}
      </div>
      <span className="shrink-0 text-soft tabular-nums">
        <span className="font-bold text-strong">{landed}</span> of {uses.length}
      </span>
    </div>
  )
}

type WeaponBlockProps = { weapon: UsedWeapon; total: number; mostTries: number; story: MatchStory; slot: number }

function WeaponBlock({ weapon, total, mostTries, story, slot }: WeaponBlockProps) {
  const [isWhole, setIsWhole] = useState(false)
  const top = weapon.moves.filter((move) => move.landed > 0).slice(0, movesShown)
  const more = weapon.moves.length - top.length

  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center gap-3.5">
        <img src={weaponImageUrl(weapon.weapon)} alt="" className="size-11 object-contain" />
        <h3 className="truncate text-lg font-bold text-strong">{weaponLabel(weapon.weapon)}</h3>
        <span className="text-soft tabular-nums">
          <span className="text-lg font-bold text-strong">{formatDamage(total)}</span> damage
        </span>
      </div>
      {(isWhole ? weapon.moves : top).map((move) => (
        <MoveLine key={move.code} move={move} mostTries={mostTries} story={story} slot={slot} weapon={weapon.weapon} />
      ))}
      {more > 0 ? <MoreButton isWhole={isWhole} label={`${more} more`} onPress={() => setIsWhole(!isWhole)} /> : null}
    </div>
  )
}

type WeaponsProps = { story: MatchStory; swings: Swings; picked: MatchPlayer }

function Weapons({ story, swings, picked }: WeaponsProps) {
  const { slot, player } = picked
  const totals = new Map(player.weapons.filter((entry) => entry.isWeapon).map((entry) => [entry.weapon, entry.damage]))
  const weapons = useMemo(() => readUsedWeapons(swings, slot), [swings, slot])
  const used = weapons.filter(({ weapon, damage }) => damage > 0 && totals.has(weapon))
  const mostTries = Math.max(...used.flatMap(({ moves }) => moves.map(({ uses }) => uses.length)))
  const itemDamage = itemDamageOf(swings, slot, new Set(totals.keys()))

  return (
    <>
      <div className={`grid gap-x-14 gap-y-8 ${used.length > 2 ? 'xl:grid-cols-3' : 'xl:grid-cols-2'}`}>
        {used.map((weapon) => (
          // the replay rounds each hit, so the match's own total is the one shown
          <WeaponBlock
            key={`${slot}-${weapon.weapon}`}
            weapon={weapon}
            total={totals.get(weapon.weapon) ?? weapon.damage}
            mostTries={mostTries}
            story={story}
            slot={slot}
          />
        ))}
      </div>
      {itemDamage > 0 ? (
        <p className="mt-6 text-soft tabular-nums">
          <span className="font-bold text-strong">{formatDamage(itemDamage)}</span> more damage with items
        </p>
      ) : null}
      {used.length === 0 && itemDamage === 0 ? <p className="text-soft">Nothing landed</p> : null}
    </>
  )
}

type WeaponsSectionProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

// how often each move landed, by weapon. it is read from the replay, so its place is kept while that loads, and it is
// left out when the replay didn't record what was pressed
export function WeaponsSection({ story, replay, picked }: WeaponsSectionProps) {
  const { canDraw } = use(StillsContext)
  const swings = replay?.swings ?? null
  const isComing = replay === null && canDraw

  if (!swings && !isComing) {
    return null
  }

  return (
    <StatSection id="weapons" title="Weapons and moves">
      {swings ? <Weapons story={story} swings={swings} picked={picked} /> : <div className="h-72" />}
    </StatSection>
  )
}
