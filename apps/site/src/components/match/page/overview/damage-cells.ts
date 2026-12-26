import { formatDamage } from '../../match-format'
import { weaponLabel } from '../../weapon-label'
import type { Clip } from '../clips/clip'
import type { MatchStory, StoryMoment } from '../match-story'
import { hardestFirst } from '../player/own-moments'
import type { UsedMove, UsedWeapon } from '../player/used-moves'
import { readUsedWeapons } from '../player/used-moves'
import type { BoardPlayer, DamagePiece } from './board'
import { clipsOfEach } from './clips-of-each'
import type { FilmCell } from './film-cell'
import { mostCells } from './film-cell'

// the cells before the one that sums up what is left
const mostNamed = mostCells - 1

function isCounted({ damage }: { damage: number }): boolean {
  return Math.round(damage) > 0
}

function totalOf(parts: Array<{ damage: number }>): number {
  return parts.reduce((total, { damage }) => total + damage, 0)
}

// what the named cells leave of a piece: moves too small to show, and damage the insights credit to no move
function otherCell(key: string, damage: number): FilmCell[] {
  if (Math.round(damage) <= 0) {
    return []
  }

  const detail = { figure: formatDamage(damage) }

  return [{ key: `${key}-other`, face: null, weapon: null, title: 'Other', detail, share: null, clip: null }]
}

function moveCell(weapon: string, { hit, uses, damage }: UsedMove, clip: Clip | null): FilmCell {
  return {
    key: `move-${weapon}-${hit.code}-${uses}-${damage}`,
    face: null,
    weapon: null,
    title: hit.code,
    detail: { figure: formatDamage(damage) },
    share: null,
    clip,
  }
}

// a weapon by its moves, the one that did the most first
function moveCells(
  story: MatchStory,
  { weapon, damage }: DamagePiece & { weapon: string },
  used: UsedWeapon[],
): FilmCell[] {
  const moves = used.find((entry) => entry.weapon === weapon)?.moves.filter(isCounted) ?? []
  const shown = moves.slice(0, mostNamed)

  const clips = clipsOfEach(
    story,
    shown.map(({ moments }) => moments),
  )

  const cells = shown.map((move, index) => moveCell(weapon, move, clips[index] ?? null))

  return [...cells, ...otherCell(weapon, damage - totalOf(shown))]
}

// a moment two moves were part of counts once
function momentsOf({ moves }: UsedWeapon): StoryMoment[] {
  return hardestFirst([...new Set(moves.flatMap(({ moments }) => moments))])
}

// what stands in no piece of its own, by what it was done with
function restCells(story: MatchStory, { pieces }: BoardPlayer, damage: number, used: UsedWeapon[]): FilmCell[] {
  const named = new Set(pieces.map(({ weapon }) => weapon))
  const others = used.filter((entry) => !named.has(entry.weapon) && isCounted(entry)).slice(0, mostNamed)

  const clips = clipsOfEach(story, others.map(momentsOf))

  const cells = others.map((entry, index) => ({
    key: `rest-${entry.weapon}`,
    face: null,
    weapon: entry.weapon,
    title: weaponLabel(entry.weapon),
    detail: { figure: formatDamage(entry.damage) },
    share: null,
    clip: clips[index] ?? null,
  }))

  return [...cells, ...otherCell('rest', damage - totalOf(others))]
}

// what one piece of a player's damage is made of
export function damageCellsOf(player: BoardPlayer, piece: DamagePiece, story: MatchStory): FilmCell[] {
  const used = readUsedWeapons(story, player.matchPlayer.player)
  const { weapon, damage } = piece

  return weapon === null ? restCells(story, player, damage, used) : moveCells(story, { weapon, damage }, used)
}
