import type { LeadKind, SummaryPlayer } from '@brawltome/contracts'
import { BIG_PUNISH_DAMAGE, EARLY_KO_DAMAGE } from '@brawltome/contracts/match-insights-rules'
import { isGadget } from '../../weapon-icon'
import { weaponLabel } from '../../weapon-label'
import type { MatchStory, StoryHit, StoryMoment } from '../match-story'
import { isFall, saidHitsOf } from '../match-story'
import { killChancesOf } from '../player/kill-chances'
import type { SearchOption } from './search-option'

// a weapon with every move of it that landed, always in the same order
export type WeaponOptions = { weapon: SearchOption; moves: SearchOption[] }

// everything a match's openings can be narrowed to. what never happened in it isn't there
export type MatchOptions = {
  by: SearchOption[]
  on: SearchOption[]
  result: SearchOption[]
  began: SearchOption[]
  // lights, airs and sigs
  kinds: SearchOption[]
  weapons: WeaponOptions[]
  // bombs, mines and the like, which have no picture and no moves
  gadgets: SearchOption[]
  // a move with any weapon, where more than one landed it
  anywhere: SearchOption[]
}

type Named = { key: string; label: string; words?: string[]; isMatch: SearchOption['isMatch'] }

function isEarly({ ko }: StoryMoment): boolean {
  return ko !== null && !isFall(ko) && !ko.isByTeammate && ko.damage < EARLY_KO_DAMAGE
}

function resultsOf(story: MatchStory): SearchOption[] {
  const missed = new Set(story.players.flatMap(({ slot }) => killChancesOf(story, slot).missed.map(({ key }) => key)))

  const results: Named[] = [
    { key: 'ko', label: 'KOs', words: ['kill', 'stock'], isMatch: ({ ko }) => ko !== null },
    { key: 'early', label: 'Early KOs', words: ['kill'], isMatch: isEarly },
    { key: 'sd', label: 'SDs', words: ['sd', 'fall', 'suicide'], isMatch: ({ ko }) => ko !== null && isFall(ko) },
    { key: 'missed', label: 'Missed kills', words: ['red'], isMatch: ({ key }) => missed.has(key) },
    {
      key: 'big',
      label: `${BIG_PUNISH_DAMAGE}+ damage`,
      words: ['big'],
      isMatch: ({ damage }) => damage >= BIG_PUNISH_DAMAGE,
    },
    { key: 'string', label: 'Strings', words: ['combo'], isMatch: ({ hits }) => hits.length > 1 },
  ]

  return results.map((result) => ({ words: [], ...result, group: 'result' }))
}

const isLead =
  (kind: LeadKind) =>
  ({ lead }: StoryMoment) =>
    lead?.kind === kind

const isAfter =
  (action: string) =>
  ({ lead }: StoryMoment) =>
    lead?.kind === 'free' && lead.action === action

// what the one who was hit had just done
const beginnings: Named[] = [
  { key: 'whiff', label: 'Whiff', words: ['miss', 'punish'], isMatch: isLead('whiff') },
  { key: 'swing', label: 'Mid attack', words: ['swing'], isMatch: isLead('swing') },
  { key: 'trade', label: 'Trade', isMatch: isLead('trade') },
  { key: 'dodge', label: 'Dodge', isMatch: isLead('dodge') },
  { key: 'landing', label: 'Landing', isMatch: isLead('landing') },
  { key: 'dashed', label: 'Dash', isMatch: isAfter('dashed') },
  { key: 'jumped', label: 'Jump', isMatch: isAfter('jumped') },
]

const lights = new Set(['nLight', 'sLight', 'dLight'])
const airs = new Set(['nAir', 'sAir', 'dAir', 'Rec', 'GP'])
const sigs = new Set(['nSig', 'sSig', 'dSig'])

// how somebody who doesn't write moves short would look for them
const longNames: Record<string, string[]> = {
  nLight: ['neutral light'],
  sLight: ['side light'],
  dLight: ['down light'],
  nAir: ['neutral air'],
  sAir: ['side air'],
  dAir: ['down air'],
  Rec: ['recovery'],
  GP: ['ground pound', 'groundpound'],
  nSig: ['neutral sig signature'],
  sSig: ['side sig signature'],
  dSig: ['down sig signature'],
}

// the order the moves of a weapon stand in, whatever landed most: the ones on the ground, then the ones in the air
export const groundMoves = ['nLight', 'sLight', 'dLight', 'nSig', 'sSig', 'dSig']
const moveOrder = [...groundMoves, 'nAir', 'sAir', 'dAir', 'Rec', 'GP', 'Throw']

function placeOf(code: string): number {
  const place = moveOrder.indexOf(code)

  return place < 0 ? moveOrder.length : place
}

function moveOption(
  option: Pick<SearchOption, 'key' | 'label' | 'words' | 'weapon'>,
  isHit: (hit: StoryHit) => boolean,
) {
  return { ...option, group: 'move', isHit, isMatch: (moment) => saidHitsOf(moment).some(isHit) } satisfies SearchOption
}

const anyGadget = moveOption({ key: 'gadgets', label: 'Gadgets', words: ['items', 'thrown'] }, ({ weapon }) =>
  isGadget(weapon),
)

const isWeapon = ({ weapon }: WeaponOptions) => !isGadget(weapon.key)

const kinds = [
  moveOption({ key: 'lights', label: 'Lights', words: [] }, ({ code }) => lights.has(code)),
  moveOption({ key: 'airs', label: 'Airs', words: [] }, ({ code }) => airs.has(code)),
  moveOption({ key: 'sigs', label: 'Sigs', words: ['signatures'] }, ({ code }) => sigs.has(code)),
]

type Landed = { code: string; weapon: string; attacker: number | null }

function landedIn(moments: StoryMoment[]): Landed[] {
  return moments.flatMap((moment) =>
    saidHitsOf(moment)
      .filter(({ weapon }) => weapon !== '')
      .map(({ code, weapon }) => ({ code, weapon, attacker: moment.attacker })),
  )
}

// each value once, the most frequent first
function byCount(values: string[]): string[] {
  const counts = new Map<string, number>()

  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1)
  }

  return [...counts].toSorted(([, left], [, right]) => right - left).map(([value]) => value)
}

const bareHands = 'Unarmed'

// a player's weapons stand together, in the order of the players
function weaponsIn(landed: Landed[], players: SummaryPlayer[]): string[] {
  const inOrder = players.flatMap(({ slot }) =>
    byCount(landed.filter(({ attacker }) => attacker === slot).map(({ weapon }) => weapon)),
  )

  const armed = [...new Set(inOrder)].filter((weapon) => weapon !== bareHands)

  return inOrder.includes(bareHands) ? [...armed, bareHands] : armed
}

function weaponOptionsOf(weapon: string, landed: Landed[]): WeaponOptions {
  const label = weaponLabel(weapon)
  const codes = byCount(landed.filter((hit) => hit.weapon === weapon).map(({ code }) => code))

  return {
    weapon: moveOption(
      { key: weapon, label, words: isGadget(weapon) ? [weapon, ...codes] : [weapon], weapon },
      (hit) => hit.weapon === weapon,
    ),
    moves: codes
      .toSorted((left, right) => placeOf(left) - placeOf(right))
      .map((code) =>
        moveOption(
          { key: `${weapon} ${code}`, label: code, words: [...(longNames[code] ?? []), label, weapon], weapon },
          (hit) => hit.weapon === weapon && hit.code === code,
        ),
      ),
  }
}

function anywhereOf(landed: Landed[]): SearchOption[] {
  const weaponsOf = (code: string) => new Set(landed.filter((hit) => hit.code === code).map(({ weapon }) => weapon))

  return byCount(landed.map(({ code }) => code))
    .filter((code) => weaponsOf(code).size > 1)
    .map((code) =>
      moveOption({ key: `any ${code}`, label: code, words: longNames[code] ?? [] }, (hit) => hit.code === code),
    )
}

// the face of who landed the hit
export function byPlayer({ slot, name }: SummaryPlayer): SearchOption {
  return {
    group: 'by',
    key: `by ${slot}`,
    label: name,
    words: ['by'],
    slot,
    isMatch: ({ attacker }) => attacker === slot,
  }
}

function onPlayer({ slot, name }: SummaryPlayer): SearchOption {
  return { group: 'on', key: `on ${slot}`, label: name, words: ['on'], slot, isMatch: ({ victim }) => victim === slot }
}

export function matchOptionsOf(story: MatchStory): MatchOptions {
  const { moments, players } = story
  const landed = landedIn(moments)
  const isThere = (option: SearchOption) => moments.some(option.isMatch)
  const used = weaponsIn(landed, players).map((weapon) => weaponOptionsOf(weapon, landed))

  return {
    by: players.map(byPlayer),
    // with two, a hit on one is a hit by the other
    on: players.length > 2 ? players.map(onPlayer).filter(isThere) : [],
    result: resultsOf(story).filter(isThere),
    began: beginnings.map((began): SearchOption => ({ words: [], ...began, group: 'began' })).filter(isThere),
    kinds: kinds.filter(isThere),
    weapons: used.filter(isWeapon),
    gadgets: [anyGadget, ...used.filter((each) => !isWeapon(each)).map(({ weapon }) => weapon)].filter(isThere),
    anywhere: anywhereOf(landed.filter(({ weapon }) => !isGadget(weapon))),
  }
}
