import type { RowMatch, RowPlayer, RowView } from '../../matches/list/match-row-model'
import { queueLabel, rowViewOf, sideOf } from '../../matches/list/match-row-model'

export type LinkWords = { title: string; description: string }

// a steam name is no longer than this
const longestName = 32
const mostNamed = 3

// characters nobody sees, among them those that turn the text after them around
const unseen = /[\p{Cc}\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu
const rightToLeft = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u

// a name from right to left is set apart, or it would swap the two numbers of the score beside it
function nameOf({ name }: RowPlayer): string {
  const letters = [...name.replaceAll(unseen, '')]
  const shown = letters.length > longestName ? `${letters.slice(0, longestName - 1).join('')}…` : letters.join('')

  return rightToLeft.test(shown) ? `\u2068${shown}\u2069` : shown
}

// `A`, `A & B`, `A, B & C`
function joined(words: string[]): string {
  const last = words.at(-1) ?? ''

  return words.length > 1 ? `${words.slice(0, -1).join(', ')} & ${last}` : last
}

// `A, B & 2 more` when there are many
function namesOf(players: RowPlayer[]): string {
  const names = players.map(nameOf)

  if (names.length <= mostNamed) {
    return joined(names)
  }

  const shown = names.slice(0, mostNamed - 1)

  return joined([...shown, `${names.length - shown.length} more`])
}

const legendsOf = (players: RowPlayer[]) => joined(players.map(({ legendName }) => legendName))

function freeForAllTitle(match: RowMatch, placed: RowPlayer[]): string {
  const winners = placed.filter(({ isWinner }) => isWinner)
  const others = placed.filter(({ isWinner }) => !isWinner)
  const isTied = new Set(winners.map((player) => sideOf(match, player))).size > 1

  return isTied || winners.length === 0 || others.length === 0
    ? namesOf(placed)
    : `${namesOf(winners)} beat ${namesOf(others)}`
}

function whoOf(match: RowMatch, view: RowView): string {
  if (view.kind === 'freeForAll') {
    return freeForAllTitle(match, view.placed)
  }

  return `${namesOf(view.first)} ${view.firstScore}–${view.secondScore} ${namesOf(view.second)}`
}

// in the order of the title's names. a timed match has its points here, where there is room for everyone's
function legendWords(view: RowView): string {
  if (view.kind === 'versus') {
    return `${legendsOf(view.first)} vs ${legendsOf(view.second)}`
  }

  return view.placed.map(({ legendName, score }) => (score === null ? legendName : `${legendName} ${score}`)).join(', ')
}

// what a match is called where only its link is seen: who against whom, the winners first, how it ended and where, then
// the queue and the legends. it goes by what every match has, so also one whose replay is still being read
export function linkWordsOf(match: RowMatch): LinkWords {
  const view = rowViewOf(match, null)

  return {
    title: `${whoOf(match, view)} · ${match.mapName}`,
    description: `${queueLabel(match)} · ${legendWords(view)}`,
  }
}
