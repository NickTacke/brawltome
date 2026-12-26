import type { SummaryPlayer } from '@brawltome/contracts'
import { formatDamage } from '../../match-format'
import { isTimed } from '../../places'
import type { MatchStory, StoryHit, StoryMoment } from '../match-story'
import { killChancesOf } from './kill-chances'
import { moveOf } from './move-of'
import { damageOf, hardestFirst, momentsLostBy } from './own-moments'

// one thing worth changing, with every time it happened
export type Lesson = {
  key: string
  // the player's own move it is about
  hit: StoryHit | null
  title: string
  cost: number
  times: number
  // what it came to
  detail: string
  // the hardest first
  moments: StoryMoment[]
  // the exercise on the learn page that trains it
  practice: 'recover' | null
}

const damageWords = (damage: number) => `${formatDamage(damage)} damage taken`

const fewestPunishes = 3
const smallestShare = 0.15
const fewestDodges = 4
const fewestKillChances = 3
const earlyDamage = 100
// about what a stock goes at, to weigh an early one against damage taken
const usualKoDamage = 200

const listed = new Intl.ListFormat('en')

function groupBy<Key>(moments: StoryMoment[], keyOf: (moment: StoryMoment) => Key | null): Map<Key, StoryMoment[]> {
  const groups = new Map<Key, StoryMoment[]>()

  for (const moment of moments) {
    const key = keyOf(moment)

    if (key !== null) {
      groups.set(key, [...(groups.get(key) ?? []), moment])
    }
  }

  return groups
}

function isOwnAttack({ lead }: StoryMoment): boolean {
  return Boolean(lead?.action) && (lead?.kind === 'whiff' || lead?.kind === 'swing')
}

// a recovery is one habit whatever is held; any other move belongs to its weapon
function moveKeyOf({ code, weapon }: StoryHit): string {
  return code === 'Rec' ? code : `${weapon} ${code}`
}

function punishedMovesOf(story: MatchStory, player: SummaryPlayer): Map<string, StoryMoment[]> {
  const punished = momentsLostBy(story, player.slot).filter(isOwnAttack)

  return groupBy(punished, ({ lead }) => moveKeyOf(moveOf(lead?.action ?? '', player)))
}

function moveLessons(story: MatchStory, player: SummaryPlayer): Lesson[] {
  return [...punishedMovesOf(story, player)].flatMap(([key, moments]) => {
    const cost = damageOf(moments)
    const hit = moveOf(moments[0]?.lead?.action ?? '', player)

    if (moments.length < fewestPunishes || cost < player.damageTaken * smallestShare) {
      return []
    }

    return {
      key: `move-${key}`,
      hit: hit.code === 'Rec' ? { ...hit, weapon: '' } : hit,
      title: 'punished',
      cost,
      times: moments.length,
      detail: damageWords(cost),
      moments: hardestFirst(moments),
      practice: hit.code === 'Rec' ? ('recover' as const) : null,
    }
  })
}

function dodgeLessons(story: MatchStory, player: SummaryPlayer): Lesson[] {
  const read = momentsLostBy(story, player.slot).filter(({ lead }) => lead?.kind === 'dodge')

  return [...groupBy(read, ({ lead }) => lead?.action ?? null)].flatMap(([action, moments]) =>
    moments.length < fewestDodges
      ? []
      : {
          key: `dodge-${action}`,
          hit: null,
          title: action === 'on the spot' ? 'Spot dodge read' : `Dodge ${action} read`,
          cost: damageOf(moments),
          times: moments.length,
          detail: damageWords(damageOf(moments)),
          moments: hardestFirst(moments),
          practice: null,
        },
  )
}

function earlyLessons(story: MatchStory, slot: number): Lesson[] {
  const [one, many] = isTimed(story) ? ['Life', 'Lives'] : ['Stock', 'Stocks']

  const early = story.moments.filter(
    ({ victim, ko }) => victim === slot && ko !== null && ko.damage < earlyDamage && !ko.isByTeammate,
  )

  if (early.length === 0) {
    return []
  }

  return [
    {
      key: 'early',
      hit: null,
      title: `${early.length > 1 ? many : one} lost early`,
      times: early.length,
      detail: `At ${listed.format(early.map(({ ko }) => formatDamage(ko?.damage ?? 0)))} damage`,
      cost: early.reduce((total, { ko }) => total + usualKoDamage - (ko?.damage ?? usualKoDamage), 0),
      moments: early,
      practice: 'recover',
    },
  ]
}

function killLessons(story: MatchStory, slot: number): Lesson[] {
  const { all, missed } = killChancesOf(story, slot)

  if (isTimed(story) || missed.length < fewestKillChances) {
    return []
  }

  return [
    {
      key: 'kills',
      hit: null,
      title: 'Kill chances missed',
      times: missed.length,
      detail: `Of ${all.length} on an enemy in the red`,
      cost: damageOf(missed),
      moments: hardestFirst(missed),
      practice: null,
    },
  ]
}

const mostLessons = 3
const enemyMoveShare = 0.18
const fewestEnemyHits = 5

// the enemy move that did the most to the player, when it did a good part of everything they took
function enemyMoveLesson(story: MatchStory, player: SummaryPlayer): Lesson[] {
  const lost = momentsLostBy(story, player.slot)
  const byMove = new Map<string, { hit: StoryHit; count: number; damage: number; moments: StoryMoment[] }>()

  for (const moment of lost) {
    for (const hit of moment.hits) {
      const key = `${moment.attacker} ${hit.weapon} ${hit.code}`
      const known = byMove.get(key) ?? { hit, count: 0, damage: 0, moments: [] }

      byMove.set(key, {
        hit,
        count: known.count + 1,
        damage: known.damage + hit.damage,
        moments: known.moments.includes(moment) ? known.moments : [...known.moments, moment],
      })
    }
  }

  const [most] = [...byMove.values()].toSorted((left, right) => right.damage - left.damage)

  if (!most || most.count < fewestEnemyHits || most.damage < player.damageTaken * enemyMoveShare) {
    return []
  }

  return [
    {
      key: 'enemy-move',
      hit: most.hit,
      title: 'hit most',
      cost: most.damage,
      times: most.count,
      detail: damageWords(most.damage),
      moments: hardestFirst(most.moments),
      practice: null,
    },
  ]
}

// the costliest first, and none for a match that shows no habit
export function readLessons(story: MatchStory, player: SummaryPlayer): Lesson[] {
  const lessons = [
    ...moveLessons(story, player),
    ...dodgeLessons(story, player),
    ...earlyLessons(story, player.slot),
    ...killLessons(story, player.slot),
  ]

  const own = lessons.toSorted((left, right) => right.cost - left.cost)

  return [...own, ...enemyMoveLesson(story, player)].slice(0, mostLessons)
}

// the lesson in words alone
export function lessonName({ key, hit, title }: Lesson): string {
  if (!hit) {
    return title
  }

  return key === 'enemy-move' ? `Hit by ${hit.code}` : `${hit.code} ${title}`
}
