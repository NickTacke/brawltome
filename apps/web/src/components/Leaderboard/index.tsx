'use client'

import { useQueryClient } from '@tanstack/react-query'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Card,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui'
import { useAttempt } from '@/hooks/useAttempt'
import { track } from '@/lib/analytics/browser'
import { saveAccountPreferences, useAccount, useAccountPreferences } from '@/lib/auth'
import { isOneOf } from '@/lib/is-one-of'
import { trpc } from '@/lib/trpc'
import { LeaderboardErrorState } from './LeaderboardErrorState'
import { SoloLeaderboardRow, TeamLeaderboardRow } from './LeaderboardRow'
import { LeaderboardSkeletonRows } from './LeaderboardSkeleton'
import { PaginationControls } from './PaginationControls'
import type { LeaderboardEntry, LeaderboardFilters } from './utils'
import {
  BRACKET_IDS,
  BRACKETS,
  buildLeaderboardQueryString,
  DEFAULT_LEADERBOARD_PREFERENCES,
  isTeamEntry,
  leaderboardPageFeatures,
  MAX_PAGE,
  PAGE_SIZE,
  parseLeaderboardSearchParams,
  preferencesForLeaderboardUpdate,
  REGION_IDS,
  REGIONS,
  shouldWaitForPreferences,
  snapshotNotice,
} from './utils'

export { LeaderboardErrorState }

interface LoadedLeaderboardPage {
  requestKey: string
  // null for an unavailable snapshot, so the next page starts clean as after a scope change
  snapshotScopeKey: string | null
  status: 'fresh' | 'stale' | 'unavailable'
  entries: LeaderboardEntry[]
  knownLastPage: number | null
}

export function Leaderboard() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const { account, isLoading: accountLoading } = useAccount()
  const preferenceAccountId = accountLoading ? undefined : (account?.id ?? null)
  const { preferences, isLoading: preferencesLoading } = useAccountPreferences(preferenceAccountId)
  const effectivePreferences = preferences ?? DEFAULT_LEADERBOARD_PREFERENCES
  const urlParams = useMemo(() => new URLSearchParams(searchParams.toString()), [searchParams])
  const waitForPreferences = shouldWaitForPreferences(urlParams, preferencesLoading)

  const filters = useMemo<LeaderboardFilters>(
    () => parseLeaderboardSearchParams(urlParams, effectivePreferences),
    [urlParams, effectivePreferences],
  )

  const { bracket, region, page } = filters

  const [loaded, setLoaded] = useState<LoadedLeaderboardPage | null>(null)
  const [failedRequestKey, setFailedRequestKey] = useState<string | null>(null)
  const snapshotRef = useRef<{ scopeKey: string; snapshotId: string } | null>(null)
  const [preferenceError, setPreferenceError] = useState<string | null>(null)
  const [preferencesSaving, setPreferencesSaving] = useState(false)
  const [requestVersion, setRequestVersion] = useState(0)
  const scopeKey = `${bracket}:${region}`
  const pageKey = `${scopeKey}:${page}:${requestVersion}`
  const attemptId = useAttempt(waitForPreferences ? null : pageKey)
  const requestKey = `${pageKey}:${attemptId}`

  const updateFilters = useCallback(
    (next: Partial<LeaderboardFilters>) => {
      const merged: LeaderboardFilters = { ...filters, ...next }

      if (next.bracket !== undefined) {
        track({ name: 'feature.used', feature: 'leaderboard.mode' })
      }

      if (next.region !== undefined) {
        track({ name: 'feature.used', feature: 'leaderboard.region' })
      }

      for (const feature of leaderboardPageFeatures(filters.page, next)) {
        track({ name: 'feature.used', feature })
      }

      const qs = buildLeaderboardQueryString(merged)

      router.push(`${pathname}?${qs}`, { scroll: false })

      const preferenceUpdate = preferencesForLeaderboardUpdate(filters, next, account !== null)

      if (preferenceUpdate && account) {
        setPreferenceError(null)
        setPreferencesSaving(true)

        void saveAccountPreferences(queryClient, account.id, preferenceUpdate)
          .catch((error: unknown) => {
            console.error('[preferences] failed to save leaderboard defaults', error)
            setPreferenceError('Could not save your leaderboard defaults. Your current filters still work.')
          })
          .finally(() => setPreferencesSaving(false))
      }
    },
    [account, filters, pathname, queryClient, router],
  )

  useEffect(() => {
    if (waitForPreferences) {
      return
    }

    let cancelled = false

    if (snapshotRef.current?.scopeKey !== scopeKey) {
      snapshotRef.current = null
    }

    const request = trpc.leaderboard.get.query({
      mode: bracket,
      region,
      page,
      pageSize: PAGE_SIZE,
      snapshotId: snapshotRef.current?.snapshotId,
    })

    request
      .then((data) => {
        if (cancelled) {
          return
        }

        if (data.status === 'unavailable') {
          snapshotRef.current = null
          setLoaded({ requestKey, snapshotScopeKey: null, status: data.status, entries: [], knownLastPage: data.page })

          return
        }

        snapshotRef.current = { scopeKey, snapshotId: data.snapshotId }

        setLoaded({
          requestKey,
          snapshotScopeKey: scopeKey,
          status: data.status,
          entries: data.entries,
          knownLastPage: data.hasMore ? null : data.page,
        })
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return
        }

        console.error(`[leaderboard] request version ${requestVersion} failed`, error)
        setFailedRequestKey(requestKey)
      })

    return () => {
      cancelled = true
      // a failure stands for this request only, so coming back to the same page later starts clean
      setFailedRequestKey(null)
    }
  }, [bracket, region, page, waitForPreferences, requestVersion, scopeKey, requestKey])

  const currentPage = loaded?.requestKey === requestKey ? loaded : null
  // while the next page loads, the snapshot notice of the same scope stays up
  const scopePage = loaded?.snapshotScopeKey === scopeKey ? loaded : null
  const snapshotStatus = (currentPage ?? scopePage)?.status ?? null
  const entries = currentPage?.entries ?? []
  const showLoading = currentPage === null
  const effectiveMaxPage = currentPage?.knownLastPage ?? MAX_PAGE
  const failed = failedRequestKey === requestKey

  if (failed) {
    return <LeaderboardErrorState onRetryAction={() => setRequestVersion((version) => version + 1)} />
  }

  return (
    <Card className="w-full max-w-5xl mx-auto mt-12 bg-card/50 backdrop-blur-xs border-border">
      <div className="p-6 border-b border-border flex flex-col sm:flex-row justify-between items-center gap-4">
        <h2 className="text-2xl font-bold text-card-foreground flex items-center gap-2">
          <span className="text-yellow-500">&#127942;</span> Leaderboard
        </h2>
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground font-bold uppercase">Bracket:</span>
            <Select
              value={bracket}
              disabled={accountLoading || preferencesSaving}
              onValueChange={(value) => {
                if (isOneOf(BRACKET_IDS, value)) {
                  updateFilters({ bracket: value, page: 1 })
                }
              }}
            >
              <SelectTrigger aria-label="Leaderboard bracket" className="w-[120px] font-bold">
                <SelectValue placeholder="Bracket" />
              </SelectTrigger>
              <SelectContent className="bg-popover">
                {BRACKETS.map((b) => (
                  <SelectItem key={b.id} value={b.id} className="cursor-pointer">
                    {b.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground font-bold uppercase">Region:</span>
            <Select
              value={region}
              disabled={accountLoading || preferencesSaving}
              onValueChange={(value) => {
                if (isOneOf(REGION_IDS, value)) {
                  updateFilters({ region: value, page: 1 })
                }
              }}
            >
              <SelectTrigger aria-label="Leaderboard region" className="w-[180px] font-bold">
                <SelectValue placeholder="Select Region" />
              </SelectTrigger>
              <SelectContent className="bg-popover">
                {REGIONS.map((r) => (
                  <SelectItem key={r.id} value={r.id} className="cursor-pointer">
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <PaginationControls
            page={page}
            isLoading={showLoading}
            onPageChange={(p) => updateFilters({ page: p })}
            maxPage={effectiveMaxPage}
            compact
          />
        </div>
      </div>

      {snapshotNotice(snapshotStatus) && (
        <output
          className={`block px-6 py-3 border-b text-sm ${snapshotStatus === 'stale' ? 'border-amber-500/30 bg-amber-500/10 text-amber-200' : 'border-border bg-muted/30 text-muted-foreground'}`}
        >
          <span className="font-semibold">{snapshotNotice(snapshotStatus)}</span>
        </output>
      )}
      {preferenceError && (
        <output className="block border-b border-border px-6 py-2 text-sm text-amber-300">{preferenceError}</output>
      )}

      <div className="overflow-x-auto">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="w-20 text-center font-bold">Rank</TableHead>
              <TableHead className="font-bold">{bracket === '2v2' ? 'Team' : 'Player'}</TableHead>
              <TableHead className="text-center font-bold">Rating</TableHead>
              <TableHead className="text-center font-bold">Win Rate</TableHead>
              <TableHead className="text-center font-bold hidden sm:table-cell">Wins</TableHead>
              <TableHead className="text-center font-bold hidden sm:table-cell">Games</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {showLoading ? (
              <LeaderboardSkeletonRows />
            ) : snapshotStatus === 'unavailable' ? (
              <TableRow className="border-border hover:bg-transparent">
                <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                  {snapshotNotice('unavailable')}
                </TableCell>
              </TableRow>
            ) : entries.length > 0 ? (
              entries.map((entry) => {
                if (isTeamEntry(entry)) {
                  const [first, second] = entry.identity.players

                  return <TeamLeaderboardRow key={`${first.brawlhallaId}-${second.brawlhallaId}`} entry={entry} />
                }

                return <SoloLeaderboardRow key={entry.identity.player.brawlhallaId} entry={entry} />
              })
            ) : (
              <TableRow className="border-border hover:bg-transparent">
                <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                  {bracket === '2v2' ? 'No teams found for this region.' : 'No players found for this region.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="p-4 border-t border-border flex justify-center items-center bg-muted/20">
        <PaginationControls
          page={page}
          isLoading={showLoading}
          onPageChange={(p) => updateFilters({ page: p })}
          maxPage={effectiveMaxPage}
        />
      </div>
    </Card>
  )
}
