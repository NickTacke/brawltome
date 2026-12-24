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

type Opened = Omit<GameOnPage, 'leave'>
type Shared = { opened: Opened; players: number; closing?: ReturnType<typeof setTimeout> }

type GamesOptions = { closeAfterMs: number; openShared?: (address: string) => SharedGame }

// a site that goes from one page with players to another keeps the game
const closeAfterMs = 10_000

function addressOf(gameUrl: string): string {
  const { href } = new URL(gameUrl, document.baseURI)

  return href.endsWith('/') ? href : `${href}/`
}

function open(address: string, openShared: (address: string) => SharedGame): Opened {
  let art: Promise<GameArt> | undefined

  return {
    address,
    game: openShared(address),
    // art that failed is tried again by the next to ask
    art: () => {
      art ??= loadGameArt(address).catch((error: unknown) => {
        art = undefined
        throw error
      })

      return art
    },
  }
}

export function createGamesOnPage({ closeAfterMs, openShared = createSharedGame }: GamesOptions) {
  const games = new Map<string, Shared>()

  const leave = (address: string, shared: Shared) => {
    shared.players--

    if (shared.players > 0) {
      return
    }

    shared.closing = setTimeout(() => {
      games.delete(address)
      shared.opened.game.close()
    }, closeAfterMs)
  }

  return {
    join: (gameUrl: string): GameOnPage => {
      const address = addressOf(gameUrl)
      const shared = games.get(address) ?? { opened: open(address, openShared), players: 0 }

      clearTimeout(shared.closing)
      shared.players++
      games.set(address, shared)

      return { ...shared.opened, leave: () => leave(address, shared) }
    },
  }
}

export const gamesOnPage = createGamesOnPage({ closeAfterMs })
