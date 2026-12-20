'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import { formatNum } from '@/lib/utils'
import { FreshnessBadge } from './FreshnessBadge'
import type { PlayerSummaryView } from './player-view'
import { calculateEloReset, calculateGlory, getRankBanner, WinLossBar } from './shared'
import type { RankedTeam } from './TeamSection'

interface RankedCardProps {
  player: PlayerSummaryView
  rankedTeams: RankedTeam[]
}

export function RankedCard({ player, rankedTeams }: RankedCardProps) {
  const displayTier = !player.tier || player.tier === 'none' ? 'Unranked' : player.tier
  const { rating, rankedGames: observedGames, rankedWins: observedWins } = player
  const hasRating = rating !== null && rating > 0
  const hasOutcomes = observedGames !== undefined && observedWins !== undefined
  const rankedGames = hasOutcomes ? observedGames : 0
  const rankedWins = hasOutcomes ? observedWins : 0
  const winrate = rankedGames > 0 ? (rankedWins / rankedGames) * 100 : null
  const teamsTotalWins = rankedTeams.reduce((sum, team) => sum + (team.wins ?? 0), 0)

  const knownPeaks = [player.peakRating, ...rankedTeams.map((team) => team.peakRating)].filter(
    (rating): rating is number => typeof rating === 'number' && rating > 0,
  )

  const bestRating = knownPeaks.length > 0 ? Math.max(...knownPeaks) : null
  // The leaderboard fallback only covers 1v1, so a total across modes would understate Glory.
  const totalRankedWins = hasOutcomes && player.rankedSource !== 'leaderboard' ? rankedWins + teamsTotalWins : null

  return (
    <Card className="bg-linear-to-br from-card to-background border-border">
      <CardHeader className="pb-4">
        <div className="flex justify-between items-center gap-3">
          <CardTitle className="text-lg font-bold flex items-center gap-2">&#127942; Ranked Performance</CardTitle>
          {player.rankedLastUpdated && (
            <FreshnessBadge
              freshness={{
                at: player.rankedLastUpdated,
                // The 1v1 numbers can come from the leaderboard crawl even when the rest of the card is a V0 refresh.
                source:
                  player.rankedSource === 'leaderboard' || player.rankedFreshnessSource === 'leaderboard'
                    ? 'leaderboard'
                    : 'refresh',
              }}
            />
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-8 pt-6 pb-8">
        <div className="flex gap-4 sm:gap-6">
          <div className="w-16 sm:w-20 shrink-0">
            <img
              src={getRankBanner(player.tier)}
              alt={displayTier}
              className="w-full h-auto object-contain drop-shadow-lg"
            />
          </div>

          <div className="flex-1 min-w-0 space-y-2">
            <div className="text-sm sm:text-base font-bold text-muted-foreground">{displayTier}</div>
            {hasRating && (
              <div className="flex items-baseline gap-1 sm:gap-2 flex-wrap">
                <span className="text-3xl sm:text-4xl font-black text-foreground tracking-tight leading-none">
                  {rating}
                </span>
                {typeof player.peakRating === 'number' && player.peakRating > 0 && (
                  <>
                    <span className="text-2xl sm:text-3xl font-bold text-muted-foreground/30 leading-none">/</span>
                    <span className="text-2xl sm:text-3xl font-bold text-muted-foreground/50 leading-none">
                      {player.peakRating}
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-muted-foreground/50 uppercase tracking-wider ml-1">
                      Peak
                    </span>
                  </>
                )}
              </div>
            )}

            {winrate !== null && (
              <>
                <WinLossBar percent={winrate} className="h-2.5 sm:h-3" />
                <div className="flex justify-between text-sm font-bold">
                  <span className="text-foreground">
                    {rankedWins}W <span className="font-normal text-muted-foreground">({winrate.toFixed(2)}%)</span>
                  </span>
                  <span className="text-foreground">
                    {rankedGames - rankedWins}L{' '}
                    <span className="font-normal text-muted-foreground">({(100 - winrate).toFixed(2)}%)</span>
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {player.rankedLastUpdated && (
          <div className="grid grid-cols-3 gap-3 pt-5 border-t border-border/50 text-center">
            <div className="space-y-1">
              <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Ranked Games</div>
              <div className="text-lg sm:text-xl font-black text-foreground">
                {hasOutcomes ? formatNum(rankedGames) : '—'}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Total Glory</div>
              <div className="text-lg sm:text-xl font-black text-foreground">
                {totalRankedWins !== null && bestRating !== null
                  ? formatNum(calculateGlory(totalRankedWins, bestRating))
                  : '—'}
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide">Elo Reset</div>
              <div className="text-lg sm:text-xl font-black text-foreground">
                {hasRating ? calculateEloReset(rating) : '—'}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
