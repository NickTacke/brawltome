import type { SummaryPlayer } from '@brawltome/contracts'
import type { MatchPlayer } from '../../match-players'
import { moveCode } from '../../review/move-notation'
import type { MatchStory, StoryKo, StoryOpening, StorySide } from '../match-story'
import { isFall } from '../match-story'
import type { TeamHit } from '../replay/team-hits'
import type { TeamDamage } from '../stats/team-damage'
import { readTeamDamage } from '../stats/team-damage'

// what a number under the damage is about
export type StatKind = 'accuracy' | 'openings' | 'string' | 'taken' | 'team'

// a part of the board that has more to tell: the stocks, the damage or a stat
export type Topic = 'stocks' | 'damage' | StatKind

// whose stock a player took: an enemy's, a teammate's or their own
export type StockKind = 'enemy' | 'teammate' | 'own'

export type TakenStock = { ko: StoryKo; victim: SummaryPlayer; kind: StockKind }

// a piece of a player's damage: a weapon, or without one everything too small to name
export type DamagePiece = { weapon: string | null; damage: number }

export type Swings = { hit: number; thrown: number }

type WeaponSwings = Swings & { weapon: string }

export type BoardPlayer = {
  matchPlayer: MatchPlayer
  isWinner: boolean
  // every stock they took: their own, a teammate's, then the enemies'
  stocks: TakenStock[]
  damage: number
  // the weapon that did the most first, what is left last
  pieces: DamagePiece[]
  swings: Swings
  // the weapon swung most first
  weapons: WeaponSwings[]
  openings: number
  // the opening that did the most, which is what a string is on this page
  best: StoryOpening | null
  taken: number
  team: TeamDamage
}

type BoardSide = { side: StorySide; players: BoardPlayer[] }

export type Board = { sides: BoardSide[]; mostDamage: number }

// a weapon that did less of the board's most damage than this has no room for its icon
const smallestNamedShare = 0.06

function stockKindOf(ko: StoryKo): StockKind {
  if (isFall(ko)) {
    return 'own'
  }

  return ko.isByTeammate ? 'teammate' : 'enemy'
}

// a stock of their own first, as it is the odd one, and the enemies' last, where the eye ends
export const stockKinds: StockKind[] = ['own', 'teammate', 'enemy']

// a fall is the stock of the one who fell, and stands with them. each kind in the order they went
function stocksBy(slot: number, story: MatchStory): TakenStock[] {
  const stocks = story.kos.flatMap((ko) => {
    const kind = stockKindOf(ko)
    const taker = kind === 'own' ? ko.victim : ko.killer
    const victim = story.players.find((player) => player.slot === ko.victim)

    return victim && taker === slot ? { ko, victim, kind } : []
  })

  return stockKinds.flatMap((kind) => stocks.filter((stock) => stock.kind === kind))
}

function piecesOf({ weapons, damageDealt }: SummaryPlayer, mostDamage: number): DamagePiece[] {
  const named = weapons
    .filter(({ isWeapon, damage }) => isWeapon && damage >= mostDamage * smallestNamedShare)
    .map(({ weapon, damage }) => ({ weapon, damage }))
    .toSorted((left, right) => right.damage - left.damage)

  const rest = damageDealt - named.reduce((total, { damage }) => total + damage, 0)

  return Math.round(rest) > 0 ? [...named, { weapon: null, damage: rest }] : named
}

// a throw is no swing, and a gadget is only ever thrown
function weaponSwingsOf({ weapons, moves }: SummaryPlayer): WeaponSwings[] {
  const swung = weapons.flatMap(({ weapon, isWeapon }) => {
    const swings = moves.filter((move) => move.weapon === weapon && moveCode(move.label) !== 'Throw')
    const thrown = swings.reduce((total, { uses }) => total + uses, 0)
    const hit = swings.reduce((total, { usesLanded }) => total + usesLanded, 0)

    return isWeapon && thrown > 0 ? { weapon, hit, thrown } : []
  })

  return swung.toSorted((left, right) => right.thrown - left.thrown)
}

function boardPlayerOf(matchPlayer: MatchPlayer, story: MatchStory, team: TeamDamage, mostDamage: number): BoardPlayer {
  const { slot, player, insight } = matchPlayer
  const won = story.openings.filter((opening) => opening.attacker === slot)
  const [best] = won.toSorted((left, right) => right.damage - left.damage)

  return {
    matchPlayer,
    isWinner: player.isWinner,
    stocks: stocksBy(slot, story),
    damage: player.damageDealt,
    pieces: piecesOf(player, mostDamage),
    swings: { hit: insight.oddities.swingsHit, thrown: insight.oddities.swings },
    weapons: weaponSwingsOf(player),
    openings: won.length,
    best: best ?? null,
    taken: player.damageTaken,
    team,
  }
}

// everybody by side, the winners first as everywhere on the page. the team hits come with the replay; without them
// the team damage is a number alone
export function readBoard(matchPlayers: MatchPlayer[], story: MatchStory, teamHits: TeamHit[] = []): Board {
  const teams = readTeamDamage(matchPlayers, story, teamHits)
  const mostDamage = Math.max(0, ...matchPlayers.map(({ player }) => player.damageDealt))

  const players = matchPlayers.flatMap((matchPlayer) => {
    const team = teams.find(({ player }) => player.slot === matchPlayer.slot)

    return team ? boardPlayerOf(matchPlayer, story, team, mostDamage) : []
  })

  const sides = story.sides.map((side) => ({
    side,
    players: players.filter(({ matchPlayer }) => side.players.some(({ slot }) => slot === matchPlayer.slot)),
  }))

  return { sides, mostDamage }
}
