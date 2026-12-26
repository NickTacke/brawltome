// the art of a game's address. a sheet comes in when something first needs it, since all of them together unpack to
// half a gigabyte

import type { ArtAdapter, Match, OnDemandArt } from '@brawltome/match-drawing'
import { brawltomeArt } from '@brawltome/match-drawing'
import type { ReplayPlayerState } from '@brawltome/replay-core'
import { GAME_FILES, gameFileUrl } from '../game/game-files'
import { loadAbout, loadArtNames } from './about-game'
import { fetchIntoCache } from './fetch-into-cache'
import type { LookReader } from './match-of-look'
import { createLookReader } from './match-of-look'

export type GameArt = {
  art: ArtAdapter & OnDemandArt
  reader: LookReader
  // everything these matches show
  loadMatches: (matches: Match[]) => Promise<void>
  // everything the first player can do with a weapon
  loadWeapon: (weapon: string) => Promise<void>
  // what may come up while they play: their other weapons, ready to draw, and the rest as files in the browser's cache
  loadRest: () => Promise<void>
}

// what both players do without a weapon: stand, get hit, dodge
const unarmedClass = 'a__KickAnimation'
const slots = [1, 2]

type Runs = ReplayPlayerState['animation']

const animationsIn = (runs: Runs) => runs.flatMap(([, index]) => index ?? [])

// the signal is for when nobody needs it any more
export async function loadGameArt(gameUrl: string, signal: AbortSignal): Promise<GameArt> {
  const baseUrl = new URL(gameFileUrl(gameUrl, GAME_FILES.art), document.baseURI).href
  const manifestUrl = `${baseUrl}manifest.json`
  const [about, names] = await Promise.all([loadAbout(gameUrl), loadArtNames(manifestUrl)])
  const reader = createLookReader(names, about.players)
  const weapons = about.players.find(({ slot }) => slot === 1)?.weapons ?? {}
  const art = brawltomeArt({ manifestUrl, baseUrl, isOnDemand: true })

  // the art reads nothing of the timeline but its animations, and those are the manifest's own
  const timeline = {
    stepMs: 16,
    startStep: 0,
    endStep: 0,
    animations: names.animations.map(([animationClass, name]) => ({ class: animationClass, name })),
    objectAnimations: names.objectAnimations.map(([animationClass, name]) => ({ class: animationClass, name })),
    state: [],
    positions: { every: 1, slots: [] },
  }

  await art.preload?.(timeline, signal)

  const inClass = (wanted: string) =>
    names.animations.flatMap(([animationClass], index) => (animationClass === wanted ? [index] : []))

  const loadWeapon = async (weapon: string) => {
    const weaponClass = weapons[weapon]

    if (!weaponClass) {
      throw new Error(`the game of ${gameUrl} has no ${weapon}`)
    }

    await art.loadAnimations([
      { slot: '1', indexes: [...inClass(weaponClass), ...inClass(unarmedClass)] },
      { slot: '2', indexes: inClass(unarmedClass) },
    ])
  }

  const loadRest = async () => {
    for (const weapon of Object.keys(weapons)) {
      await loadWeapon(weapon)
    }

    const files = Object.keys(names.bytes).map((path) => `${baseUrl}${path}`)

    await fetchIntoCache(files, { signal })
  }

  let rest: Promise<void> | undefined

  return {
    art,
    reader,
    loadMatches: async (matches) => {
      const sources = matches.map((match) => match.source)
      const states = sources.flatMap(({ state }) => state)
      const objects = sources.flatMap((source) => source.objects ?? [])

      const players = slots.map((slot) => ({
        slot: String(slot),
        indexes: new Set(
          states.filter((state) => state.slot === slot).flatMap((state) => animationsIn(state.animation)),
        ),
      }))

      await art.loadAnimations([
        ...players,
        { indexes: new Set(objects.flatMap(({ animation }) => animationsIn(animation))) },
      ])
    },
    loadWeapon,
    // what failed is tried again the next time somebody plays
    loadRest: () => {
      rest ??= loadRest().catch((error: unknown) => {
        rest = undefined
        throw error
      })

      return rest
    },
  }
}
