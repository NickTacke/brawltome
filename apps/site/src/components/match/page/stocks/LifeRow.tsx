import type { SummaryPlayer } from '@brawltome/contracts'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour, slotColour } from '../../match-styles'
import { WeaponIcon } from '../../WeaponIcon'
import type { StoryMoment } from '../match-story'
import type { Lesson } from '../player/lessons'
import type { Life } from '../player/lives'
import { damageOf } from '../player/own-moments'
import type { MomentClips } from './moment-clips'
import { figure, Piece } from './Piece'

function KoWords({ end }: { end: StoryMoment | null }) {
  const ko = end?.ko

  if (!end || !ko) {
    return <span className="text-soft">Survived</span>
  }

  return (
    <span className="flex items-center gap-1.5 text-soft">
      {ko.weapon ? <WeaponIcon weapon={ko.weapon} className="size-4" isDecorative /> : null}
      <span className="font-semibold text-text">{ko.code ?? (ko.isByTeammate ? 'Teammate' : 'KO')}</span> at{' '}
      {momentClock(end.startMs)}
    </span>
  )
}

const smallestRest = 3

// what the bar of a stock is as long as
export function takenBy({ stock, lost }: Life): number {
  return Math.max(stock.damageTaken, damageOf(lost))
}

type RestPieceProps = { damage: number; isLit: boolean; teammates: SummaryPlayer[] }

// the damage no enemy's opening did. where the word doesn't fit, the face of the only teammate says whose it is
function RestPiece({ damage, isLit, teammates }: RestPieceProps) {
  const [only] = teammates.length === 1 ? teammates : []

  return (
    <span
      className={`@container flex min-w-0 basis-0 items-center bg-white/15 transition-opacity duration-100 ${isLit ? '' : 'opacity-20'}`}
      style={{ flexGrow: damage }}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1.5 px-2.5 text-strong @max-[2.4rem]:items-center @max-[2.4rem]:px-0">
        <span className={figure}>{formatDamage(damage)}</span>
        <span className="hidden text-[0.8125rem] leading-none font-semibold whitespace-nowrap @[5.6rem]:block">
          {teammates.length > 0 ? 'Teammate' : 'Other'}
        </span>
        {only ? (
          <span className="hidden @[1.25rem]:block @[5.6rem]:hidden">
            <LegendMark player={only} slot={only.slot} className="size-4 rounded-sm" />
          </span>
        ) : null}
      </span>
    </span>
  )
}

// what a stock was lost at, or what it had taken at the end
function TakenFigure({ life }: { life: Life }) {
  const { end, stock } = life
  const damage = end?.ko?.damage ?? stock.damageTaken

  return (
    <span className="flex items-baseline justify-end gap-2 whitespace-nowrap">
      {end?.ko ? <span className="font-bold text-strong">KO</span> : null}
      <span
        className="numeric text-[2.45rem] leading-none font-bold tracking-tight max-sm:text-[2rem]"
        style={{ color: damageTextColour(damage) }}
      >
        {formatDamage(damage)}
      </span>
    </span>
  )
}

function DealtFigure({ life, slot }: { life: Life; slot: number }) {
  return (
    <span className="text-sm whitespace-nowrap text-soft">
      <span className="numeric text-lg leading-none font-bold" style={{ color: slotColour(slot) }}>
        {formatDamage(damageOf(life.won))}
      </span>{' '}
      dealt
    </span>
  )
}

type BarProps = {
  life: Life
  players: SummaryPlayer[]
  clips: MomentClips
  // the most damage of all the bars
  mostDamage: number
  isLit: (moment: StoryMoment) => boolean
}

type TakenBarProps = BarProps & {
  // the most a stock took, which fills the width of a phone
  mostTaken: number
  lit: Lesson | null
  teammates: SummaryPlayer[]
}

function TakenBar({ life, players, clips, mostDamage, mostTaken, isLit, lit, teammates }: TakenBarProps) {
  const { lost, stock } = life
  const fromEnemies = damageOf(lost)
  const rest = stock.damageTaken - fromEnemies
  const taken = takenBy(life)
  const litMove = lit?.key === 'enemy-move' ? lit.hit : null

  return (
    <div className="flex h-[4.25rem] items-center gap-4">
      <div
        className="flex h-full w-[calc((100%-8.5rem)*var(--share))] flex-none gap-[3px] overflow-hidden rounded-md max-sm:w-[calc(100%*var(--phone-share))]"
        style={{ '--share': taken / mostDamage, '--phone-share': taken / mostTaken }}
      >
        {lost.map((moment) => (
          <Piece
            key={moment.key}
            moment={moment}
            players={players}
            clips={clips}
            set={lost}
            isLit={isLit(moment)}
            isThick
            litMove={litMove}
          />
        ))}
        {rest >= smallestRest ? <RestPiece damage={rest} isLit={!lit} teammates={teammates} /> : null}
      </div>
      <span className="max-sm:hidden">
        <TakenFigure life={life} />
      </span>
    </div>
  )
}

// a phone has no room to press its pieces, so there it is only the figure
function DealtBar({ life, players, clips, mostDamage, isLit, slot }: BarProps & { slot: number }) {
  const { won } = life

  return (
    <div className="flex h-6 items-center gap-4 max-sm:hidden">
      {won.length > 0 ? (
        <div
          className="flex h-full w-[calc((100%-8.5rem)*var(--share))] flex-none gap-[3px] overflow-hidden rounded-[5px]"
          style={{ '--share': damageOf(won) / mostDamage }}
        >
          {won.map((moment) => (
            <Piece
              key={moment.key}
              moment={moment}
              players={players}
              clips={clips}
              set={won}
              isLit={isLit(moment)}
              isThick={false}
              litMove={null}
            />
          ))}
        </div>
      ) : null}
      <DealtFigure life={life} slot={slot} />
    </div>
  )
}

type LifeRowProps = {
  life: Life
  players: SummaryPlayer[]
  mostDamage: number
  mostTaken: number
  // the habit whose times are lit
  lit: Lesson | null
  clips: MomentClips
  slot: number
  teammates: SummaryPlayer[]
  word: string
}

// one stock: what took it, and under it what the player dealt meanwhile
export function LifeRow({ life, players, mostDamage, mostTaken, lit, clips, slot, teammates, word }: LifeRowProps) {
  const { number, end } = life
  // a stock that went early is all of it
  const isWholeLit = lit?.key === 'early' && end !== null && lit.moments.includes(end)

  const bar = {
    life,
    players,
    clips,
    mostDamage,
    isLit: (moment: StoryMoment) => !lit || isWholeLit || lit.moments.includes(moment),
  }

  return (
    <div
      data-set={`${word} ${number}`}
      className="grid grid-cols-[10rem_minmax(0,1fr)] items-start gap-x-6 max-lg:grid-cols-1 max-lg:gap-y-3"
    >
      <div className="max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:items-baseline">
        <h3 className="text-xl leading-tight font-bold text-strong">
          {word} {number}
        </h3>
        <span className="sm:hidden">
          <TakenFigure life={life} />
        </span>
        <p className="mt-1.5 text-sm">
          <KoWords end={life.end} />
        </p>
        <span className="text-right sm:hidden">
          <DealtFigure life={life} slot={slot} />
        </span>
      </div>
      <div className="grid gap-1.5">
        <TakenBar {...bar} mostTaken={mostTaken} lit={lit} teammates={teammates} />
        <DealtBar {...bar} slot={slot} />
      </div>
    </div>
  )
}
