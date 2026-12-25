import { describe, expect, test } from 'bun:test'
import { readSetIndex } from '../domain/art/art-set-index'
import { fakeSetIndex } from './fixtures/art'

const skinSet = `art/${'a'.repeat(32)}.json`
const classSet = `art/${'b'.repeat(32)}.json`

describe('readSetIndex', () => {
  test("lists the patch, the sets' format and every set the index names, once each, without the index's words", () => {
    const index = fakeSetIndex('11.00', [skinSet, classSet])

    expect(readSetIndex({ ...index, weaponSkins: { '3': skinSet, '4': 'draw per look' } })).toEqual({
      patch: '11.00',
      format: 4,
      sets: [skinSet, classSet],
    })

    expect(readSetIndex(fakeSetIndex('11.00', [skinSet], 5))).toMatchObject({ format: 5 })
  })

  test('an index whose rows all need no set names none', () => {
    const index = { patch: '11.00', format: 4, skins: { '1': 'nothing to draw' }, weaponSkins: {}, classes: {} }

    expect(readSetIndex(index)).toEqual({ patch: '11.00', format: 4, sets: [] })
  })

  test('refuses an index without its patch, set format or sections', () => {
    const index = fakeSetIndex('11.00', [skinSet, classSet])

    expect(readSetIndex([])).toHaveProperty('reason')
    expect(readSetIndex({ ...index, patch: 11 })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, format: undefined })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, format: '4' })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, format: 4.5 })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, format: 40_000 })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, skins: undefined })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, classes: { Unarmed: 'Idle' } })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, classes: { Unarmed: { Idle: classSet } } })).toHaveProperty('reason')
  })

  test('refuses an index naming anything but a set path or one of its words', () => {
    const index = fakeSetIndex('11.00', [skinSet, classSet])

    expect(readSetIndex({ ...index, skins: { '1': '../outside.json' } })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, skins: { '1': `maps/${'4'.repeat(32)}.json` } })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, weaponSkins: { '1': 7 } })).toHaveProperty('reason')

    expect(
      readSetIndex({ ...index, classes: { Unarmed: { Idle: { set: 'sets/x.json', bones: [] } } } }),
    ).toHaveProperty('reason')
  })

  test('names each merged group as a set, so the index waits for them as for its sets', () => {
    const walkSet = `art/${'c'.repeat(32)}.json`
    const merge = `art/${'e'.repeat(32)}.json`
    const index = fakeSetIndex('11.00', [skinSet, classSet])
    const classes = { Unarmed: { Idle: { set: classSet, bones: [] }, Walk: { set: walkSet, bones: [] } } }

    expect(readSetIndex({ ...index, classes, merges: { [merge]: [classSet, walkSet] } })).toEqual({
      patch: '11.00',
      format: 4,
      sets: [skinSet, classSet, walkSet, merge],
    })
  })

  test('names each effect drawn ahead, so the index waits for them as for its sets', () => {
    const effect = `art/${'f'.repeat(32)}.json`
    const index = fakeSetIndex('11.00', [skinSet, classSet])

    expect(readSetIndex({ ...index, effects: { 'SFX_Fists.swf:a_Punch': effect } })).toMatchObject({
      sets: [skinSet, classSet, effect],
    })
  })

  test('refuses effects that are not art files by symbol', () => {
    const index = fakeSetIndex('11.00', [skinSet, classSet])

    expect(readSetIndex({ ...index, effects: [skinSet] })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, effects: { a_Punch: 'sets/x.json' } })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, effects: { a_Punch: 'nothing to draw' } })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, effects: { a_Punch: 7 } })).toHaveProperty('reason')
  })

  test('refuses merged groups that are not groups of its own class sets', () => {
    const merge = `art/${'e'.repeat(32)}.json`
    const index = fakeSetIndex('11.00', [skinSet, classSet])

    expect(readSetIndex({ ...index, merges: [merge] })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, merges: { 'sets/x.json': [classSet] } })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, merges: { [merge]: classSet } })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, merges: { [merge]: [] } })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, merges: { [merge]: [skinSet, classSet] } })).toHaveProperty('reason')
    expect(readSetIndex({ ...index, merges: { [merge]: [42] } })).toHaveProperty('reason')
  })

  test('refuses a merged group of the words an index writes for an animation without a set', () => {
    const merge = `art/${'e'.repeat(32)}.json`
    const index = fakeSetIndex('11.00', [skinSet, classSet])
    const classes = { Unarmed: { Idle: { set: classSet, bones: [] }, Fall: { set: 'nothing to draw', bones: [] } } }

    expect(readSetIndex({ ...index, classes, merges: { [merge]: ['nothing to draw', classSet] } })).toHaveProperty(
      'reason',
    )
  })
})
