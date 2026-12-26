import { formatDamage } from '../../match-format'
import { clipOfKo } from '../clips/clip'
import type { MatchStory } from '../match-story'
import type { BoardPlayer, TakenStock } from './board'
import type { FilmCell } from './film-cell'

// a teammate's move is only known once the replay is there, and a fall has none
function titleOf({ ko, kind }: TakenStock): string {
  if (kind === 'own') {
    return 'SD'
  }

  return ko.code ?? 'KO'
}

// every stock a player took: from whom, with which move and at which damage
export function stockCellsOf({ stocks }: BoardPlayer, story: MatchStory): FilmCell[] {
  return stocks.map((stock) => {
    const { ko, victim, kind } = stock
    const isNamed = kind !== 'own' && ko.code !== null

    return {
      key: `stock-${ko.victim}-${ko.timeMs}`,
      face: victim,
      weapon: isNamed ? ko.weapon : null,
      title: titleOf(stock),
      detail: { before: isNamed ? 'KO at' : 'at', figure: formatDamage(ko.damage) },
      share: null,
      clip: clipOfKo(story, ko),
    }
  })
}
