import type { SummaryPlayer } from '@brawltome/contracts'
import type { ReactNode } from 'react'
import { keepFieldFocus } from '../../../search/keep-field-focus'
import { LegendMark } from '../../LegendMark'
import { weaponImageUrl } from '../../modules/weapon-image'
import { weaponIconName } from '../../weapon-icon'
import { weaponLabel } from '../../weapon-label'
import { groundMoves } from './match-options'
import type { MenuOption } from './menu-sections'
import type { SearchGroup, SearchOption } from './search-option'
import type { SearchMenuState } from './use-search-menu'

export const searchMenuId = 'openings-search'

type Shared = { search: SearchMenuState; players: SummaryPlayer[] }

function optionProps(option: SearchOption, isOn: boolean, search: SearchMenuState) {
  return {
    role: 'option',
    id: `${searchMenuId}-${option.key}`,
    tabIndex: -1,
    'aria-selected': isOn,
    'data-active': search.active?.key === option.key,
    onMouseDown: keepFieldFocus,
    onPointerMove: () => search.setActive(option),
    onClick: () => search.pick(option),
  } as const
}

// a weapon dims once another one is picked, as on the stats page
function WeaponTiles({ weapons, search }: { weapons: MenuOption[]; search: SearchMenuState }) {
  const isOneOn = search.sections.moves.length > 0
  const inHand = search.sections.moves[0]?.option.weapon

  return (
    <div className="flex flex-wrap gap-2 p-3 pointer-coarse:gap-1.5">
      {weapons.map(({ option, isOn, count }) => (
        <button
          key={option.key}
          type="button"
          {...optionProps(option, isOn, search)}
          aria-label={`${option.label}, ${count}`}
          title={option.label}
          className={`cursor-pointer rounded-md transition-opacity data-[active=true]:brightness-125 ${isOneOn && option.weapon !== inHand ? 'opacity-40 hover:opacity-100' : ''} ${isOn ? 'ring-2 ring-primary' : ''}`}
        >
          <img
            src={weaponImageUrl(option.weapon ?? '')}
            alt=""
            className="size-8 rounded-md object-contain pointer-coarse:size-10"
          />
        </button>
      ))}
    </div>
  )
}

function markOf({ weapon, slot, label }: SearchOption, players: SummaryPlayer[]): ReactNode {
  const player = players.find((each) => each.slot === slot)

  if (player) {
    return <LegendMark player={player} slot={player.slot} className="size-5 rounded" isDecorative />
  }

  if (weapon && weaponIconName(weapon)) {
    return (
      <img
        src={weaponImageUrl(weapon)}
        alt={weaponLabel(weapon) === label ? '' : weaponLabel(weapon)}
        className="size-5 rounded-sm object-contain"
      />
    )
  }

  return <span className="size-5" />
}

// what a player did and what was done to them stand under each other in what typing finds
const wholeLabels: Partial<Record<SearchGroup, string>> = { by: 'Hits by', on: 'Hits on' }

function wholeLabelOf({ group, label }: SearchOption): string {
  const before = wholeLabels[group]

  return before ? `${before} ${label}` : label
}

type RowProps = MenuOption & Shared & { hasMark?: boolean; isWhole?: boolean }

function Row({ option, count, isOn, search, players, hasMark = false, isWhole = false }: RowProps) {
  return (
    <button
      type="button"
      {...optionProps(option, isOn, search)}
      className={`flex h-8 w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-sm font-medium transition-colors data-[active=true]:bg-white/[0.06] pointer-coarse:h-11 ${isOn ? 'bg-white/[0.08] text-strong' : ''}`}
    >
      {hasMark ? markOf(option, players) : null}
      <span className="min-w-0 flex-1 truncate">{isWhole ? wholeLabelOf(option) : option.label}</span>
      <span className="text-[0.8125rem] font-normal text-soft tabular-nums">{count}</span>
    </button>
  )
}

const twoColumns = 'grid grid-cols-2 gap-x-6'

// a wide one takes the whole menu
type GroupProps = Shared & { name: string; options: MenuOption[]; isWide?: boolean }

function Group({ name, options, isWide = false, ...shared }: GroupProps) {
  if (options.length === 0) {
    return null
  }

  return (
    <div role="group" aria-label={name} className={`min-w-0 ${isWide ? 'p-1' : ''}`}>
      <p className="px-2 pt-1.5 pb-1 text-[0.8125rem] font-medium text-soft">{name}</p>
      <div className={isWide ? twoColumns : ''}>
        {options.map((entry) => (
          <Row key={entry.option.key} {...entry} {...shared} hasMark={isWide} />
        ))}
      </div>
    </div>
  )
}

function isOnGround({ option }: MenuOption): boolean {
  return groundMoves.includes(option.label)
}

// the moves of the weapon in hand, the ones on the ground beside the ones in the air
function Moves({ moves, ...shared }: Shared & { moves: MenuOption[] }) {
  const columns = [
    { key: 'ground', entries: moves.filter(isOnGround) },
    { key: 'air', entries: moves.filter((move) => !isOnGround(move)) },
  ]

  return (
    <div role="group" aria-label="Moves" className={`p-1 ${twoColumns}`}>
      {columns.map(({ key, entries }) => (
        <div key={key} className="min-w-0">
          {entries.map((entry) => (
            <Row key={entry.option.key} {...entry} {...shared} />
          ))}
        </div>
      ))}
    </div>
  )
}

// what this match can be searched for, with how many openings each leaves
export function SearchMenu({ search, players }: Shared) {
  const { weapons, moves, result, began, on, found } = search.sections
  const shared = { search, players }
  const hasMark = found.some(({ option }) => option.weapon !== undefined || option.slot !== undefined)

  if (search.typed.trim() !== '') {
    return (
      <div id={searchMenuId} role="listbox" aria-label="Openings to show" className="p-1">
        {found.map((entry) => (
          <Row key={entry.option.key} {...entry} {...shared} hasMark={hasMark} isWhole />
        ))}
        {found.length === 0 ? <p className="px-2 py-5 text-center text-sm text-soft">Not in this match</p> : null}
      </div>
    )
  }

  return (
    <div id={searchMenuId} role="listbox" aria-label="Openings to show" className="divide-y divide-line/60">
      <WeaponTiles weapons={weapons} search={search} />
      {moves.length > 0 ? <Moves moves={moves} {...shared} /> : null}
      {result.length + began.length > 0 ? (
        <div className={`p-1 ${twoColumns}`}>
          <Group name="Result" options={result} {...shared} />
          <Group name="Caught" options={began} {...shared} />
        </div>
      ) : null}
      {on.length > 0 ? <Group name="Hits on" options={on} {...shared} isWide /> : null}
    </div>
  )
}
