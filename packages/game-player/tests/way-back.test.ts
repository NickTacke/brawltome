import { expect, test } from 'bun:test'
import { wayBack } from '../src/game/way-back'
import { momentAt } from './support/look'

const home = { x: 1000, y: 500 }
const them = (x: number, y: number, airJumpsUsed = 0) => momentAt(1, { x, y, airJumpsUsed }).players[2]

test('over the ground they only steer, and not when they are about there', () => {
  expect(wayBack(them(300, 200), home, 0)).toEqual(['right'])
  expect(wayBack(them(1700, 200), home, 0)).toEqual(['left'])
  expect(wayBack(them(1030, 200), home, 0)).toEqual([])
})

test('under it they jump, and recover once they have no jumps left', () => {
  expect(wayBack(them(300, 700), home, 0)).toEqual(['right', 'jump'])
  expect(wayBack(them(300, 700), home, 5)).toEqual(['right'])
  expect(wayBack(them(300, 700, 2), home, 14)).toEqual(['up', 'heavy'])
})
