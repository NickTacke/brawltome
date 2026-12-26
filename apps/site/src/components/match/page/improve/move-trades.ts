import type { SummaryPlayer } from '@brawltome/contracts'
import type { MatchStory, StoryMoment } from '../match-story'
import { moveOf } from '../player/fixes'
import { damageOf, hardestFirst, momentsLostBy } from '../player/own-moments'
import type { UsedMove, UsedWeapon } from '../player/used-moves'
import { readUsedWeapons } from '../player/used-moves'

// a move with what it gave and what it cost: the openings an enemy won on it
export type MoveTrade = UsedMove & { cost: number; punished: StoryMoment[] }

export type WeaponTrades = Pick<UsedWeapon, 'weapon' | 'damage'> & { cost: number; trades: MoveTrade[] }

const mostShown = 6
const weaponsShown = 2

function punishedOn(lost: StoryMoment[], { hit }: UsedMove, player: SummaryPlayer): StoryMoment[] {
  const punished = lost.filter(({ lead }) => {
    if (!lead?.action || (lead.kind !== 'whiff' && lead.kind !== 'swing')) {
      return false
    }

    const own = moveOf(lead.action, player)

    return own.code === hit.code && own.weapon === hit.weapon
  })

  return hardestFirst(punished)
}

// the two weapons that did the most, with the moves that did or cost the most
export function readWeaponTrades(story: MatchStory, player: SummaryPlayer): WeaponTrades[] {
  const lost = momentsLostBy(story, player.slot)

  return readUsedWeapons(story, player)
    .filter(({ isWeapon, weapon }) => isWeapon && weapon !== 'Unarmed')
    .slice(0, weaponsShown)
    .map(({ weapon, damage, moves }) => {
      const trades = moves
        .map((move) => {
          const punished = punishedOn(lost, move, player)

          return { ...move, punished, cost: damageOf(punished) }
        })
        .filter((trade) => trade.damage > 0 || trade.cost > 0)

      return {
        weapon,
        damage,
        cost: trades.reduce((total, trade) => total + trade.cost, 0),
        trades: trades
          .toSorted((left, right) => Math.max(right.damage, right.cost) - Math.max(left.damage, left.cost))
          .slice(0, mostShown),
      }
    })
}
