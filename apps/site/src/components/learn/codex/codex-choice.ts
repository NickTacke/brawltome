// what of the codex shows: a weapon, and what the filters leave of its strings
import type { Codex, CodexEntry } from './codex'
import { canBeDodged } from './codex'

export const damageOptions = [
  { value: 'any', label: 'Any' },
  { value: '0', label: '0%' },
  { value: '50', label: '50%' },
  { value: '100', label: '100%' },
  { value: '150', label: '150%' },
] as const

export type DamageChoice = (typeof damageOptions)[number]['value']

// what a string can start with, in the order they stand in. nLight only where a weapon has one
const alwaysAsked = new Set(['dlight', 'slight', 'sair', 'dair'])
const startOrder = ['dlight', 'slight', 'nlight', 'sair', 'dair']

const firstWeapon = 'Sword'

export type CodexSearch = { weapon?: string | undefined; starts?: string | undefined; damage?: number | undefined }
export type CodexChoice = { weapon: string; starts: string | null; damage: DamageChoice }

const startOf = ({ inputs }: CodexEntry) => inputs[0] ?? ''
const entriesOf = ({ entries }: Codex, weapon: string) => entries.filter((entry) => entry.weapon === weapon)

const damageOf = (asked: number | undefined): DamageChoice =>
  damageOptions.find(({ value }) => value === String(asked))?.value ?? 'any'

// one the game runs, which also knows at which damage something is true
export const isWeaponPlayable = (codex: Codex, weapon: string) =>
  entriesOf(codex, weapon).some(({ isPlayable }) => isPlayable)

export function startsOf(codex: Codex, weapon: string): Array<{ start: string; isThere: boolean }> {
  const there = new Set(entriesOf(codex, weapon).map(startOf))

  return startOrder
    .filter((start) => alwaysAsked.has(start) || there.has(start))
    .map((start) => ({ start, isThere: there.has(start) }))
}

// an address that asks for something the codex doesn't have gets all of it
export function choiceOf(codex: Codex, { weapon: asked, starts, damage }: CodexSearch): CodexChoice {
  const known = codex.weapons.find(({ weapon }) => weapon.toLowerCase() === asked?.toLowerCase())
  const weapon = known?.weapon ?? firstWeapon
  const hasStart = startsOf(codex, weapon).some(({ start, isThere }) => isThere && start === starts)

  return {
    weapon,
    starts: hasStart ? (starts ?? null) : null,
    damage: isWeaponPlayable(codex, weapon) ? damageOf(damage) : 'any',
  }
}

export function searchOf({ weapon, starts, damage }: CodexChoice): CodexSearch {
  return {
    weapon: weapon.toLowerCase(),
    starts: starts ?? undefined,
    damage: damage === 'any' ? undefined : Number(damage),
  }
}

const isTrueAt = ({ trueAt }: CodexEntry, damage: DamageChoice) => damage === 'any' || trueAt.includes(Number(damage))

// grouped by what they start with, then what players land most. what can be dodged comes after the rest of its start
export function shownEntries(codex: Codex, { weapon, starts, damage }: CodexChoice) {
  return entriesOf(codex, weapon)
    .filter((entry) => starts === null || startOf(entry) === starts)
    .toSorted(
      (one, other) =>
        startOrder.indexOf(startOf(one)) - startOrder.indexOf(startOf(other)) ||
        Number(canBeDodged(one)) - Number(canBeDodged(other)) ||
        other.landed - one.landed,
    )
    .map((entry) => ({ entry, isDimmed: !isTrueAt(entry, damage) }))
}
