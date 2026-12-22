import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { Faces } from '../src/components/matches/list/Faces'
import type { RowPlayer } from '../src/components/matches/list/match-row-model'

function facesOf(count: number): string {
  const players = Array.from({ length: count }, (_, index) => ({
    slot: index + 1,
    legendKey: 'kor',
    legendName: 'Kor',
  })) as RowPlayer[]

  return renderToStaticMarkup(<Faces players={players} />)
}

const countsIn = (html: string) => [...html.matchAll(/>\+(\d)</g)].map(([, count]) => Number(count))

describe('the faces of a side', () => {
  test('one or two are always there, uncounted', () => {
    expect(countsIn(facesOf(2))).toEqual([])
    expect(facesOf(2)).not.toContain('hidden')
  })

  test('in a crowd every face can be the last there is room for, with the rest counted behind it', () => {
    expect(countsIn(facesOf(7))).toEqual([6, 5, 4, 3, 2, 1])
    expect(facesOf(7).match(/<img/g)).toHaveLength(7)
  })

  // a count that goes at another width than its face comes would show both, or neither
  test('a count goes exactly where the next face comes', () => {
    const html = facesOf(7)
    const comesAt = [...html.matchAll(/hidden @min-\[([\d.]+)rem\]:contents/g)].map(([, width]) => width)
    const goesAt = [...html.matchAll(/@min-\[([\d.]+)rem\]:hidden/g)].map(([, width]) => width)

    expect(comesAt).toHaveLength(6)
    expect(goesAt).toEqual(comesAt)
  })
})
