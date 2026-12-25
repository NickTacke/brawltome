import { expect, test } from 'bun:test'
import { createCamera, viewOf } from '../src/picture/camera'
import { createLookReader } from '../src/picture/match-of-look'
import { lookAt } from './support/look'

const names = {
  cameraBounds: { x: -5000, y: -5000, width: 16000, height: 9000 },
  animations: [],
  objectAnimations: [],
  objectLooks: [],
  bytes: {},
}

const room = { leastWidth: 1600, around: 600 }

const reader = createLookReader(names, [
  { slot: 1, name: 'One' },
  { slot: 2, name: 'Two' },
])

const momentWith = (status: string) => {
  const look = lookAt({ step: 5, players: { '1': { x: 100 }, '2': { x: 4000, status } } })

  return { match: reader.matchOf(look), step: 5 }
}

const viewWith = (status: string) => viewOf(momentWith(status), room)

test('both players are in the picture', () => {
  expect(viewWith('live')).toMatchObject({ x: -200, width: 4500 })
})

test('one who was knocked out is followed again once they respawn', () => {
  expect(viewWith('ko')).toMatchObject({ x: -700, width: 1600 })
  expect(viewWith('respawning')).toMatchObject({ x: -200, width: 4500 })
})

test('a try that a knockout ends keeps its picture until the next one', () => {
  const camera = createCamera({ ...room, staysAfterKnockout: true })
  const before = camera.at(momentWith('live'), 1000)

  expect(camera.at(momentWith('ko'), 1100)).toEqual(before)

  camera.cut()
  expect(camera.at(momentWith('ko'), 1200)).toEqual(viewWith('ko'))
})
