import type { SummaryPlayer } from '@brawltome/contracts'
import { formatDamage } from '../../match-format'
import { weaponLabel } from '../../weapon-label'
import type { Clip } from '../clips/clip'
import { clipOfHit, clipOfKo, clipOfOpening } from '../clips/clip'
import type { MatchStory, StoryHit, StoryMoment } from '../match-story'
import { clipOfMoment } from '../player/moment-clip'
import { hardestFirst, momentsLostBy } from '../player/own-moments'
import { readWins } from '../player/wins'
import { readBeatenAttacks } from './beaten-attacks'
import type { BoardPlayer, StatKind } from './board'
import type { FilmCell } from './film-cell'
import { mostCells } from './film-cell'

// the hardest few say it, more is the list further down the page
const mostMoments = 4
// the names of more moves than this don't fit a cell
const mostCodes = 3

const plain = { face: null, weapon: null, share: null }

// each weapon's swings that hit, with the time an enemy punished one of them the hardest
function accuracyCells({ weapons, matchPlayer }: BoardPlayer, story: MatchStory): FilmCell[] {
  const beaten = readBeatenAttacks(story, matchPlayer.player)

  return weapons.map(({ weapon, hit, thrown }) => {
    const worst = beaten.find((attack) => attack.weapon === weapon)

    return {
      key: `swings-${weapon}`,
      face: null,
      weapon,
      title: weaponLabel(weapon),
      detail: { figure: String(hit), after: `of ${thrown}` },
      share: hit / thrown,
      clip: worst ? clipOfMoment(story, worst.moment) : null,
    }
  })
}

// how they got in, by what the enemy was doing, as the page names it further down
function openingCells({ matchPlayer }: BoardPlayer, story: MatchStory): FilmCell[] {
  const ways = readWins(story, matchPlayer.slot).filter(({ key }) => key.startsWith('won-'))
  const oftenFirst = ways.toSorted((left, right) => right.count - left.count).slice(0, mostMoments)

  return oftenFirst.map(({ key, title, count, moments }) => {
    const [hardest] = moments

    return {
      ...plain,
      key,
      title,
      detail: { figure: String(count) },
      clip: hardest ? clipOfMoment(story, hardest) : null,
    }
  })
}

function hitCell(key: string, { code, weapon, damage }: StoryHit, clip: Clip): FilmCell {
  return { key, face: null, weapon, title: code, detail: { figure: formatDamage(damage) }, share: null, clip }
}

// the hits of the opening that did the most, in the order they landed. what does not fit is one last cell
function stringCells({ best }: BoardPlayer, story: MatchStory): FilmCell[] {
  if (!best) {
    return []
  }

  const clip = clipOfOpening(story, best)
  const cells = best.hits.map((hit) => hitCell(`hit-${best.index}-${hit.offsetMs}-${hit.code}`, hit, clip))

  if (cells.length <= mostCells) {
    return cells
  }

  const left = best.hits.slice(mostCells - 1)
  const damage = left.reduce((total, hit) => total + hit.damage, 0)

  const more = {
    ...plain,
    key: `hit-${best.index}-more`,
    title: `+${left.length}`,
    detail: { figure: formatDamage(damage) },
    clip,
  }

  return [...cells.slice(0, mostCells - 1), more]
}

function codesOf({ hits }: StoryMoment): string {
  const codes = hits.slice(0, mostCodes).map(({ code }) => code)
  const more = hits.length - codes.length

  return more > 0 ? `${codes.join(' ')} +${more}` : codes.join(' ')
}

// the openings that hurt the most, with who did them
function takenCells({ matchPlayer }: BoardPlayer, story: MatchStory): FilmCell[] {
  const hardest = hardestFirst(momentsLostBy(story, matchPlayer.slot)).slice(0, mostMoments)

  return hardest.map((moment) => ({
    key: `taken-${moment.key}`,
    face: story.players.find(({ slot }) => slot === moment.attacker) ?? null,
    weapon: moment.hits[0]?.weapon ?? null,
    title: codesOf(moment),
    detail: { figure: formatDamage(moment.damage) },
    share: null,
    clip: clipOfMoment(story, moment),
  }))
}

function playerAt(story: MatchStory, slot: number): SummaryPlayer | null {
  return story.players.find((player) => player.slot === slot) ?? null
}

// the moves that hit a teammate the hardest. they are read from the replay, so without one there are none
function teamCells({ team }: BoardPlayer, story: MatchStory): FilmCell[] {
  const hardest = team.moves.toSorted((left, right) => right.hit.damage - left.hit.damage).slice(0, mostMoments)

  return hardest.map(({ hit, ko }) => ({
    key: `team-${hit.timeMs}-${hit.target}-${hit.code}`,
    face: playerAt(story, hit.target),
    weapon: hit.weapon,
    title: hit.code,
    detail: { figure: formatDamage(hit.damage) },
    share: null,
    clip: ko ? clipOfKo(story, ko) : clipOfHit(hit),
  }))
}

const cellsOf: Record<StatKind, (player: BoardPlayer, story: MatchStory) => FilmCell[]> = {
  accuracy: accuracyCells,
  openings: openingCells,
  string: stringCells,
  taken: takenCells,
  team: teamCells,
}

// what is behind one of a player's stats
export function statCellsOf(kind: StatKind, player: BoardPlayer, story: MatchStory): FilmCell[] {
  return cellsOf[kind](player, story)
}
