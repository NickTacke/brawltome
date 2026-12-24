import { createKeyedOrInternalProcedure } from '@brawltome/api-keys'
import type { PlayerLegendPlacesContract } from '@brawltome/contracts'
import { playerLegendPlacesInputSchema, playerLegendPlacesSchema } from '@brawltome/contracts'
import type { PlayerRuntime } from '@brawltome/player'
import { playerNotFound } from '@brawltome/player'
import type { PlayerPlace } from '../domain/legend-boards'
import { placesOfPlayer } from '../domain/legend-boards'
import { boardLegendTier } from '../domain/legend-tier'
import { findLegend } from './find-legend'
import { inputRules } from './input-rules'
import type { LegendBoardReader } from './legend-board-reader'

function mapPlace(place: PlayerPlace): PlayerLegendPlacesContract['places'] {
  const { legendId, look, rank, rating, peakRating, wins, games } = place
  const legend = findLegend(String(legendId))

  if (!legend) {
    return []
  }

  const { region, observedAt } = look
  const tier = boardLegendTier(place)

  return [{ legend, rank, region, rating, peakRating, tier, wins, games, seenAt: observedAt.toISOString() }]
}

// what the docs describe and our own player page calls too. it only reads what we store
export function createPlayerLegendPlacesProcedure(
  runtime: PlayerRuntime,
  { cachedBoards, isKnownPlayer }: LegendBoardReader,
) {
  return createKeyedOrInternalProcedure(runtime, inputRules)
    .route({
      method: 'GET',
      path: '/players/{id}/legend-places',
      operationId: 'statistics.playerLegendPlaces',
      summary: "Get a player's legend places",
      description: "Their place among each legend's best players this season, like #3 on Ada.",
      tags: ['legends'],
    })
    .errors({ PLAYER_NOT_FOUND: playerNotFound })
    .input(playerLegendPlacesInputSchema)
    .output(playerLegendPlacesSchema)
    .handler(async ({ input: { id }, errors }) => {
      const { season, seasonStartedAt, boards } = await cachedBoards()
      const places = placesOfPlayer(boards, id)

      if (places.length === 0 && !(await isKnownPlayer(id))) {
        throw errors.PLAYER_NOT_FOUND()
      }

      return { season, seasonStartedAt, places: places.flatMap(mapPlace) }
    })
}
