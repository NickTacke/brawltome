import { useMemo } from 'react'
import { formatDamage } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import { slotColour } from '../../match-styles'
import { WeaponIcon } from '../../WeaponIcon'
import { weaponLabel } from '../../weapon-label'
import { useClipMarks } from '../clips/clip-marks'
import type { MatchStory, StoryMoment } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { StatSection } from '../stats/StatSection'
import type { MomentClips } from './clips-of'
import { clipsOfMoments, readMomentClips } from './clips-of'
import { MarkFilm } from './MarkFilm'
import type { MoveTrade } from './move-trades'
import { readWeaponTrades } from './move-trades'

type TradeBarProps = {
  damage: number
  most: number
  colour: string
  word: string
  moments: StoryMoment[]
  clips: MomentClips
}

function TradeBar({ damage, most, colour, word, moments, clips }: TradeBarProps) {
  const mark = useClipMarks('float')
  const own = useMemo(() => clipsOfMoments(clips, moments), [clips, moments])
  const props = own.length > 0 ? mark(own) : { disabled: true }

  return (
    <button
      type="button"
      className="group flex h-7 w-full items-center gap-3 text-left enabled:cursor-pointer"
      {...props}
    >
      <span
        className="block h-full min-w-[3px] flex-none rounded-[5px] transition-[filter] duration-100 group-enabled:group-hover:brightness-125"
        style={{
          width: `calc((100% - 9rem) * ${damage / most})`,
          background: damage > 0 ? colour : 'rgb(255 255 255 / 0.12)',
        }}
      />
      <span className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span className={`numeric text-xl leading-none font-bold ${damage > 0 ? 'text-strong' : 'text-soft'}`}>
          {formatDamage(damage)}
        </span>
        <span className="text-sm text-soft">{word}</span>
      </span>
    </button>
  )
}

type TradeRowProps = { trade: MoveTrade; most: number; slot: number; clips: MomentClips }

function TradeRow({ trade, most, slot, clips }: TradeRowProps) {
  const { hit, uses, landed, damage, cost, moments, punished } = trade
  const enemy = punished[0]?.attacker ?? null

  return (
    <div data-set={hit.code} className="grid min-h-[3.9rem] grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-5">
      <div>
        <span className="block text-xl leading-tight font-bold text-strong">{hit.code}</span>
        <span className="mt-0.5 block text-sm text-soft tabular-nums">
          {landed} of {uses} hit
        </span>
      </div>
      <div className="grid gap-1">
        {damage > 0 ? (
          <TradeBar
            damage={damage}
            most={most}
            colour={slotColour(slot)}
            word="dealt"
            moments={moments}
            clips={clips}
          />
        ) : null}
        {enemy === null ? null : (
          <TradeBar
            damage={cost}
            most={most}
            colour={slotColour(enemy)}
            word="taken"
            moments={punished}
            clips={clips}
          />
        )}
      </div>
    </div>
  )
}

type MovesTradeProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

// what each move gave a player and what it cost them, a weapon beside the other
export function MovesTrade({ story, replay, picked }: MovesTradeProps) {
  const { slot, player } = picked
  const weapons = useMemo(() => readWeaponTrades(story, player), [story, player])
  const clips = useMemo(() => readMomentClips(story, slot), [story, slot])
  const most = Math.max(1, ...weapons.flatMap(({ trades }) => trades.flatMap(({ damage, cost }) => [damage, cost])))

  return (
    <StatSection id="moves" title="Moves">
      <div className="grid gap-x-16 gap-y-10 xl:grid-cols-2">
        {weapons.map(({ weapon, trades }) => (
          <div key={weapon}>
            <h3 className="mb-5 flex items-center gap-3 text-xl font-bold text-strong">
              <WeaponIcon weapon={weapon} className="size-8" isDecorative />
              {weaponLabel(weapon)}
            </h3>
            <div className="grid gap-4">
              {trades.map((trade) => (
                <TradeRow key={trade.hit.code} trade={trade} most={most} slot={slot} clips={clips} />
              ))}
            </div>
          </div>
        ))}
      </div>
      {replay ? <MarkFilm replay={replay} captionOf={clips.captionOf} /> : null}
    </StatSection>
  )
}
