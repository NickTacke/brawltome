import { expect, test } from 'bun:test'
import type { Look } from '@brawltome/game-core'
import { createLookReader } from '../src/picture/match-of-look'
import { lookAt } from './support/look'

const crate = 'a__AnimationWeaponCrate'
const thrown = 'a__AnimationWeaponSword'

const names = {
  cameraBounds: { x: 0, y: 0, width: 100, height: 100 },
  animations: [],
  objectAnimations: [
    [crate, 'Ready'],
    [thrown, 'Ready'],
  ] satisfies Look['animations'],
  bytes: {},
}

const reader = createLookReader(names, [])

const objectOf = (animationClass: string, index: number): NonNullable<Look['objects']>[number] => ({
  class: animationClass,
  from: 1,
  to: 1,
  owner: null,
  file: '',
  transform: [[1, 1, 0, 0, 1, 0, 0]],
  animation: [[1, index, 0, 1]],
})

const look: Look = {
  ...lookAt({ step: 1 }),
  objectAnimations: [
    [thrown, 'Ready'],
    [crate, 'Ready'],
    [crate, 'Nobody drew this'],
  ],
  objects: [objectOf(thrown, 0), objectOf(crate, 1), objectOf(crate, 2)],
}

const classesIn = (options?: { hasCrates: boolean }) =>
  reader.matchOf(look, options).source.objects?.map((object) => object.class)

test('the weapons on the ground show in free play only, and a thrown one always', () => {
  expect(classesIn({ hasCrates: true })).toEqual([thrown, crate])
  expect(classesIn()).toEqual([thrown])
})
