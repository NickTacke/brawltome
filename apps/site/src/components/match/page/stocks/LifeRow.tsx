import type { SummaryPlayer } from '@brawltome/contracts'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour, slotColour } from '../../match-styles'
import { WeaponIcon } from '../../WeaponIcon'
import type { StoryMoment } from '../match-story'
import type { Lesson } from '../player/lessons'
import type { Life } from '../player/lives'
import { damageOf } from '../player/own-moments'
import type { MomentClips } from './moment-clips'
import { Piece } from './Piece'

function KoWords({ life }: { life: Life }) {
  const ko = life.end?.ko

  if (!ko) {
    return <span className="text-soft">Survived</span>
  }

  return (
    <span className="flex items-center gap-1.5 text-soft">
      {ko.weapon ? <WeaponIcon weapon={ko.weapon} className="size-4" isDecorative /> : null}
      <span className="font-semibold text-text">{ko.code ?? (ko.isByTeammate ? 'Teammate' : 'KO')}</span> at{' '}
      {momentClock(ko.timeMs)}
    </span>
  )
}

const smallestRest = 3

// the damage no enemy's opening did
function RestPiece({ damage, isLit, hasTeams }: { damage: number; isLit: boolean; hasTeams: boolean }) {
  return (
    <span
      className={`@container flex min-w-0 basis-0 items-center bg-white/15 transition-opacity duration-100 ${isLit ? '' : 'opacity-20'}`}
      style={{ flexGrow: damage }}
    >
      <span className="flex flex-col gap-1.5 px-2.5 text-strong">
        <span className="numeric hidden text-xl leading-none font-bold @[2.6rem]:block">{formatDamage(damage)}</span>
        <span className="hidden text-[0.8125rem] leading-none font-semibold whitespace-nowrap @[5.6rem]:block">
          {hasTeams ? 'Teammate' : 'Other'}
        </span>
      </span>
    </span>
  )
}

type BarProps = {
  life: Life
  players: SummaryPlayer[]
  clips: MomentClips
  // as wide as its damage beside the most of all the bars
  widthOf: (damage: number) => string
  isLit: (moment: StoryMoment) => boolean
}

type TakenBarProps = BarProps & { hasLesson: boolean; hasTeams: boolean }

function TakenBar({ life, players, clips, widthOf, isLit, hasLesson, hasTeams }: TakenBarProps) {
  const { lost, end, stock } = life
  const fromEnemies = damageOf(lost)
  const rest = stock.damageTaken - fromEnemies
  const endDamage = end?.ko?.damage ?? stock.damageTaken

  return (
    <div className="flex h-[4.25rem] items-center gap-4 max-sm:h-14 max-sm:gap-2">
      <div
        className="flex h-full flex-none gap-[3px] overflow-hidden rounded-md"
        style={{ width: widthOf(Math.max(stock.damageTaken, fromEnemies)) }}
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
          />
        ))}
        {rest >= smallestRest ? <RestPiece damage={rest} isLit={!hasLesson} hasTeams={hasTeams} /> : null}
      </div>
      <span className="flex items-baseline gap-2 whitespace-nowrap">
        {end?.ko ? <span className="font-bold text-strong max-sm:hidden">KO</span> : null}
        <span
          className="numeric text-[2.45rem] leading-none font-bold tracking-tight max-sm:text-2xl"
          style={{ color: damageTextColour(endDamage) }}
        >
          {formatDamage(endDamage)}
        </span>
      </span>
    </div>
  )
}

function DealtBar({ life, players, clips, widthOf, isLit, slot }: BarProps & { slot: number }) {
  const { won } = life
  const dealt = damageOf(won)

  return (
    <div className="flex h-6 items-center gap-4 max-sm:gap-2">
      {won.length > 0 ? (
        <div
          className="flex h-full flex-none gap-[3px] overflow-hidden rounded-[5px]"
          style={{ width: widthOf(dealt) }}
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
            />
          ))}
        </div>
      ) : null}
      <span className="text-sm whitespace-nowrap text-soft">
        <span className="numeric text-lg leading-none font-bold" style={{ color: slotColour(slot) }}>
          {formatDamage(dealt)}
        </span>
        <span className="max-sm:hidden"> dealt</span>
      </span>
    </div>
  )
}

type LifeRowProps = {
  life: Life
  players: SummaryPlayer[]
  mostDamage: number
  // the habit whose times are lit
  lit: Lesson | null
  clips: MomentClips
  slot: number
  hasTeams: boolean
  word: string
}

// one stock: what took it, and under it what the player dealt meanwhile
export function LifeRow({ life, players, mostDamage, lit, clips, slot, hasTeams, word }: LifeRowProps) {
  const { number, end } = life
  // a stock that went early is all of it
  const isWholeLit = lit?.key === 'early' && end !== null && lit.moments.includes(end)

  const bar = {
    life,
    players,
    clips,
    widthOf: (damage: number) => `calc((100% - var(--figure-room)) * ${damage / mostDamage})`,
    isLit: (moment: StoryMoment) => !lit || isWholeLit || lit.moments.includes(moment),
  }

  return (
    <div
      data-set={`${word} ${number}`}
      className="grid grid-cols-[10rem_minmax(0,1fr)] items-start gap-x-6 max-lg:grid-cols-1 max-lg:gap-y-3"
    >
      <div>
        <h3 className="text-xl leading-tight font-bold text-strong">
          {word} {number}
        </h3>
        <p className="mt-1.5 text-sm">
          <KoWords life={life} />
        </p>
      </div>
      <div className="grid gap-1.5 [--figure-room:8.5rem] max-sm:[--figure-room:3.75rem]">
        <TakenBar {...bar} hasLesson={lit !== null} hasTeams={hasTeams} />
        <DealtBar {...bar} slot={slot} />
      </div>
    </div>
  )
}
