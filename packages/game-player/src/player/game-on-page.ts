// the game of an address and its art, shared by the players of a page. both take a lot of memory, so they go a while
// after the last player did
import type { SharedGame } from '../game/shared-game'
import { createSharedGame } from '../game/shared-game'
import type { GameArt } from '../picture/game-art'
import { loadGameArt } from '../picture/game-art'

export type GameOnPage = {
  address: string
  game: SharedGame
  art: () => Promise<GameArt>
  // for a player that is gone
  leave: () => void
}

type Opened = Omit<GameOnPage, 'leave'> & { close: () => void }
type Shared = { opened: Opened; players: number; closing?: ReturnType<typeof setTimeout> }

type Loaders = { openShared: (address: string) => SharedGame; loadArt: typeof loadGameArt }
type GamesOptions = { closeAfterMs: number } & Partial<Loaders>

// a site that goes from one page with players to another keeps the game
const closeAfterMs = 10_000

function addressOf(gameUrl: string): string {
  const { href } = new URL(gameUrl, document.baseURI)

  return href.endsWith('/') ? href : `${href}/`
}

function open(address: string, { openShared, loadArt }: Loaders): Opened {
  const game = openShared(address)
  const closing = new AbortController()
  let art: Promise<GameArt> | undefined

  return {
    address,
    game,
    // art that failed is tried again by the next to ask
    art: () => {
      art ??= loadArt(address, closing.signal).catch((error: unknown) => {
        art = undefined
        throw error
      })

      return art
    },
    close: () => {
      closing.abort()
      game.close()
    },
  }
}

export function createGamesOnPage(options: GamesOptions) {
  const { closeAfterMs, openShared = createSharedGame, loadArt = loadGameArt } = options
  const games = new Map<string, Shared>()

  const leave = (address: string, shared: Shared) => {
    shared.players--

    if (shared.players > 0) {
      return
    }

    shared.closing = setTimeout(() => {
      games.delete(address)
      shared.opened.close()
    }, closeAfterMs)
  }

  return {
    join: (gameUrl: string): GameOnPage => {
      const address = addressOf(gameUrl)
      const shared = games.get(address) ?? { opened: open(address, { openShared, loadArt }), players: 0 }

      clearTimeout(shared.closing)
      shared.players++
      games.set(address, shared)

      const { game, art } = shared.opened

      return { address, game, art, leave: () => leave(address, shared) }
    },
  }
}

export const gamesOnPage = createGamesOnPage({ closeAfterMs })
