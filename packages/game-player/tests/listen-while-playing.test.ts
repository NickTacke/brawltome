import { afterAll, afterEach, beforeAll, beforeEach, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import type { Keys } from '../src/input/buttons'
import { DEFAULT_KEYS } from '../src/input/buttons'
import { listenWhilePlaying } from '../src/ui/listen-while-playing'

const player = { leave: mock(), startOver: mock() }
let keys: Keys
let stop: () => void

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://site.test/' })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  player.leave.mockClear()
  player.startOver.mockClear()
  keys = DEFAULT_KEYS
  document.body.innerHTML = '<input id="field" />'
  stop = listenWhilePlaying({ player: () => player, keys: () => keys, isOwn: () => true })
})

afterEach(() => stop())

const pressR = (target: EventTarget | null) =>
  target?.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', bubbles: true, composed: true }))

test('r starts over, but not while someone types', () => {
  pressR(document.querySelector('#field'))
  expect(player.startOver).not.toHaveBeenCalled()

  pressR(document.body)
  expect(player.startOver).toHaveBeenCalledTimes(1)
})

test('r is left alone when it is one of the keys', () => {
  keys = { ...DEFAULT_KEYS, heavy: 'KeyR' }
  pressR(document.body)

  expect(player.startOver).not.toHaveBeenCalled()
})
