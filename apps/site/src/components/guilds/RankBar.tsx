import type { GuildContract } from '@brawltome/contracts'
import { HoverReveal } from '../player/HoverReveal'
import { tierColour } from '../player/player-format'
import { aboveRowLinkStyle } from '../table-styles'

type Tiers = GuildContract['oneVsOne']['tiers']

// the ranked members that fill the bar, so every bar shares a scale. the most any guild had was 99 in December 2026
const fullBarMembers = 100

// from the best rank down
const ranks: ReadonlyArray<{ key: keyof Tiers; name: string; colour: string }> = [
  { key: 'valhallan', name: 'Valhallan', colour: tierColour('Valhallan') },
  { key: 'diamond', name: 'Diamond', colour: tierColour('Diamond') },
  { key: 'platinum', name: 'Platinum', colour: tierColour('Platinum') },
  { key: 'gold', name: 'Gold', colour: tierColour('Gold') },
  { key: 'silverOrLower', name: 'Silver or lower', colour: '#76839a' },
]

export function RankBar({ tiers }: { tiers: Tiers }) {
  const held = ranks.map((rank) => ({ ...rank, count: tiers[rank.key] })).filter(({ count }) => count > 0)
  const rankedMembers = held.reduce((sum, { count }) => sum + count, 0)

  if (rankedMembers === 0) {
    return null
  }

  const split = held.map(({ name, count }) => `${count} ${name}`).join(', ')

  // a share of the cell, which the button around the bar has no width to give
  const width = `${Math.min(rankedMembers / fullBarMembers, 1) * 100}cqi`

  return (
    <span className={`flex ${aboveRowLinkStyle}`}>
      <HoverReveal
        label={`${rankedMembers} ranked members: ${split}`}
        trigger={
          <span className="flex h-2 gap-0.5 md:h-2.5" style={{ width }}>
            {held.map(({ key, colour, count }) => (
              <span
                key={key}
                className="min-w-1.5 opacity-75 first:rounded-l-full last:rounded-r-full"
                style={{ flex: count, background: colour }}
              />
            ))}
          </span>
        }
      >
        <span className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 px-2 py-1.5 text-sm whitespace-nowrap">
          {held.map(({ key, name, colour, count }) => (
            <span key={key} className="contents">
              <span className="text-right numeric font-bold" style={{ color: colour }}>
                {count}
              </span>
              <span className="font-medium text-text">{name}</span>
            </span>
          ))}
        </span>
      </HoverReveal>
    </span>
  )
}
