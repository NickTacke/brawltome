import type { FilmCell } from './film-cell'

function spokenCell({ face, title, detail }: FilmCell): string {
  const words = [face?.name, title, detail?.before, detail?.figure, detail?.after]

  return words.filter((word) => word !== undefined && word !== null).join(' ')
}

// everything the film shows for a part of the board, for who can't see it
export function spokenPart(lead: string, cells: FilmCell[]): string {
  return [lead, ...cells.map(spokenCell)].join(', ')
}
