import { Fragment, useState } from 'react'
import { panelGround } from '../overview/panel-look'
import type { DodgeGroup } from './dodge-parts'
import { countPart, wayWords } from './dodge-parts'
import type { DodgeWay } from './dodge-ways'
import { dodgeWays } from './dodge-ways'
import { PlayerArt } from './PlayerArt'
import { isAbout, PunishedFigure } from './PunishedFigure'
import { RingChart, readRing } from './RingChart'
import { ringFrame } from './ring-geometry'
import { acrossOf, downOf, unitsOf } from './ring-place'
import { SideWords } from './SideWords'
import { narrowWords, wideWords } from './side-place'
import { stanceStepOf } from './stance'
import { WayMarks } from './WayMarks'
import type { WaysProps } from './ways-props'

const { size, middle } = ringFrame

// it grows and shrinks with the drawing, down to what can still be read
const middleSize = { fontSize: 'max(0.75rem, 3.5cqw)' }

// a whole body is this wide, in the middle as at the far right. up to three enemies stand one over the other at
// that size, and more of them are smaller together with the player, so everybody in a panel is one size
const bodySize = ringFrame.towardsRoom
const bodiesRoom = 300

function bodySizeFor(enemyCount: number): number {
  return Math.min(bodySize, Math.floor(bodiesRoom / Math.max(enemyCount, 1)))
}

// everybody in the panel is drawn the same way: standing, or all as portraits when one of them can't be
type Bodies = Pick<WaysProps, 'players' | 'replay'> & { size: number; stepOf: (slot: number) => number | null }

function bodiesOf({ players, replay, slots, enemies }: WaysProps): Bodies {
  const canAllStand = slots.every((slot) => stanceStepOf(replay.source, slot) !== null)

  return {
    players,
    replay,
    size: bodySizeFor(enemies.length),
    stepOf: (slot) => (canAllStand ? stanceStepOf(replay.source, slot) : null),
  }
}

function Body({ bodies, slot, facesRight }: { bodies: Bodies; slot: number; facesRight: boolean }) {
  return (
    <PlayerArt
      players={bodies.players}
      replay={bodies.replay}
      slot={slot}
      step={bodies.stepOf(slot)}
      width={unitsOf(bodies.size)}
      facesRight={facesRight}
    />
  )
}

// the enemies at the far right, where the piece straight at them points, each as large as the player and looking
// back at them
function Enemies({ enemies, bodies }: { enemies: number[]; bodies: Bodies }) {
  return (
    <div
      className="pointer-events-none absolute inset-y-0 right-0 flex flex-col items-center justify-center"
      style={{ width: acrossOf(ringFrame.towardsRoom) }}
    >
      {enemies.map((enemy) => (
        <Body key={enemy} bodies={bodies} slot={enemy} facesRight={false} />
      ))}
    </div>
  )
}

// the six ways whose own count stands nowhere: a side's figure is for its three ways together
const unsaid = new Set<DodgeGroup>(['up-out', 'out', 'down-out', 'up-in', 'in', 'down-in'])

// a way straight at the enemy has its side's name, so it is told apart from the side
function unsaidWords(way: DodgeWay, who: string): string {
  return way === 'in' || way === 'out' ? `straight ${wayWords(way, who)}` : wayWords(way, who)
}

// the word every figure of the panel is about, once, over the top left of the drawing, and in a line of its own on a
// small screen. while a way with no figure of its own is looked at, that way and its figure stand under it
function PanelLine({ dodges, who, slot, lit }: Pick<WaysProps, 'dodges' | 'who' | 'slot' | 'lit'>) {
  const way = dodgeWays.find((own) => own === lit && unsaid.has(own))

  return (
    <p className="pointer-events-none z-10 flex flex-col leading-6 font-bold text-strong xl:absolute xl:top-3 xl:left-4 xl:max-w-44">
      Dodges punished
      {way === undefined ? null : (
        <span className="text-sm leading-5">
          {unsaidWords(way, who)} <PunishedFigure count={countPart(way, dodges)} slot={slot} />
        </span>
      )}
    </p>
  )
}

type MiddleProps = Pick<WaysProps, 'dodges' | 'slot' | 'lit'> & { bodies: Bodies }

// the middle of the ring: the player, whole, looking at their enemies, and under them the figure of the dodges on
// the spot, which can only be the middle's there
function Middle({ dodges, slot, lit, bodies }: MiddleProps) {
  const count = countPart('spot', dodges)

  return (
    <div
      className="pointer-events-none absolute flex -translate-1/2 flex-col items-center"
      style={{ left: acrossOf(middle.x), top: downOf(middle.y) }}
    >
      <Body bodies={bodies} slot={slot} facesRight />
      {count.dodges.length > 0 ? (
        <span className={`leading-none font-bold ${isAbout('spot', lit) ? '' : 'opacity-35'}`} style={middleSize}>
          <PunishedFigure count={count} slot={slot} />
        </span>
      ) : null}
    </div>
  )
}

const ringShape = `${size.width}/${size.height}`

// which way the chosen row's dodges went and where they were punished, told from the enemy, who is always on the
// right: the three ways on that side went towards them, the three on the other side away, and up, down and on the
// spot stand between. every figure stands at what it counts, and together they are the row's
export function WaysPanel(props: WaysProps) {
  const { dodges, enemies, who, lit, kept, partPropsOf, slot } = props
  const ring = readRing(ringFrame, dodges)
  const bodies = bodiesOf(props)
  const [focused, setFocused] = useState<DodgeWay | null>(null)
  const sideProps = { dodges, who, slot, lit, kept, partPropsOf, ring }

  return (
    <div className={`relative flex min-h-0 flex-col rounded-xl p-3 ${panelGround}`}>
      <PanelLine dodges={dodges} who={who} slot={slot} lit={lit} />
      <div className="grid min-h-0 flex-1 place-items-center [container-type:size] max-xl:aspect-[470/428]">
        <div
          data-set="Dodges by way"
          className="relative [container-type:inline-size]"
          style={{ aspectRatio: ringShape, width: `min(100cqw, 100cqh * ${ringShape})` }}
        >
          <RingChart ring={ring} slot={slot} lit={lit} focused={focused} />
          <Middle dodges={dodges} slot={slot} lit={lit} bodies={bodies} />
          <Enemies enemies={enemies} bodies={bodies} />
          <WayMarks
            dodges={dodges}
            who={who}
            kept={kept}
            partPropsOf={partPropsOf}
            ring={ring}
            onFocused={setFocused}
          />
          {[wideWords, narrowWords].map((words) => (
            <Fragment key={words.wide}>
              <SideWords side="away" words={words} {...sideProps} />
              <SideWords side="towards" words={words} {...sideProps} />
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  )
}
