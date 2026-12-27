import { useContext, useMemo, useRef } from 'react'
import type { MatchPlayer } from '../../match-players'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { StillsContext } from '../replay/stills'
import { StatSection } from '../stats/StatSection'
import type { Area } from './aim'
import { DodgeLayout } from './DodgeLayout'
import { DodgeListRow } from './DodgeListRow'
import type { DodgeShared } from './DodgeScreen'
import { DodgeScreen } from './DodgeScreen'
import { DodgesComing } from './DodgesComing'
import { readDodgeClips } from './dodge-clips'
import type { DodgeGroup } from './dodge-parts'
import { countPart, dodgeSides } from './dodge-parts'
import type { DodgeRow, ToldSet } from './dodge-rows'
import { readRows, tellPart } from './dodge-rows'
import { dodgeWays } from './dodge-ways'
import type { Dodge } from './dodges'
import { readDodges } from './dodges'
import { useDodgePick } from './use-dodge-pick'
import { WaysPanel } from './WaysPanel'

function enemiesIn(story: MatchStory, slot: number): number[] {
  const others = story.sides.filter(({ players }) => !players.some((own) => own.slot === slot))

  return others.flatMap(({ players }) => players.map((own) => own.slot))
}

// the enemies some dodges were about, the one most of them were about first
function enemiesOf(dodges: Dodge[]): number[] {
  const counts = new Map<number, number>()

  for (const { enemy } of dodges) {
    if (enemy !== null) {
      counts.set(enemy, (counts.get(enemy) ?? 0) + 1)
    }
  }

  return [...counts.entries()].toSorted((left, right) => right[1] - left[1]).map(([slot]) => slot)
}

// a name too long for a sentence in the panel
const longestName = 11

// the enemy in words: by name when the dodges were about one, who has a name that fits
function whoOf(story: MatchStory, enemies: number[]): string {
  const [only] = enemies
  const name = enemies.length === 1 ? story.players.find((player) => player.slot === only)?.name : undefined

  return name && name.length <= longestName ? name : 'the enemy'
}

// every way and both sides, as the panel can be asked about them
const groups: DodgeGroup[] = [...dodgeWays, ...dodgeSides]

// a row with its dodges told by the way they went, and the enemies they were about
type RowRead = {
  row: DodgeRow
  told: Map<DodgeGroup, ToldSet>
  enemies: number[]
  who: string
}

// everything the section says about a player's dodges, read once
function useDodgeRead(story: MatchStory, replay: MatchReplay | null, slot: number) {
  return useMemo(() => {
    const dodges = replay ? readDodges({ ...replay, enemiesOf: (own) => enemiesIn(story, own) }, slot) : []
    const clips = readDodgeClips(story, dodges)
    const read = { damageOf: (dodge: Dodge) => clips.clipOf(dodge).damage, punishOf: clips.punishOf }

    const rows = readRows(dodges, read).map((row): RowRead => {
      const enemies = enemiesOf(row.dodges)
      const who = whoOf(story, enemies)
      const told = new Map(groups.map((group) => [group, tellPart(row, countPart(group, row.dodges), who, read)]))

      return { row, told, enemies, who }
    })

    return { dodges, clips, rows }
  }, [story, replay, slot])
}

// the part of the page beside the list, where the picture and the graph are
function besideOf(list: HTMLElement | null): Area | null {
  const whole = list?.parentElement?.getBoundingClientRect()
  const own = list?.getBoundingClientRect()

  return whole && own ? { left: own.right, right: whole.right, top: whole.top, bottom: whole.bottom } : null
}

type DodgesSectionProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

type DodgesProps = { story: MatchStory; replay: MatchReplay; slot: number; read: ReturnType<typeof useDodgeRead> }

// the list of all dodges and every reason, one picture of what is chosen in it, and the ways its dodges went
function Dodges({ story, replay, slot, read }: DodgesProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const pick = useDodgePick('all', () => besideOf(listRef.current))
  const slots = useMemo(() => story.players.map((player) => player.slot), [story])
  const chosen = read.rows.find(({ row }) => row.key === pick.chosen) ?? read.rows[0]

  if (!chosen || read.dodges.length === 0) {
    return null
  }

  const shared: DodgeShared = { replay, clips: read.clips, players: story.players, slots, slot }
  const way = pick.way === null ? undefined : chosen.told.get(pick.way)

  return (
    <StatSection id="dodges" title="Dodges">
      <DodgeLayout
        listRef={listRef}
        list={read.rows.map(({ row }) => (
          <DodgeListRow
            key={row.key}
            row={row}
            isChosen={row === chosen.row}
            pickProps={pick.rowPropsOf(row.key)}
            players={story.players}
            slot={slot}
          />
        ))}
        screen={
          <DodgeScreen
            shown={way ?? chosen.row}
            saysReason={chosen.row.reason === null}
            isAsked={pick.isAsked}
            pointProps={pick.screenProps}
            onLeft={pick.rest}
            {...shared}
          />
        }
        graph={
          <WaysPanel
            dodges={chosen.row.dodges}
            enemies={chosen.enemies}
            who={chosen.who}
            lit={pick.way}
            kept={pick.kept}
            partPropsOf={pick.wayPropsOf}
            players={story.players}
            replay={replay}
            slots={slots}
            slot={slot}
          />
        }
      />
    </StatSection>
  )
}

// a player's dodges: why they made them and which way, towards or away, told from the enemy each was about
export function DodgesSection({ story, replay, picked }: DodgesSectionProps) {
  const read = useDodgeRead(story, replay, picked.slot)
  // false for a match whose replay never comes
  const { canDraw } = useContext(StillsContext)

  if (replay) {
    return <Dodges story={story} replay={replay} slot={picked.slot} read={read} />
  }

  return canDraw && picked.player.dodges > 0 ? <DodgesComing /> : null
}
