import { expect, test } from 'bun:test'
import type { Look } from '@brawltome/game-core'
import { createLookReader } from '../src/picture/match-of-look'
import { createRecording } from '../src/player/recording'
import { lookAt } from './support/look'

type ObjectLook = NonNullable<Look['objectLooks']>[number]

const crate = 'a__AnimationWeaponCrate'
const thrown = 'a__AnimationWeaponSword'

const crateLook = { customArt: [], colorSwaps: [[1, 2, 3]] } satisfies ObjectLook
const swordLook = { customArt: [['Gfx_Weapons.swf', 'Basic', 0]], colorSwaps: [] } satisfies ObjectLook
const hammerLook = { customArt: [['Gfx_Weapons.swf', 'Basic', 1]], colorSwaps: [] } satisfies ObjectLook

const names = {
  cameraBounds: { x: 0, y: 0, width: 100, height: 100 },
  animations: [],
  objectAnimations: [
    [crate, 'Ready'],
    [thrown, 'Ready'],
  ] satisfies Look['animations'],
  objectLooks: [crateLook, swordLook],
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

test("a combo's recording leaves them out too, and the two standing there have them", () => {
  const combo = { id: 'one', weapon: 'Sword', damage: 0, inputs: [], trueAt: [], presses: [], looks: [look] }

  const shownIn = (moves: string[]) =>
    createRecording({ ...combo, moves }, reader).matches[0].source.objects?.map((object) => object.class)

  expect(shownIn(['dlight'])).toEqual([thrown])
  expect(shownIn([])).toEqual([thrown, crate])
})

test('a thrown weapon has its own art, whatever else lies about', () => {
  const numbersFor = (own: number, objectLooks: ObjectLook[]) => {
    const { source } = reader.matchOf({ ...look, objectLooks, objects: [{ ...objectOf(thrown, 0), look: own }] })

    return source.objects?.map((object) => object.look)
  }

  expect(numbersFor(0, [swordLook])).toEqual([1])
  expect(numbersFor(1, [crateLook, swordLook])).toEqual([1])
  // one the art doesn't have is left out
  expect(numbersFor(0, [hammerLook])).toEqual([])
})
