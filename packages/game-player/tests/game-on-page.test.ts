import { afterAll, beforeAll, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { createGamesOnPage } from '../src/player/game-on-page'

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://site.test/learn' })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

function openPage() {
  const opened: string[] = []
  const close = mock()

  const games = createGamesOnPage({
    closeAfterMs: 5,
    openShared: (address) => {
      opened.push(address)

      return { load: mock(), take: mock(), close }
    },
  })

  return { games, opened, close }
}

test('one address is one game, however it is written', () => {
  const { games, opened } = openPage()

  games.join('/games/11.00')
  games.join('http://site.test/games/11.00/')

  expect(opened).toEqual(['http://site.test/games/11.00/'])
})

test('the game goes a while after its last player, and not when another came', async () => {
  const { games, opened, close } = openPage()
  const [first, second] = [games.join('/11.00'), games.join('/11.00')]

  first.leave()
  await Bun.sleep(15)
  expect(close).not.toHaveBeenCalled()

  second.leave()

  const third = games.join('/11.00')

  await Bun.sleep(15)
  expect(close).not.toHaveBeenCalled()

  third.leave()
  await Bun.sleep(15)
  expect(close).toHaveBeenCalledTimes(1)

  games.join('/11.00')
  expect(opened).toHaveLength(2)
})
