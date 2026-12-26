import { formatDamage } from '../../match-format'
import type { BoardPlayer, StatKind } from './board'
import { Mark } from './Mark'
import type { PanelSize } from './panel-look'
import { panelLooks } from './panel-look'

type Stat = { kind: StatKind; figure: string; word: string }

// the order a fight goes in: what landed, how often that got them in and what came of it, then what it cost
function statsOf({ swings, openings, best, taken, team }: BoardPlayer, teamSize: number): Stat[] {
  const accuracy = swings.thrown > 0 ? Math.round((swings.hit / swings.thrown) * 100) : 0

  const stats: Stat[] = [
    { kind: 'accuracy', figure: `${accuracy}%`, word: 'Accuracy' },
    { kind: 'openings', figure: String(openings), word: 'Openings' },
    { kind: 'string', figure: formatDamage(best?.damage ?? 0), word: 'Best string' },
    { kind: 'taken', figure: formatDamage(taken), word: 'Damage taken' },
  ]

  if (teamSize < 2) {
    return stats
  }

  return [
    ...stats,
    { kind: 'team', figure: formatDamage(team.damage), word: teamSize > 2 ? 'To teammates' : 'To teammate' },
  ]
}

// the same columns in every panel, each as wide as its word needs, so a stat is at the same place for everybody
const columns = { 4: 'sm:grid-cols-[1fr_1fr_1.15fr_1.35fr]', 5: 'sm:grid-cols-[1fr_1fr_1.15fr_1.35fr_1.3fr]' }

// a finger can't point, so where one is used a quiet line says the number can be pressed
const pressSign =
  'pointer-coarse:underline pointer-coarse:decoration-white/25 pointer-coarse:decoration-dotted pointer-coarse:decoration-2 pointer-coarse:underline-offset-[0.3em]'

const statLook =
  '-mx-2 -my-1 flex flex-col items-start gap-1.5 justify-self-start rounded-md px-2 py-1 text-left transition-colors duration-100 hover:bg-white/[0.06] data-[open=true]:bg-white/[0.09]'

type StatRowProps = { player: BoardPlayer; size: PanelSize; teamSize: number }

// a player's numbers under their damage, each with its word. a press on one shows what is behind it
export function StatRow({ player, size, teamSize }: StatRowProps) {
  const { slot, player: summary } = player.matchPlayer
  const stats = statsOf(player, teamSize)
  const look = panelLooks[size]

  return (
    <div className={`grid grid-cols-3 gap-y-3 sm:gap-y-0 ${stats.length > 4 ? columns[5] : columns[4]}`}>
      {stats.map(({ kind, figure, word }) => (
        <Mark
          key={kind}
          slot={slot}
          part={{ topic: kind, at: 0 }}
          label={`${summary.name}, ${word.toLowerCase()} ${figure}`}
          className={statLook}
        >
          <span
            className={`numeric text-xl leading-none font-bold tracking-tight text-strong ${pressSign} ${look.stat}`}
          >
            {figure}
          </span>
          <span className={`text-xs leading-none whitespace-nowrap text-soft ${look.word}`}>{word}</span>
        </Mark>
      ))}
    </div>
  )
}
