import { formatDamage, momentClock } from '../../match-format'
import { clipOfOpening } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory, StoryOpening } from '../match-story'
import { koAfter } from './kill-chances'
import { MarkText } from './MarkText'
import { markPress, markStyle } from './mark-look'
import type { LedgerRow } from './opening-ledger'

// the longest bar leaves this much for its damage in numbers
const roomAfter = '4.5rem'

type OpeningMarkProps = { opening: StoryOpening; story: MatchStory; longest: number; isTabStop: boolean }

// one opening, as wide as its damage and named after the hit it began with
function OpeningMark({ opening, story, longest, isTabStop }: OpeningMarkProps) {
  const mark = useClipMarks()
  const { damage, startMs, attacker, hits } = opening
  const ko = koAfter(story, opening)
  const code = hits[0]?.code ?? ''

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(startMs)}, ${code} for ${formatDamage(damage)}${ko ? ', KO' : ''}`}
      className={`h-full min-w-1 ${markPress}`}
      style={{
        width: `calc((100% - ${roomAfter}) * ${damage / longest})`,
        ...markStyle(attacker, ko ? 'ko' : 'hit'),
      }}
      {...mark([ko ? { ...clipOfOpening(story, opening), ko, endMs: ko.timeMs } : clipOfOpening(story, opening)])}
    >
      <MarkText>{code}</MarkText>
    </button>
  )
}

type BarProps = { way: 'won' | 'lost'; openings: StoryOpening[]; damage: number; longest: number; story: MatchStory }

function Bar({ way, openings, damage, longest, story }: BarProps) {
  return (
    <div className="flex h-6 items-center gap-3">
      <span
        className={`w-5 shrink-0 text-right tabular-nums ${openings.length > 0 ? 'font-bold text-strong' : 'text-soft'}`}
      >
        {openings.length}
      </span>
      <div
        role="toolbar"
        tabIndex={-1}
        aria-label={`${openings.length} ${way} for ${formatDamage(damage)} damage`}
        onKeyDown={walkMarks}
        className="flex h-full min-w-0 flex-1 gap-0.5 outline-none"
      >
        {openings.map((opening, index) => (
          <OpeningMark key={opening.index} opening={opening} story={story} longest={longest} isTabStop={index === 0} />
        ))}
        {damage > 0 ? (
          <span className="self-center pl-1.5 text-[0.8125rem] text-soft tabular-nums">{formatDamage(damage)}</span>
        ) : null}
      </div>
    </div>
  )
}

// a real minus sign, as wide as the plus in tabular figures
function formatNet(damage: number): string {
  const rounded = Math.round(damage)

  if (rounded > 0) {
    return `+${rounded}`
  }

  return rounded < 0 ? `−${Math.abs(rounded)}` : '0'
}

type CauseRowProps = { row: LedgerRow; longest: number; story: MatchStory }

// a way to get the first hit: what it won the player over what it cost them
export function CauseRow({ row, longest, story }: CauseRowProps) {
  const netLook = Math.round(row.netDamage) > 0 ? 'text-strong' : 'text-soft'

  return (
    <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-4 max-sm:grid-cols-1">
      <div className="flex justify-between gap-3 max-sm:mb-1.5 sm:block">
        <h3 className="leading-6 font-semibold text-text">{row.label}</h3>
        <span className={`leading-6 font-bold tabular-nums ${netLook}`}>{formatNet(row.netDamage)}</span>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-1">
        <Bar way="won" openings={row.won} damage={row.damageWon} longest={longest} story={story} />
        <Bar way="lost" openings={row.lost} damage={row.damageLost} longest={longest} story={story} />
      </div>
    </div>
  )
}
