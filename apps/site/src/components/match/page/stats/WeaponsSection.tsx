import { useMemo, useState } from 'react'
import { formatDamage, momentClock } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import { weaponImageUrl } from '../../modules/weapon-image'
import { weaponLabel } from '../../weapon-label'
import { clipOfSwing } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { MarkKey } from './MarkKey'
import { MoreButton } from './MoreButton'
import type { MarkLook } from './mark-look'
import { markPress, markStyle } from './mark-look'
import type { MoveUse, UsedMove, UsedWeapon } from './move-uses'
import { readUsedWeapons } from './move-uses'
import { StatSection } from './StatSection'

// a weapon's moves beyond these are folded away, and so are the ones that never hit
const movesShown = 6
const missHeight = 6
const tallestMark = 40
// a hit of this much damage gets the tallest mark
const mostDamage = 40

function heightOf({ target, damage }: MoveUse): number {
  return target === null ? missHeight : 12 + Math.min(damage / mostDamage, 1) * (tallestMark - 12)
}

function lookOf({ target, isKo }: MoveUse): MarkLook {
  if (target === null) {
    return 'miss'
  }

  return isKo ? 'ko' : 'hit'
}

type Swinger = { story: MatchStory; slot: number; weapon: string }

type UseMarkProps = Swinger & { use: MoveUse; code: string; isTabStop: boolean }

// one press: a bar as tall as its damage, or a stub for a miss
function UseMark({ use, code, isTabStop, story, slot, weapon }: UseMarkProps) {
  const mark = useClipMarks()
  const outcome = use.target === null ? 'missed' : `hit for ${formatDamage(use.damage)}`

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(use.timeMs)}, ${code} ${outcome}${use.isKo ? ', KO' : ''}`}
      className={`flex h-full max-w-8 min-w-0 flex-1 items-end px-px ${markPress}`}
      {...mark([clipOfSwing(story, { ...use, attacker: slot, code, weapon })])}
    >
      <span className="w-full" style={{ height: heightOf(use), ...markStyle(slot, lookOf(use)) }} />
    </button>
  )
}

// two presses can land on one step, so a press is told apart by its place
function inOrder(uses: MoveUse[]): Array<{ use: MoveUse; index: number }> {
  return uses.map((use, index) => ({ use, index }))
}

function MoveLine({ move, ...swinger }: Swinger & { move: UsedMove }) {
  const mark = useClipMarks()
  const { slot, weapon, story } = swinger
  const { code, uses, landed, damage } = move
  // the name stands for every hit of the move, or for its misses when it never hit
  const hits = uses.filter((use) => use.target !== null)

  const clips = (hits.length > 0 ? hits : uses).map((use) =>
    clipOfSwing(story, { ...use, attacker: slot, code, weapon }),
  )

  return (
    <div className="flex h-13 items-end gap-3">
      <button
        type="button"
        aria-label={`Every ${code}`}
        className={`-my-1 w-14 shrink-0 rounded py-1 text-left text-[0.9375rem] leading-none font-semibold text-text hover:text-strong ${markPress}`}
        {...mark(clips)}
      >
        {code}
      </button>
      <span
        className={`w-9 shrink-0 text-right text-lg leading-none font-bold tabular-nums ${damage > 0 ? 'text-strong' : 'text-soft'}`}
      >
        {formatDamage(damage)}
      </span>
      <span className="w-11 shrink-0 text-right text-[0.8125rem] leading-none text-soft tabular-nums">
        {landed}/{uses.length}
      </span>
      <span
        role="toolbar"
        tabIndex={-1}
        aria-label={code}
        onKeyDown={walkMarks}
        className="ml-1 flex h-11 min-w-0 flex-1 items-end outline-none"
      >
        {inOrder(uses).map(({ use, index }) => (
          <UseMark key={index} use={use} code={code} isTabStop={index === 0} {...swinger} />
        ))}
      </span>
    </div>
  )
}

type WeaponBlockProps = { weapon: UsedWeapon; total: number; story: MatchStory; slot: number }

function WeaponBlock({ weapon, total, story, slot }: WeaponBlockProps) {
  const [isWhole, setIsWhole] = useState(false)
  const useful = weapon.moves.filter((move) => move.damage > 0).slice(0, movesShown)
  const more = weapon.moves.length - useful.length
  const openings = weapon.openings === 1 ? '1 opening' : `${weapon.openings} openings`

  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-center gap-3">
        <img src={weaponImageUrl(weapon.weapon)} alt="" className="size-10 object-contain" />
        <span className="text-4xl leading-none font-bold tracking-tight text-strong tabular-nums">
          {formatDamage(total)}
        </span>
        <div className="min-w-0">
          <h3 className="truncate leading-tight font-bold text-strong">{weaponLabel(weapon.weapon)}</h3>
          <p className="text-[0.8125rem] leading-tight text-soft tabular-nums">{openings}</p>
        </div>
      </div>
      {(isWhole ? weapon.moves : useful).map((move) => (
        <MoveLine key={move.code} move={move} story={story} slot={slot} weapon={weapon.weapon} />
      ))}
      {more > 0 ? (
        <div className="mt-2">
          <MoreButton isWhole={isWhole} label={`${more} more`} onPress={() => setIsWhole(!isWhole)} />
        </div>
      ) : null}
    </div>
  )
}

const columnsFor: Record<number, string> = { 1: '', 2: 'xl:grid-cols-2' }

type WeaponsSectionProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

// every press of every move, by weapon. left out when the replay didn't record them
export function WeaponsSection({ story, replay, picked }: WeaponsSectionProps) {
  const { slot, player } = picked
  const swings = replay?.swings ?? null
  const weapons = useMemo(() => (swings ? readUsedWeapons(swings, story, slot) : []), [swings, story, slot])
  const used = weapons.filter((weapon) => weapon.damage > 0)

  if (used.length === 0) {
    return null
  }

  // the replay rounds each hit, so the match's own total is the one shown, as in the first numbers
  const totalOf = ({ weapon, damage }: UsedWeapon) =>
    player.weapons.find((entry) => entry.weapon === weapon)?.damage ?? damage

  return (
    <StatSection
      id="weapons"
      title="Weapons and moves"
      side={
        <MarkKey
          slot={slot}
          marks={[
            { look: 'hit', label: 'as tall as its damage' },
            { look: 'ko', label: 'took the stock' },
            { look: 'miss', label: 'missed', isHalf: true },
          ]}
        />
      }
    >
      <div className={`grid gap-x-14 gap-y-10 ${columnsFor[used.length] ?? 'xl:grid-cols-3'}`}>
        {used.map((weapon) => (
          <WeaponBlock
            key={`${slot}-${weapon.weapon}`}
            weapon={weapon}
            total={totalOf(weapon)}
            story={story}
            slot={slot}
          />
        ))}
      </div>
    </StatSection>
  )
}
